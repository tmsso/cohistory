import type { Timeline } from '../types/timeline'
import { dataExtent, type Extent } from '../lib/scale'
import { eventEndYear, eventStartYear } from '../lib/time'

/** The authored range plus a little air, so edge events are not cut in half. */
export function paddedExtent(doc: Timeline): Extent {
  const e = dataExtent(doc) ?? { min: 1845, max: 1853 }
  const pad = (e.max - e.min) * 0.04 + 0.4
  return { min: e.min - pad, max: e.max + pad }
}

/**
 * How many events touch each of `n` equal time slices. Weighted by count, not
 * importance: importance would only repeat what level-of-detail already shows.
 */
export function densityHistogram(doc: Timeline, { min, max }: Extent, n: number): number[] {
  const bins = new Array<number>(n).fill(0)
  const binOf = (year: number) =>
    Math.min(n - 1, Math.max(0, Math.floor(((year - min) / (max - min)) * n)))
  for (const e of doc.events) {
    if (eventEndYear(e) < min || eventStartYear(e) > max) continue
    const last = binOf(eventEndYear(e))
    for (let i = binOf(eventStartYear(e)); i <= last; i++) bins[i]++
  }
  return bins
}
