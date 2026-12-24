import { describe, expect, it } from 'vitest'
import { demo1848 } from '../data/demo1848'
import { orderOf, pairQuestions, questionPool, sameEvent, scoreYear, startYear, yearQuestions } from './play'
import type { Timeline, TimelineEvent } from '../types/timeline'

/** Small repeatable generator (mulberry32). */
const seeded = (seed: number) => () => {
  seed = (seed + 0x6d2b79f5) | 0
  let x = Math.imul(seed ^ (seed >>> 15), 1 | seed)
  x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x
  return ((x ^ (x >>> 14)) >>> 0) / 4294967296
}
const point = (id: string, title: string, year: number, laneId = 'l', more = {}): TimelineEvent => ({
  id, title, laneId, importance: 50, kind: 'point', date: { year }, ...more,
})
const docOf = (events: TimelineEvent[]): Timeline => ({ ...demo1848, events })

describe('questions', () => {
  it('never asks about an event that gives itself away or has no definite year', () => {
    const doc = docOf([
      point('a', 'Revolutions of 1848', 1848), point('b', 'Coup of 2 December', 1851),
      point('c', 'Vague', 1840, 'l', { date: { year: 1840, precision: 'decade' } }),
      point('d', 'About then', 1840, 'l', { date: { year: 1840, circa: true } }),
      point('e', 'A poet', 1823, 'l', { subject: 'person' }),
    ])
    expect(questionPool(doc).map((e) => e.id)).toEqual(['b'])
  })
  it('asks five different things in every game', () => {
    for (let seed = 0; seed < 50; seed++) {
      const q = yearQuestions(demo1848, seeded(seed))
      expect(q).toHaveLength(5)
      expect(q.some((a, i) => q.slice(i + 1).some((b) => sameEvent(a, b)))).toBe(false)
    }
  })
  it('pairs events from different top-level lanes, using none twice', () => {
    const top = (e: TimelineEvent) => demo1848.lanes.find((l) => l.id === e.laneId)!.parentId ?? e.laneId
    for (let seed = 0; seed < 50; seed++) {
      const pairs = pairQuestions(demo1848, seeded(seed))
      expect(pairs).toHaveLength(5)
      for (const [a, b] of pairs) expect(top(a)).not.toBe(top(b))
      expect(new Set(pairs.flat().map((e) => e.id)).size).toBe(10)
    }
  })
  it('copes with a timeline that is too small', () => {
    expect(yearQuestions(docOf([]), seeded(1))).toEqual([])
    expect(pairQuestions(docOf([point('a', 'A', 1), point('b', 'B', 2)]), seeded(1))).toEqual([])
  })
})

describe('scoring', () => {
  it('follows the three thresholds', () => {
    expect(scoreYear(1848, 1848)).toMatchObject({ closeness: 'exact', points: 15 })
    expect(scoreYear(1849, 1848)).toMatchObject({ closeness: 'decade', points: 10 })
    expect(scoreYear(1838, 1848)).toMatchObject({ closeness: 'decade', points: 1 })
    expect(scoreYear(1837, 1848)).toMatchObject({ closeness: 'century', points: 0 })
    expect(scoreYear(1748, 1848)).toMatchObject({ closeness: 'century', points: 0 })
    expect(scoreYear(1747, 1848)).toMatchObject({ closeness: 'far', points: 0 })
  })
  it('compares calendar years, including BCE', () => {
    expect(orderOf([point('a', 'A', -43), point('b', 'B', 14)])).toBe('first')
    expect(orderOf([point('a', 'A', 1848), point('b', 'B', 1848)])).toBe('same')
    expect(startYear(point('a', 'A', -43))).toBe(-43)
  })
})
