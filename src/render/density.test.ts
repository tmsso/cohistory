import { describe, expect, it } from 'vitest'
import { densityHistogram } from './density'
import { formatYear, toAstronomical } from '../lib/time'
import type { Timeline } from '../types/timeline'

const doc: Timeline = {
  id: 't', title: 't',
  lanes: [{ id: 'l', kind: 'region', title: 'L', order: 0, parentId: null }],
  events: [
    { id: 'a', laneId: 'l', title: 'a', importance: 5, kind: 'point', date: { year: 0 } },
    { id: 'b', laneId: 'l', title: 'b', importance: 99, kind: 'span', start: { year: 0 }, end: { year: 25 } },
    { id: 'c', laneId: 'l', title: 'c', importance: 50, kind: 'point', date: { year: 100 } },
  ],
}

describe('densityHistogram', () => {
  it('counts every slice a span touches and keeps the last year in range', () => {
    expect(densityHistogram(doc, { min: 0, max: 100 }, 10)).toEqual([2, 1, 1, 0, 0, 0, 0, 0, 0, 1])
  })
})

describe('eras', () => {
  it('has no year zero', () => {
    expect(formatYear(toAstronomical(44, true))).toBe('44 BCE')
    expect(formatYear(toAstronomical(1, true))).toBe('1 BCE')
    expect(formatYear(toAstronomical(1, false))).toBe('1')
  })
})
