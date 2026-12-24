// Lane hierarchy helpers (DESIGN.md Phase 4 / vertical drill-down).
// `Lane.order` is sibling-relative: unique among lanes sharing a parentId.

import type { Lane, Timeline } from '../types/timeline'

export function childrenOf(doc: Timeline, parentId: string | null): Lane[] {
  return doc.lanes.filter((l) => l.parentId === parentId).sort((a, b) => a.order - b.order)
}

export function hasChildren(doc: Timeline, laneId: string): boolean {
  return doc.lanes.some((l) => l.parentId === laneId)
}

/** The lane's own id plus every descendant's, depth-first. */
export function subtreeIds(doc: Timeline, laneId: string): string[] {
  const ids = [laneId]
  for (const child of childrenOf(doc, laneId)) ids.push(...subtreeIds(doc, child.id))
  return ids
}

export interface VisibleLane {
  lane: Lane
  depth: number
  /** an expanded parent's own events, shown as the first row of its group */
  own?: boolean
}

/**
 * The lanes that get a row on screen: a depth-first walk where an expanded
 * lane's row is replaced by its children's rows. Collapsed subtrees stop at
 * their root, whose row pools all descendant events.
 */
export function visibleLanes(doc: Timeline, expandedIds: readonly string[]): VisibleLane[] {
  const out: VisibleLane[] = []
  const walk = (parentId: string | null, depth: number) => {
    for (const lane of childrenOf(doc, parentId)) {
      if (expandedIds.includes(lane.id) && hasChildren(doc, lane.id)) {
        // Without this row, events placed directly on the parent would vanish.
        if (doc.events.some((e) => e.laneId === lane.id)) {
          out.push({ lane, depth: depth + 1, own: true })
        }
        walk(lane.id, depth + 1)
      } else {
        out.push({ lane, depth })
      }
    }
  }
  walk(null, 0)
  return out
}
