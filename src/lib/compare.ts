import type { Timeline, TimelineEvent } from '../types/timeline'
import { subtreeIds, visibleLanes, type VisibleLane } from './lanes'
import { eventStartYear } from './time'

export type Happening = 'point' | 'began' | 'ended' | 'beganAndEnded'

export interface LaneYear {
  row: VisibleLane
  happened: { event: TimelineEvent; how: Happening }[]
  inProgress: TimelineEvent[]
}

/** How an event relates to a calendar year, or null if it does not touch it. */
export function relate(e: TimelineEvent, year: number): Happening | 'inProgress' | null {
  // Compare calendar years, not fractional ones: a span ending in "1852" with no
  // month is stored as 1852.0, and would otherwise not count as ending in 1852.
  if (e.kind === 'point') return e.date.year === year ? 'point' : null
  const began = e.start.year === year
  const ended = e.end.year === year
  if (began && ended) return 'beganAndEnded'
  if (began) return 'began'
  if (ended) return 'ended'
  return e.start.year < year && year < e.end.year ? 'inProgress' : null
}

/**
 * What happened and what was under way in one year, per visible row. Rows with
 * nothing recorded are kept: "nothing here" is part of the comparison. This is a
 * linear scan, fine into the thousands of events; tens of thousands would want
 * an interval index.
 */
export function summarizeYear(
  doc: Timeline,
  expandedIds: readonly string[],
  year: number,
): LaneYear[] {
  return visibleLanes(doc, expandedIds).map((row) => {
    const ids = new Set(row.own ? [row.lane.id] : subtreeIds(doc, row.lane.id))
    const out: LaneYear = { row, happened: [], inProgress: [] }
    const events = doc.events.filter((e) => ids.has(e.laneId))
    for (const event of events.sort((a, b) => eventStartYear(a) - eventStartYear(b))) {
      const how = relate(event, year)
      if (how === 'inProgress') out.inProgress.push(event)
      else if (how) out.happened.push({ event, how })
    }
    return out
  })
}
