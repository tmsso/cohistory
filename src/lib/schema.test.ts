import { describe, expect, it } from 'vitest'
import { parseEnvelope, type Envelope } from './schema'
import { demo1848 } from '../data/demo1848'

const good = (): Envelope => ({
  schemaVersion: 1,
  doc: structuredClone(demo1848),
  view: { ppy: 200, panX: 9000, expandedLaneIds: ['lane_habsburg'], userTouched: true },
  annotations: [{ eventId: 'ev_fr_feb', emoji: '⭐', note: 'here', createdAt: '2026-01-01T00:00:00.000Z' }],
})
const reject = (mutate: (e: any) => void) => {
  const e = good()
  mutate(e)
  const r = parseEnvelope(e)
  expect(r.ok).toBe(false)
  return r.ok ? '' : r.detail
}

describe('parseEnvelope', () => {
  it('round-trips a valid file unchanged', () => {
    const r = parseEnvelope(JSON.parse(JSON.stringify(good())))
    expect(r).toEqual({ ok: true, value: good() })
  })
  it('rejects structural damage', () => {
    for (const junk of [null, 42, 'x', [], {}, { schemaVersion: 1 }]) {
      expect(parseEnvelope(junk).ok).toBe(false)
    }
    reject((e) => delete e.view)
    reject((e) => (e.doc.events = {}))
    reject((e) => (e.view.ppy = NaN))
  })
  it('flags files from a newer version', () => {
    expect(parseEnvelope({ ...good(), schemaVersion: 99 })).toMatchObject({ reason: 'newer' })
  })
  it('rejects broken references, duplicates and cycles', () => {
    expect(reject((e) => (e.doc.events[0].laneId = 'nope'))).toContain('unknown lane')
    expect(reject((e) => (e.doc.events[1].id = e.doc.events[0].id))).toContain('share the id')
    expect(reject((e) => (e.doc.lanes[0].parentId = 'nope'))).toContain('unknown parent')
    expect(
      reject((e) => {
        e.doc.lanes[0].parentId = e.doc.lanes[1].id
        e.doc.lanes[1].parentId = e.doc.lanes[0].id
      }),
    ).toContain('nested inside itself')
  })
  it('rejects bad dates', () => {
    reject((e) => (e.doc.events[0].date.year = null))
    reject((e) => (e.doc.events[0].date.month = 13))
    const span = demo1848.events.findIndex((e) => e.kind === 'span')
    expect(reject((e) => (e.doc.events[span].end = { year: 1700 }))).toContain('ends before')
  })
  it('keeps good annotations and skips damaged ones', () => {
    const e: any = good()
    e.annotations.push(null, { eventId: 'gone', emoji: '⭐' }, { eventId: 'ev_fr_coup', emoji: '<b>' }, { eventId: 'ev_fr_feb', note: 'twice' })
    const r = parseEnvelope(e)
    expect(r.ok && r.value.annotations).toEqual(good().annotations)
    delete e.annotations // files from before this feature
    expect(parseEnvelope(e)).toMatchObject({ ok: true, value: { annotations: [] } })
  })
  it('drops unknown fields, categories and stale expanded ids', () => {
    const e: any = good()
    e.doc.events[0].evil = 'javascript:alert(1)'
    e.doc.events[0].category = 'made-up'
    e.view.expandedLaneIds = ['gone', 3, 'lane_habsburg']
    const r = parseEnvelope(e)
    if (!r.ok) throw new Error(r.detail)
    expect(r.value.doc.events[0]).toEqual(demo1848.events[0])
    expect(r.value.view.expandedLaneIds).toEqual(['lane_habsburg'])
  })
})
