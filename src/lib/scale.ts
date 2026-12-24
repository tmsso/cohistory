// Mapping between fractional years and screen-x pixels, plus the zoom model.
// `ppy` (pixels per year) is the horizontal zoom state.

import type { Timeline } from '../types/timeline'
import { eventEndYear, eventStartYear } from './time'

/** Year that maps to content-x 0 (before pan). Arbitrary origin for the math. */
export const BASE_YEAR = 1800

/** Zoom bounds: from five millennia across a phone to ~months across a phone. */
export const MIN_PPY = 0.05
export const MAX_PPY = 1400
export const DEFAULT_PPY = 110

export function clampPpy(ppy: number): number {
  return Math.min(MAX_PPY, Math.max(MIN_PPY, ppy))
}

export function yearToX(year: number, ppy: number, panX: number): number {
  return (year - BASE_YEAR) * ppy - panX
}

export function xToYear(x: number, ppy: number, panX: number): number {
  return BASE_YEAR + (x + panX) / ppy
}

/**
 * Threshold by zoom, straight lines between these points on a logarithmic scale:
 * [pixels per year, importance needed]. The upper stretch is tuned on the 1848
 * demo (a few years per screen), the lower one on 300-year Wikidata imports.
 */
const LOD_CURVE: readonly (readonly [number, number])[] = [
  [0.6, 75],
  [30, 49],
  [220, 0],
]

/**
 * Level-of-detail: the minimum importance an event needs to be fully visible
 * at a given zoom. Zoomed out → only high-importance survives; zoom in → 0.
 */
export function visibilityThreshold(ppy: number): number {
  if (ppy <= LOD_CURVE[0][0]) return LOD_CURVE[0][1]
  for (let i = 1; i < LOD_CURVE.length; i++) {
    const [p0, v0] = LOD_CURVE[i - 1]
    const [p1, v1] = LOD_CURVE[i]
    if (ppy <= p1) return v0 + ((v1 - v0) * Math.log(ppy / p0)) / Math.log(p1 / p0)
  }
  return 0
}

/** The widest zoom at which an event of this importance is drawn at full strength. */
export function zoomToShow(importance: number): number {
  const needed = importance - FADE
  if (needed >= LOD_CURVE[0][1]) return MIN_PPY
  for (let i = 1; i < LOD_CURVE.length; i++) {
    const [p0, v0] = LOD_CURVE[i - 1]
    const [p1, v1] = LOD_CURVE[i]
    if (needed >= v1) return p0 * Math.pow(p1 / p0, (v0 - needed) / (v0 - v1))
  }
  return LOD_CURVE[LOD_CURVE.length - 1][0]
}

const FADE = 10

/** Soft fade for an event around the visibility threshold (0..1). */
export function eventAlpha(importance: number, threshold: number): number {
  const a = (importance - (threshold - FADE)) / (FADE * 2)
  return Math.min(1, Math.max(0, a))
}

export interface Extent {
  min: number
  max: number
}

/**
 * First and last moment covered by the events, or null for an empty timeline.
 * Lifetimes count only when there is nothing else: a poet born in 1823 should
 * not stretch a view of 1848 by a quarter of a century.
 */
export function dataExtent(doc: Timeline): Extent | null {
  if (doc.events.length === 0) return null
  let min = Infinity
  let max = -Infinity
  const events = doc.events.filter((e) => e.subject !== 'person')
  for (const e of events.length > 0 ? events : doc.events) {
    min = Math.min(min, eventStartYear(e))
    max = Math.max(max, eventEndYear(e))
  }
  return { min, max }
}

/** ppy + panX that frame the whole dataset within `width` content pixels. */
export function fitView(width: number, doc: Timeline): { ppy: number; panX: number } {
  const extent = dataExtent(doc)
  if (!extent || width <= 0) {
    return { ppy: DEFAULT_PPY, panX: (1846.5 - BASE_YEAR) * DEFAULT_PPY }
  }
  const { min, max } = extent
  const pad = (max - min) * 0.06 + 0.4
  const span = max - min + pad * 2
  const ppy = clampPpy(width / span)
  const panX = (min - pad - BASE_YEAR) * ppy
  return { ppy, panX }
}

/**
 * Limit for zooming by hand: a little beyond "everything fits", so nobody gets
 * lost with the whole timeline shrunk to a speck.
 */
export function clampZoom(ppy: number, width: number, doc: Timeline): number {
  return clampPpy(Math.max(ppy, Math.min(6, fitView(width, doc).ppy / 2)))
}
