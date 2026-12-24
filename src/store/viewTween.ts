// One shared animation for every programmatic view change (fit, zoom buttons,
// double-tap, jump to year), so they never fight over ppy/panX. Direct input
// (drag, pinch, wheel) must call cancelTween() first.

import { useTimelineStore } from './timelineStore'
import { BASE_YEAR, clampZoom, fitView, xToYear, yearToX, zoomToShow } from '../lib/scale'
import { eventEndYear, eventStartYear } from '../lib/time'
import type { TimelineEvent } from '../types/timeline'

interface View {
  ppy: number
  panX: number
}

let frame: number | null = null
let target: View | null = null

export const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches

export const isAnimating = () => target !== null

export function cancelTween(): void {
  if (frame !== null) cancelAnimationFrame(frame)
  frame = null
  target = null
}

export function animateView(to: View, duration = 220): void {
  cancelTween()
  const { ppy, panX, setView } = useTimelineStore.getState()
  if (reducedMotion()) {
    setView(to.ppy, to.panX)
    return
  }
  target = to
  const t0 = performance.now()
  const step = (now: number) => {
    const k = Math.min(1, Math.max(0, (now - t0) / duration))
    const e = 1 - Math.pow(1 - k, 3)
    // Interpolating both linearly keeps the anchor point still while zooming.
    setView(ppy + (to.ppy - ppy) * e, panX + (to.panX - panX) * e)
    if (k < 1) frame = requestAnimationFrame(step)
    else cancelTween()
  }
  frame = requestAnimationFrame(step)
}

/** Zoom about a canvas x position (default: the centre). */
export function zoomAround(factor: number, anchorX?: number): void {
  const s = useTimelineStore.getState()
  s.markTouched()
  const x = anchorX ?? s.viewportWidth / 2
  // Start from where a running tween is heading, so quick taps add up.
  const from = target ?? s
  const year = xToYear(x, from.ppy, from.panX)
  const ppy = clampZoom(from.ppy * factor, s.viewportWidth, s.doc)
  animateView({ ppy, panX: (year - BASE_YEAR) * ppy - x })
}

export function animateFit(): void {
  const s = useTimelineStore.getState()
  animateView(fitView(s.viewportWidth, s.doc), 320)
  useTimelineStore.setState({ userTouched: false })
}

/** Centre the middle of a year at the current zoom. */
export function jumpToYear(year: number): void {
  const s = useTimelineStore.getState()
  s.markTouched()
  const { ppy } = target ?? s
  animateView({ ppy, panX: (year + 0.5 - BASE_YEAR) * ppy - s.viewportWidth / 2 }, 280)
}

/**
 * Select an event and bring it on screen, panning only if it is out of view.
 * `zoomIn` also goes close enough for it to stay visible once it is deselected.
 */
export function revealEvent(e: TimelineEvent, { zoomIn = false } = {}): void {
  const s = useTimelineStore.getState()
  s.select(e.id)
  const x0 = yearToX(eventStartYear(e), s.ppy, s.panX)
  const x1 = yearToX(eventEndYear(e), s.ppy, s.panX)
  const ppy = zoomIn ? Math.max(s.ppy, zoomToShow(e.importance)) : s.ppy
  if (x1 < 24 || x0 > s.viewportWidth - 24 || ppy > s.ppy) {
    s.markTouched()
    const mid = (eventStartYear(e) + eventEndYear(e)) / 2
    animateView({ ppy, panX: (mid - BASE_YEAR) * ppy - s.viewportWidth / 2 }, 280)
  }
}
