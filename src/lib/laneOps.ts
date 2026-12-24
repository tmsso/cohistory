// Reshaping lanes: pure document → document functions, so each one can be unit
// tested and undone as a whole. None of them drops an event silently.

import type { Lane, Timeline, TimelineEvent } from '../types/timeline'
import { childrenOf, hasChildren, subtreeIds } from './lanes'

export const newId = (prefix: string) => `${prefix}_${crypto.randomUUID().slice(0, 12)}`

/** Renumber every sibling group 0..n, keeping its current order. */
export function closeOrderGaps(lanes: Lane[]): Lane[] {
  const next = new Map<string | null, number>()
  const orderOf = new Map<string, number>()
  for (const l of [...lanes].sort((a, b) => a.order - b.order)) {
    const n = next.get(l.parentId) ?? 0
    orderOf.set(l.id, n)
    next.set(l.parentId, n + 1)
  }
  return lanes.map((l) => ({ ...l, order: orderOf.get(l.id)! }))
}

/** Add lanes so that `lane` sits directly below its sibling `after`. */
function insertAfter(doc: Timeline, after: Lane, lane: Lane, rest: Lane[] = []): Lane[] {
  const placed = { ...lane, parentId: after.parentId, order: after.order + 0.5 }
  return closeOrderGaps([...doc.lanes, placed, ...rest])
}

/** Copy a lane, its sub-lanes and all their events, under fresh ids. */
export function duplicateLane(doc: Timeline, laneId: string, title: string): Timeline {
  const source = doc.lanes.find((l) => l.id === laneId)
  if (!source) return doc
  const idMap = new Map(subtreeIds(doc, laneId).map((id) => [id, newId('lane')]))
  const copies = doc.lanes
    .filter((l) => idMap.has(l.id) && l.id !== laneId)
    .map((l) => ({ ...l, id: idMap.get(l.id)!, parentId: idMap.get(l.parentId!)! }))
  const events = doc.events
    .filter((e) => idMap.has(e.laneId))
    .map((e) => ({ ...e, id: newId('ev'), laneId: idMap.get(e.laneId)! }))
  return {
    ...doc,
    lanes: insertAfter(doc, source, { ...source, id: idMap.get(laneId)!, title }, copies),
    events: [...doc.events, ...events],
  }
}

/** Events on a lane or any of its sub-lanes. */
export function subtreeEvents(doc: Timeline, laneId: string): TimelineEvent[] {
  const ids = new Set(subtreeIds(doc, laneId))
  return doc.events.filter((e) => ids.has(e.laneId))
}

/** Move the chosen events into a new lane right below the source. */
export function splitLane(
  doc: Timeline,
  laneId: string,
  eventIds: ReadonlySet<string>,
  title: string,
): Timeline {
  const source = doc.lanes.find((l) => l.id === laneId)
  if (!source || eventIds.size === 0) return doc
  const part: Lane = { ...source, id: newId('lane'), title }
  // Remember the origin, so that updating the original does not add these events again.
  if (source.source) part.source = { ...source.source, more: false, part: true }
  return {
    ...doc,
    lanes: insertAfter(doc, source, part),
    events: doc.events.map((e) => (eventIds.has(e.id) ? { ...e, laneId: part.id } : e)),
  }
}

/**
 * Whether `loserId` can be folded into `survivorId`. A lane cannot merge with
 * its own ancestor or descendant, and the interface shows two levels, so a lane
 * with sub-lanes can only fold into a top-level lane.
 */
export function canMerge(doc: Timeline, loserId: string, survivorId: string): boolean {
  const survivor = doc.lanes.find((l) => l.id === survivorId)
  if (!survivor) return false
  if (subtreeIds(doc, loserId).includes(survivorId)) return false
  if (subtreeIds(doc, survivorId).includes(loserId)) return false
  return !hasChildren(doc, loserId) || survivor.parentId === null
}

/**
 * Fold one lane into another. All events move, nothing is de-duplicated, and the
 * losing lane's sub-lanes are appended to the survivor's.
 */
export function mergeLanes(doc: Timeline, loserId: string, survivorId: string): Timeline {
  if (!canMerge(doc, loserId, survivorId)) return doc
  const offset = childrenOf(doc, survivorId).length
  const sourceOf = (id: string) => doc.lanes.find((l) => l.id === id)?.source
  const own = sourceOf(survivorId)
  const inherited = own && !own.part ? undefined : sourceOf(loserId)
  return {
    ...doc,
    lanes: closeOrderGaps(
      doc.lanes
        .filter((l) => l.id !== loserId)
        .map((l) => {
          if (l.parentId === loserId) return { ...l, parentId: survivorId, order: l.order + offset }
          // The survivor inherits the link to Wikidata, unless it has its own.
          return l.id === survivorId && inherited ? { ...l, source: inherited } : l
        }),
    ),
    events: doc.events.map((e) => (e.laneId === loserId ? { ...e, laneId: survivorId } : e)),
  }
}

export function removeLane(doc: Timeline, laneId: string): Timeline {
  const doomed = new Set(subtreeIds(doc, laneId))
  return {
    ...doc,
    lanes: closeOrderGaps(doc.lanes.filter((l) => !doomed.has(l.id))),
    events: doc.events.filter((e) => !doomed.has(e.laneId)),
  }
}
