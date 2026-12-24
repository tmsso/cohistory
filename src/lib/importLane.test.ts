import { describe, expect, it } from 'vitest'
import { addImportedLane, lanesFrom, updateImportedLane } from './importLane'
import { mergeLanes, splitLane } from './laneOps'
import { demo1848 } from '../data/demo1848'
import type { LaneSource, TimelineEvent } from '../types/timeline'

const source: LaneSource = { source: 'wikidata', id: 'Q17', from: 1600, to: 1900, pages: 1, more: false }
const event = (id: string, qid: string, title = qid): TimelineEvent => ({
  id, laneId: '', title, importance: 50, kind: 'point', date: { year: 1700 }, sourceRef: { source: 'wikidata', id: qid },
})
const imported = addImportedLane(demo1848, { id: 'jp', title: 'Japan', kind: 'region', source }, [event('a', 'Q1'), event('b', 'Q2')])

describe('importing', () => {
  it('adds a lane below the others and leaves them alone', () => {
    const lane = imported.lanes.at(-1)!
    expect(lane).toMatchObject({ id: 'jp', title: 'Japan', parentId: null })
    expect(lane.order).toBeGreaterThan(Math.max(...demo1848.lanes.filter((l) => !l.parentId).map((l) => l.order)))
    expect(imported.events.slice(0, demo1848.events.length)).toEqual(demo1848.events)
    expect(lanesFrom(imported, 'Q17')).toEqual([lane])
  })
  it('updates known events in place and adds only new ones', () => {
    const again = updateImportedLane(imported, 'jp', { ...source, to: 1950 }, [event('x', 'Q1', 'Better title'), event('y', 'Q3')])
    expect(again.added).toBe(1)
    const mine = again.doc.events.filter((e) => e.laneId === 'jp')
    expect(mine.map((e) => [e.id, e.title])).toEqual([['a', 'Better title'], ['b', 'Q2'], ['y', 'Q3']])
    expect(again.doc.lanes.find((l) => l.id === 'jp')!.source!.to).toBe(1950)
  })
  it('leaves an event where the user moved it within the lane', () => {
    const moved = {
      ...imported,
      lanes: [...imported.lanes, { id: 'sub', kind: 'region' as const, title: 'S', order: 0, parentId: 'jp' }],
      events: imported.events.map((e) => (e.id === 'a' ? { ...e, laneId: 'sub' } : e)),
    }
    const again = updateImportedLane(moved, 'jp', source, [event('x', 'Q1')])
    expect(again.added).toBe(0)
    expect(again.doc.events.find((e) => e.id === 'a')!.laneId).toBe('sub')
  })
  it('keeps the same event separate in another lane', () => {
    const two = addImportedLane(imported, { id: 'fr', title: 'France', kind: 'region', source: { ...source, id: 'Q142' } }, [event('c', 'Q1')])
    expect(two.events.filter((e) => e.sourceRef?.id === 'Q1').map((e) => e.laneId)).toEqual(['jp', 'fr'])
  })
  it('still recognises events after a split, and offers only the original lane for updating', () => {
    const split = splitLane(imported, 'jp', new Set(['a']), 'Japan, part 2')
    expect(lanesFrom(split, 'Q17').map((l) => l.id)).toEqual(['jp'])
    const again = updateImportedLane(split, 'jp', source, [event('x', 'Q1'), event('y', 'Q2')])
    expect(again.added).toBe(0)
    expect(again.doc.events.find((e) => e.id === 'a')!.laneId).toBe(split.lanes.find((l) => l.title === 'Japan, part 2')!.id)
  })
  it('keeps the link to the source when an imported lane is merged into a plain one', () => {
    const merged = mergeLanes(imported, 'jp', 'lane_india')
    expect(lanesFrom(merged, 'Q17').map((l) => l.id)).toEqual(['lane_india'])
    expect(updateImportedLane(merged, 'lane_india', source, [event('x', 'Q1')]).added).toBe(0)
  })
})
