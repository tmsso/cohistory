import { describe, expect, it } from 'vitest'
import france from './fixtures/france.json'
import japan from './fixtures/japan.json'
import { EVENT_CLASSES } from './p31'
import { importanceOf, parseTime, toFacts, type Row } from './wikidata'
import { buildEventQuery } from './wikidataQuery'
import { computeLaneRows } from '../render/geometry'
import { eventAlpha, fitView, visibilityThreshold } from '../lib/scale'
import { parseEnvelope } from '../lib/schema'
import type { Timeline, TimelineEvent } from '../types/timeline'

// Real answers from query.wikidata.org, recorded 2026-12-24 for 1600–1900.
const sets = { japan: japan as Row[], france: france as Row[] }
const docOf = (rows: Row[]): Timeline => ({
  id: 't', title: 't',
  lanes: [{ id: 'l', kind: 'region', title: 'L', order: 0, parentId: null }],
  events: toFacts(rows).map((f, i) => ({ ...f, id: `e${i}`, laneId: 'l' }) as TimelineEvent),
})

describe('parseTime', () => {
  it('keeps only what the precision supports', () => {
    expect(parseTime('1600-10-21T00:00:00Z', '11')).toEqual({ year: 1600, month: 10, day: 21 })
    expect(parseTime('1854-03-01T00:00:00Z', '10')).toEqual({ year: 1854, month: 3 })
    expect(parseTime('1603-01-01T00:00:00Z', '9')).toEqual({ year: 1603 }) // not "1 January"
    expect(parseTime('1840-01-01T00:00:00Z', '8')).toEqual({ year: 1840, precision: 'decade' })
    expect(parseTime('-0043-03-15T00:00:00Z', '11')).toEqual({ year: -43, month: 3, day: 15 }) // 44 BCE
    expect(parseTime('1000-01-01T00:00:00Z', '6')).toBeNull()
    expect(parseTime('http://www.wikidata.org/.well-known/genid/x', '9')).toBeNull()
    expect(parseTime()).toBeNull()
  })
})

describe('toFacts', () => {
  it('turns real answers into valid, unique events', () => {
    for (const rows of Object.values(sets)) {
      const doc = docOf(rows)
      expect(doc.events.length).toBeGreaterThan(130)
      expect(new Set(doc.events.map((e) => e.sourceRef!.id)).size).toBe(doc.events.length)
      const saved = { schemaVersion: 1, doc, view: { ppy: 1, panX: 0, expandedLaneIds: [] }, annotations: [] }
      const back = parseEnvelope(JSON.parse(JSON.stringify(saved)))
      expect(back.ok && back.value.doc).toEqual(doc) // survives save and reload intact
    }
  })
  it('reads a known event correctly', () => {
    const facts = toFacts(sets.japan)
    expect(facts.find((f) => f.sourceRef.id === 'Q234188')).toMatchObject({
      kind: 'point', category: 'war', date: { year: 1600, month: 10, day: 21 },
      title: { en: 'Battle of Sekigahara', hu: 'Szekigaharai csata' },
    })
    expect(facts.find((f) => f.sourceRef.id === 'Q184963')).toMatchObject({
      kind: 'span', start: { year: 1603 }, end: { year: 1868 },
    })
  })
  it('gives almost every event a category', () => {
    for (const rows of Object.values(sets)) {
      const facts = toFacts(rows)
      expect(facts.filter((f) => f.category).length / facts.length).toBeGreaterThan(0.8)
    }
  })
  it('skips unusable rows', () => {
    const e = { value: 'http://www.wikidata.org/entity/Q1' }
    expect(toFacts([{ e }, { e, label_en: { value: 'No date' } }, { label_en: { value: 'No id' } }])).toEqual([])
  })
})

describe('level of detail on imported data', () => {
  // "shown" means at least half opaque; fainter ones only hint at more
  it('shows a readable handful when fitted to a phone, and spreads the rest over zoom', () => {
    for (const rows of Object.values(sets)) {
      const doc = docOf(rows)
      const at = (ppy: number) =>
        doc.events.filter((e) => eventAlpha(e.importance, visibilityThreshold(ppy)) >= 0.5).length
      const fitted = at(fitView(258, doc).ppy)
      expect(fitted).toBeGreaterThanOrEqual(7)
      expect(fitted).toBeLessThanOrEqual(25)
      expect(at(6)).toBeGreaterThan(fitted * 1.5)
      expect(at(220)).toBe(doc.events.length)
      expect(computeLaneRows(doc, 700)[0].subRows).toBeLessThanOrEqual(8)
    }
  })
  it('ranks by fame, never outside 0-100', () => {
    expect(importanceOf(200, 0)).toBe(100)
    expect(importanceOf(47, 80)).toBe(77)
    expect(importanceOf(0, 5000)).toBeGreaterThanOrEqual(5)
  })
})

describe('buildEventQuery', () => {
  const q = { entityId: 'Q17', from: 1600, to: 1900, page: 1 }
  it('covers the range inclusively and pages', () => {
    const sparql = buildEventQuery(q, EVENT_CLASSES)
    expect(sparql).toContain('"1600-01-01T00:00:00Z"')
    expect(sparql).toContain('"1901-01-01T00:00:00Z"')
    expect(sparql).toContain('LIMIT 151 OFFSET 150')
    expect(buildEventQuery({ ...q, from: -43 }, EVENT_CLASSES)).toContain('"-0043-01-01')
  })
  it('refuses anything that is not an id or a whole number', () => {
    expect(() => buildEventQuery({ ...q, entityId: 'Q1 } DROP' }, [])).toThrow()
    expect(() => buildEventQuery({ ...q, from: NaN }, [])).toThrow()
  })
})
