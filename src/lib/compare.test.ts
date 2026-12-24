import { describe, expect, it } from 'vitest'
import { relate, summarizeYear } from './compare'
import { demo1848 } from '../data/demo1848'

const ev = (id: string) => demo1848.events.find((e) => e.id === id)!
const at = (year: number, expanded: string[] = []) =>
  Object.fromEntries(
    summarizeYear(demo1848, expanded, year).map((l) => [
      l.row.lane.title,
      [l.happened.map((h) => `${h.event.id}:${h.how}`), l.inProgress.map((e) => e.id)],
    ]),
  )

describe('relate', () => {
  it('uses calendar years at span edges', () => {
    const famine = ev('ev_gb_famine') // 1845 – 1852, year precision
    expect([1844, 1845, 1848, 1852, 1853].map((y) => relate(famine, y))).toEqual([null, 'began', 'inProgress', 'ended', null])
    expect(relate(ev('ev_fr_june'), 1848)).toBe('beganAndEnded')
  })
})

describe('summarizeYear', () => {
  it('separates what happened from what was under way, and keeps empty lanes', () => {
    const y = at(1850)
    expect(y['France']).toEqual([[], ['ev_fr_republic']])
    expect(y['Britain & Ireland']).toEqual([[], ['ev_gb_famine']])
    expect(y['India']).toEqual([[], []])
  })
  it('pools sub-lanes when collapsed and separates them when expanded', () => {
    expect(at(1849)['Habsburg Empire'][0]).toHaveLength(3)
    const open = at(1849, ['lane_habsburg'])
    expect(open['Hungary'][0]).toHaveLength(3)
    expect(open['Vienna Court']).toEqual([[], []])
  })
})
