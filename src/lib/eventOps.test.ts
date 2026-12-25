import { afterEach, describe, expect, it } from 'vitest'
import { setLocale } from '../i18n/locale'
import type { LaneSource, Timeline, TimelineEvent } from '../types/timeline'
import { dateInput, daysInMonth, readDate } from './dateInput'
import { addEvent, deleteEvent, importanceFor, levelOf, LEVELS, replaceEvent, retext, type Level } from './eventOps'
import { addLane, updateImportedLane } from './importLane'
import { splitLane } from './laneOps'
import { parseEnvelope } from './schema'
import { eventAlpha, visibilityThreshold, zoomToShow } from './scale'
import { demo1848 } from '../data/demo1848'

afterEach(() => setLocale('en'))

const source: LaneSource = { source: 'wikidata', id: 'Q17', from: 1600, to: 1900, pages: 1, more: false }
const imported = (id: string, qid: string, title = qid): TimelineEvent => ({
  id, laneId: '', title: { en: title }, importance: 57, kind: 'point', date: { year: 1700 }, sourceRef: { source: 'wikidata', id: qid },
})
const doc = addLane(demo1848, { id: 'jp', title: 'Japan', kind: 'region', source }, [imported('a', 'Q1'), imported('b', 'Q2')])
const get = (d: Timeline, id: string) => d.events.find((e) => e.id === id)
const update = (d: Timeline) => updateImportedLane(d, 'jp', { ...source, pages: 2 }, [imported('x', 'Q1', 'New'), imported('y', 'Q2', 'New')])

describe('hand edits and updates from the source', () => {
  it('keeps an edited event and refreshes the others', () => {
    const edited = replaceEvent(doc, { ...get(doc, 'a')!, title: 'Mine' })
    const { doc: after, added } = update(edited)
    expect(added).toBe(0)
    expect(get(after, 'a')).toMatchObject({ title: 'Mine', edited: true })
    expect(get(after, 'b')!.title).toEqual({ en: 'New' })
  })
  it('does not bring back a deleted event, however often it updates', () => {
    const once = update(deleteEvent(doc, 'a'))
    const twice = update(once.doc)
    expect([once.added, twice.added]).toEqual([0, 0])
    expect(twice.doc.events.some((e) => e.sourceRef?.id === 'Q1')).toBe(false)
  })
  it('does not add a second copy of an event moved to an unrelated lane', () => {
    const { doc: after, added } = update(replaceEvent(doc, { ...get(doc, 'a')!, laneId: 'lane_india' }))
    expect(added).toBe(0)
    expect(get(after, 'a')).toMatchObject({ laneId: 'lane_india' })
    expect(get(after, 'a')!.edited).toBeUndefined() // moving is not editing
  })
  it('remembers a deletion from a lane that was split off', () => {
    const split = splitLane(doc, 'jp', new Set(['a']), 'Part')
    expect(update(deleteEvent(split, 'a')).added).toBe(0)
  })
  it('survives saving and loading', () => {
    const d = deleteEvent(replaceEvent(doc, { ...get(doc, 'a')!, title: 'Mine' }), 'b')
    const saved = parseEnvelope(JSON.parse(JSON.stringify({
      schemaVersion: 1, doc: d, annotations: [], view: { ppy: 1, panX: 0, expandedLaneIds: [], userTouched: true },
    })))
    expect(saved.ok && saved.value.doc).toEqual(d)
  })
  it('leaves the document alone when nothing changed', () => {
    const e = get(doc, 'a')!
    const reordered = Object.fromEntries(Object.entries(e).reverse()) as unknown as TimelineEvent
    expect(replaceEvent(doc, reordered)).toBe(doc)
  })
})

describe('adding', () => {
  it('puts the event on an existing lane, or on a new one at the bottom', () => {
    const e = { ...imported('n', 'Q9'), laneId: 'lane_india' }
    expect(addEvent(demo1848, e).lanes).toBe(demo1848.lanes)
    const after = addEvent(demo1848, { ...e, laneId: 'fresh' }, 'Mine')
    expect(after.lanes.at(-1)).toMatchObject({ id: 'fresh', title: 'Mine', parentId: null })
    expect(after.events.at(-1)!.laneId).toBe('fresh')
  })
})

describe('text in several languages', () => {
  it('changes only the language in use', () => {
    setLocale('hu')
    expect(retext({ en: 'War', hu: 'Harc' }, 'Háború')).toEqual({ en: 'War', hu: 'Háború' })
    expect(retext({ en: 'War' }, 'War')).toEqual({ en: 'War' }) // the fallback, left as it was
    expect(retext('War', 'Háború')).toBe('Háború')
    expect(retext(undefined, 'Háború')).toBe('Háború')
  })
})

describe('dates being typed', () => {
  it('returns an untouched date unchanged, vague ones included', () => {
    for (const d of [{ year: -43 }, { year: 1801, precision: 'century' as const }, { year: 1848, month: 3, day: 15, circa: true }, { year: -12000 }]) {
      expect(readDate(dateInput(d))).toEqual(d)
    }
  })
  it('drops the vagueness once a real date is entered', () => {
    expect(readDate({ ...dateInput({ year: 1801, precision: 'century' }), month: 5 })).toEqual({ year: 1801, month: 5 })
  })
  it('never yields a day that does not exist', () => {
    expect([daysInMonth(2, 1847), daysInMonth(2, 1848), daysInMonth(2, 1500), daysInMonth(4, 1848)]).toEqual([28, 29, 29, 30])
    expect(readDate({ ...dateInput({ year: 1847 }), month: 2, day: 30 })).toEqual({ year: 1847, month: 2, day: 28 })
  })
  it('is null without a usable year', () => {
    expect(readDate({ ...dateInput({ year: 1 }), year: { text: 'x', bce: false } })).toBeNull()
  })
})

describe('importance in three steps', () => {
  it('keeps a finer value until another step is chosen', () => {
    expect(importanceFor('normal', 57)).toBe(57)
    expect(importanceFor('major', 57)).toBe(LEVELS.major)
    for (const l of Object.keys(LEVELS) as Level[]) expect(levelOf(LEVELS[l])).toBe(l)
  })
  it('knows the zoom at which an event is fully visible', () => {
    for (const importance of [30, 49, 65, 80]) {
      const ppy = zoomToShow(importance)
      expect(eventAlpha(importance, visibilityThreshold(ppy * 1.001)), `${importance}`).toBeCloseTo(1, 1)
      expect(eventAlpha(importance, visibilityThreshold(ppy / 1.5)), `${importance}`).toBeLessThan(1)
    }
    expect(eventAlpha(LEVELS.major, visibilityThreshold(0.05))).toBe(1)
  })
})
