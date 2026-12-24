import { describe, expect, it } from 'vitest'
import { canMerge, duplicateLane, mergeLanes, removeLane, splitLane } from './laneOps'
import { childrenOf, visibleLanes } from './lanes'
import { computeEventBoxes, computeLaneRows } from '../render/geometry'
import { demo1848 as doc } from '../data/demo1848'
import type { Timeline } from '../types/timeline'

const order = (d: Timeline, parent: string | null = null) => childrenOf(d, parent).map((l) => l.title)
const strip = (d: Timeline, laneId: string) =>
  d.events.filter((e) => e.laneId === laneId).map(({ id: _i, laneId: _l, ...rest }) => rest)
const everyEventPlaced = (d: Timeline, expanded: string[]) =>
  new Set(computeEventBoxes(d, computeLaneRows(d, 800, expanded), 100, 0).map((b) => b.event.id)).size

describe('duplicateLane', () => {
  it('copies events under fresh ids, right below the original', () => {
    const d = duplicateLane(doc, 'lane_france', 'France (copy)')
    expect(order(d).slice(0, 3)).toEqual(['France', 'France (copy)', 'German States'])
    const copy = d.lanes.find((l) => l.title === 'France (copy)')!
    expect(strip(d, copy.id)).toEqual(strip(doc, 'lane_france'))
    expect(new Set(d.events.map((e) => e.id)).size).toBe(d.events.length)
  })
  it('copies sub-lanes too', () => {
    const d = duplicateLane(doc, 'lane_habsburg', 'Copy')
    const copy = d.lanes.find((l) => l.title === 'Copy')!
    expect(order(d, copy.id)).toEqual(['Vienna Court', 'Hungary'])
    expect(d.events.length - doc.events.length).toBe(9)
  })
})

describe('splitLane', () => {
  it('partitions without losing anything', () => {
    const d = splitLane(doc, 'lane_france', new Set(['ev_fr_coup', 'ev_fr_june']), 'Paris')
    const paris = d.lanes.find((l) => l.title === 'Paris')!
    expect(d.events.filter((e) => e.laneId === paris.id).map((e) => e.id).sort()).toEqual(['ev_fr_coup', 'ev_fr_june'])
    expect(d.events.map((e) => e.id)).toEqual(doc.events.map((e) => e.id))
  })
})

describe('mergeLanes', () => {
  it('keeps every event and packs overlapping spans apart', () => {
    const d = mergeLanes(doc, 'lane_german', 'lane_italy')
    expect(d.events).toHaveLength(doc.events.length)
    expect(order(d)).toEqual(['France', 'Habsburg Empire', 'Italian States', 'Britain & Ireland', 'India'])
    const boxes = computeEventBoxes(d, computeLaneRows(d, 800), 100, 0).filter((b) => b.rowId === 'lane_italy' && b.event.kind === 'span')
    for (const a of boxes)
      for (const b of boxes)
        if (a !== b && a.subRow === b.subRow) expect(a.x + a.w <= b.x + 6 || b.x + b.w <= a.x + 6).toBe(true)
  })
  it("reparents the loser's sub-lanes", () => {
    const d = mergeLanes(doc, 'lane_habsburg', 'lane_france')
    expect(order(d, 'lane_france')).toEqual(['Vienna Court', 'Hungary'])
  })
  it('shows events on an expanded parent in their own row', () => {
    const d = mergeLanes(doc, 'lane_france', 'lane_habsburg')
    expect(visibleLanes(d, ['lane_habsburg']).filter((v) => v.own)).toHaveLength(1)
    expect(everyEventPlaced(d, ['lane_habsburg'])).toBe(doc.events.length)
    expect(everyEventPlaced(d, [])).toBe(doc.events.length)
  })
  it('refuses ancestors, descendants, itself, and hiding a third level', () => {
    expect(canMerge(doc, 'lane_habsburg', 'lane_hb_vienna')).toBe(false)
    expect(canMerge(doc, 'lane_hb_vienna', 'lane_habsburg')).toBe(false)
    expect(canMerge(doc, 'lane_france', 'lane_france')).toBe(false)
    const d = mergeLanes(doc, 'lane_habsburg', 'lane_france')
    expect(canMerge(duplicateLane(d, 'lane_france', 'F2'), 'lane_france', 'lane_hb_vienna')).toBe(false)
    expect(mergeLanes(doc, 'lane_hb_vienna', 'lane_habsburg')).toBe(doc)
  })
})

describe('removeLane', () => {
  it('takes the subtree and closes the order gap', () => {
    const d = removeLane(doc, 'lane_habsburg')
    expect(childrenOf(d, null).map((l) => l.order)).toEqual([0, 1, 2, 3, 4])
    expect(d.lanes.some((l) => l.parentId === 'lane_habsburg')).toBe(false)
  })
})
