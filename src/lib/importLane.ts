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

/** The lanes whose events an update of `laneId` recognises: its own, sub-lanes, and lanes split off. */
export function lanesUpdatedWith(doc: Timeline, laneId: string, sourceId: string): Set<string> {
  const splitOff = doc.lanes.filter((l) => l.source?.part && l.source.id === sourceId).map((l) => l.id)
  return new Set([laneId, ...splitOff].flatMap((id) => subtreeIds(doc, id)))
}

/**
 * Bring a lane up to date with fetched events. One that the lane, a sub-lane or a
 * lane split off from it already has is updated in place, keeping its id, so personal notes and reactions
 * stay attached. Nothing is removed: other ranges or hand-moved events may be there.
 * What the user changed by hand stays changed, and what they deleted stays deleted.
 */
export function updateImportedLane(
  doc: Timeline,
  laneId: string,
  source: LaneSource,
  events: TimelineEvent[],
): { doc: Timeline; added: number } {
  const lanes = lanesUpdatedWith(doc, laneId, source.id)
  const skip = doc.lanes.find((l) => l.id === laneId)?.source?.skip
  const known = new Map(
    doc.events.flatMap((e) => (lanes.has(e.laneId) && e.sourceRef ? [[e.sourceRef.id, e] as const] : [])),
  )
  const fresh = new Map<string, TimelineEvent>()
  const added: TimelineEvent[] = []
  for (const e of events) {
    const old = known.get(e.sourceRef?.id ?? '')
    if (old) {
      if (!old.edited) fresh.set(old.id, { ...e, id: old.id, laneId: old.laneId })
    } else if (!skip?.includes(e.sourceRef?.id ?? '')) added.push({ ...e, laneId })
  }
  return {
    added: added.length,
    doc: {
      ...doc,
      lanes: doc.lanes.map((l) => (l.id === laneId ? { ...l, source: skip ? { ...source, skip } : source } : l)),
      events: [...doc.events.map((e) => fresh.get(e.id) ?? e), ...added],
    },
  }
}
