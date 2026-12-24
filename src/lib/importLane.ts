// Putting fetched events into the document: pure functions, like laneOps.ts.

import type { Lane, LaneKind, LaneSource, Timeline, TimelineEvent } from '../types/timeline'
import { childrenOf, subtreeIds } from './lanes'

/** Lanes already filled from this place or topic. */
export function lanesFrom(doc: Timeline, entityId: string): Lane[] {
  return doc.lanes.filter((l) => l.source?.id === entityId && !l.source.part)
}

/** A new lane at the bottom, holding the fetched events. */
export function addImportedLane(
  doc: Timeline,
  lane: { id: string; title: string; kind: LaneKind; source: LaneSource },
  events: TimelineEvent[],
): Timeline {
  const order = childrenOf(doc, null).reduce((m, l) => Math.max(m, l.order), -1) + 1
  return {
    ...doc,
    lanes: [...doc.lanes, { ...lane, order, parentId: null }],
    events: [...doc.events, ...events.map((e) => ({ ...e, laneId: lane.id }))],
  }
}

/**
 * Bring a lane up to date with fetched events. One that the lane, a sub-lane or a
 * lane split off from it already has is updated in place, keeping its id, so personal notes and reactions
 * stay attached. Nothing is removed: other ranges or hand-moved events may be there.
 */
export function updateImportedLane(
  doc: Timeline,
  laneId: string,
  source: LaneSource,
  events: TimelineEvent[],
): { doc: Timeline; added: number } {
  const splitOff = doc.lanes.filter((l) => l.source?.part && l.source.id === source.id).map((l) => l.id)
  const lanes = new Set([laneId, ...splitOff].flatMap((id) => subtreeIds(doc, id)))
  const known = new Map(
    doc.events.flatMap((e) => (lanes.has(e.laneId) && e.sourceRef ? [[e.sourceRef.id, e] as const] : [])),
  )
  const fresh = new Map<string, TimelineEvent>()
  const added: TimelineEvent[] = []
  for (const e of events) {
    const old = known.get(e.sourceRef?.id ?? '')
    if (old) fresh.set(old.id, { ...e, id: old.id, laneId: old.laneId })
    else added.push({ ...e, laneId })
  }
  return {
    added: added.length,
    doc: {
      ...doc,
      lanes: doc.lanes.map((l) => (l.id === laneId ? { ...l, source } : l)),
      events: [...doc.events.map((e) => fresh.get(e.id) ?? e), ...added],
    },
  }
}
