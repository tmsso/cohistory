import { describe, expect, it } from 'vitest'
import type { Timeline, TimelineEvent } from '../types/timeline'
import { searchEvents } from './search'

const ev = (id: string, title: TimelineEvent['title'], importance = 50, description?: string): TimelineEvent => ({
  id, laneId: 'l', title, importance, kind: 'point', date: { year: 1800 }, ...(description && { description }),
})
const doc: Timeline = {
  id: 't', title: 'T', lanes: [],
  events: [
    ev('vienna', { en: 'Vienna Uprising', hu: 'Bécsi felkelés' }),
    ev('congress', 'Congress of Vienna', 90),
    ev('about', 'Metternich flees', 99, 'He leaves Vienna.'),
    ev('inside', 'Prevention Act'),
    ev('warsaw', 'Warsaw falls', 40),
    ev('war', 'Crimean War', 80),
  ],
}
const ids = (q: string) => searchEvents(doc, q).map((e) => e.id)

describe('search', () => {
  it('puts titles that begin with the text first, descriptions last', () => {
    expect(ids('vienna')).toEqual(['vienna', 'congress', 'about'])
  })
  it('ignores case, accents and word order, in any language', () => {
    expect(ids('BECSI')).toEqual(['vienna'])
    expect(ids('vienna congress')).toEqual(['congress'])
  })
  it('finds text inside words, after better matches', () => {
    expect(ids('ven')).toEqual(['inside'])
    expect(ids('war')).toEqual(['warsaw', 'war'])
  })
  it('finds nothing for nothing, and survives symbols', () => {
    expect(ids('  ')).toEqual([])
    expect(ids('(*')).toEqual([])
  })
})
