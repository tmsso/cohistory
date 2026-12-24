// The saved/exported file format and its guard. Everything read from disk or an
// imported file passes through parseEnvelope, which rebuilds the document from
// known fields only: the rest of the app can then trust its invariants
// (unique ids, valid lane references, no parent cycles, ordered dates).

import type { HDate, Lane, LaneKind, LaneSource, Precision, SourceRef, Subject, Timeline, TimelineEvent } from '../types/timeline'
import { CATEGORIES, type Category } from '../categories'
import { EMOJI, MAX_NOTE, type Annotation } from '../types/annotations'
import { LOCALES, type Locale, type Localized } from '../i18n/locale'
import { clampPpy } from './scale'
import { toFractionalYear } from './time'

export const SCHEMA_VERSION = 1

export interface SavedView {
  ppy: number
  panX: number
  expandedLaneIds: string[]
  /** false while the view still auto-fits to the screen width */
  userTouched: boolean
}

export interface Envelope {
  schemaVersion: number
  doc: Timeline
  view: SavedView
  annotations: Annotation[]
}

export type ParseResult =
  | { ok: true; value: Envelope }
  | { ok: false; reason: 'newer' | 'invalid'; detail: string }

class Invalid extends Error {}

type Obj = Record<string, unknown>

const LANE_KINDS: LaneKind[] = ['region', 'theme', 'event']
const PRECISIONS: Precision[] = ['day', 'month', 'year', 'decade', 'century']
const MAX_YEAR = 20_000

function obj(v: unknown, what: string): Obj {
  if (typeof v !== 'object' || v === null || Array.isArray(v)) throw new Invalid(`${what} is missing or malformed`)
  return v as Obj
}
function arr(v: unknown, what: string): unknown[] {
  if (!Array.isArray(v)) throw new Invalid(`${what} is not a list`)
  return v
}
function str(v: unknown, what: string): string {
  if (typeof v !== 'string' || v === '') throw new Invalid(`${what} is missing`)
  return v
}
function parseText(v: unknown, what: string): Localized {
  if (typeof v === 'string') return str(v, what)
  const o = obj(v, what)
  const out: Partial<Record<Locale, string>> = {}
  for (const l of LOCALES) if (typeof o[l] === 'string' && o[l] !== '') out[l] = o[l]
  if (Object.keys(out).length === 0) throw new Invalid(`${what} is missing`)
  return out
}
function num(v: unknown, what: string): number {
  if (typeof v !== 'number' || !Number.isFinite(v)) throw new Invalid(`${what} is not a number`)
  return v
}
function int(v: unknown, lo: number, hi: number, what: string): number {
  const n = num(v, what)
  if (!Number.isInteger(n) || n < lo || n > hi) throw new Invalid(`${what} is out of range`)
  return n
}

function parseDate(v: unknown, what: string): HDate {
  const o = obj(v, what)
  const d: HDate = { year: int(o.year, -MAX_YEAR, MAX_YEAR, `${what} year`) }
  if (o.month !== undefined) d.month = int(o.month, 1, 12, `${what} month`)
  if (o.day !== undefined) d.day = int(o.day, 1, 31, `${what} day`)
  if (o.circa === true) d.circa = true
  if (PRECISIONS.includes(o.precision as Precision)) d.precision = o.precision as Precision
  return d
}

/** Like an event's provenance: optional, so dropped rather than rejected. */
function parseLaneSource(v: unknown): { source?: LaneSource } {
  const { source, id, from, to, pages, more, part, skip } = (v ?? {}) as Obj
  const whole = (n: unknown): n is number => Number.isInteger(n)
  if (source !== 'wikidata' || typeof id !== 'string' || !/^Q\d+$/.test(id)) return {}
  if (!whole(from) || !whole(to) || !whole(pages) || pages < 1) return {}
  const skipped = Array.isArray(skip) ? skip.filter((q): q is string => typeof q === 'string' && /^Q\d+$/.test(q)) : []
  return {
    source: {
      source, id, from, to, pages, more: more === true,
      ...(part === true && { part }),
      ...(skipped.length > 0 && { skip: skipped }),
    },
  }
}

function parseLane(v: unknown): Lane {
  const o = obj(v, 'a lane')
  const id = str(o.id, 'a lane id')
  return {
    id,
    kind: LANE_KINDS.includes(o.kind as LaneKind) ? (o.kind as LaneKind) : 'region',
    title: str(o.title, `the title of lane ${id}`),
    order: num(o.order, `the order of lane ${id}`),
    parentId: o.parentId == null ? null : str(o.parentId, `the parent of lane ${id}`),
    ...parseLaneSource(o.source),
  }
}

/** Provenance is optional: keep it when sound, drop it otherwise. */
function parseSourceRef(v: unknown): { sourceRef?: SourceRef } {
  const o = (v ?? {}) as Obj
  if (o.source !== 'wikidata' || typeof o.id !== 'string' || !/^Q\d+$/.test(o.id)) return {}
  const article = o.article === undefined ? undefined : parseText(o.article, 'an article title')
  return {
    sourceRef: { source: 'wikidata', id: o.id, ...(typeof article === 'object' && { article }) },
  }
}

function parseEvent(v: unknown): TimelineEvent {
  const o = obj(v, 'an event')
  const id = str(o.id, 'an event id')
  const what = `event ${id}`
  const base = {
    id,
    laneId: str(o.laneId, `the lane of ${what}`),
    title: parseText(o.title, `the title of ${what}`),
    importance: Math.min(100, Math.max(0, num(o.importance, `the importance of ${what}`))),
    ...(o.description !== undefined && { description: parseText(o.description, `the description of ${what}`) }),
    ...parseSourceRef(o.sourceRef),
    ...(o.edited === true && { edited: true as const }),
    ...((o.subject === 'person' || o.subject === 'work') && { subject: o.subject as Subject }),
    // an unknown category (e.g. from a hand-edited file) falls back to inference
    ...(CATEGORIES.includes(o.category as Category) ? { category: o.category as Category } : {}),
  }
  if (o.kind === 'point') return { ...base, kind: 'point', date: parseDate(o.date, `the date of ${what}`) }
  if (o.kind === 'span') {
    const start = parseDate(o.start, `the start of ${what}`)
    const end = parseDate(o.end, `the end of ${what}`)
    if (toFractionalYear(end) < toFractionalYear(start)) throw new Invalid(`${what} ends before it starts`)
    return { ...base, kind: 'span', start, end }
  }
  throw new Invalid(`${what} is neither a point nor a span`)
}

function assertUnique(ids: string[], what: string): void {
  const seen = new Set<string>()
  for (const id of ids) {
    if (seen.has(id)) throw new Invalid(`two ${what} share the id ${id}`)
    seen.add(id)
  }
}

function parseDoc(v: unknown): Timeline {
  const o = obj(v, 'the timeline')
  const lanes = arr(o.lanes, 'the lane list').map(parseLane)
  const events = arr(o.events, 'the event list').map(parseEvent)
  assertUnique(lanes.map((l) => l.id), 'lanes')
  assertUnique(events.map((e) => e.id), 'events')

  const byId = new Map(lanes.map((l) => [l.id, l]))
  for (const l of lanes) {
    // Walk to the root; a cycle would make every tree walk in the app recurse forever.
    const path = new Set([l.id])
    for (let p = l.parentId; p !== null; ) {
      if (path.has(p)) throw new Invalid(`lane ${l.id} is nested inside itself`)
      path.add(p)
      const parent = byId.get(p)
      if (!parent) throw new Invalid(`lane ${l.id} has an unknown parent`)
      p = parent.parentId
    }
  }
  for (const e of events) {
    if (!byId.has(e.laneId)) throw new Invalid(`event ${e.id} is on an unknown lane`)
  }
  return { id: str(o.id, 'the timeline id'), title: str(o.title, 'the timeline title'), lanes, events }
}

/** Personal marks are extras: a damaged one is skipped, never a reason to refuse the file. */
function parseAnnotations(v: unknown, doc: Timeline): Annotation[] {
  const eventIds = new Set(doc.events.map((e) => e.id))
  const out: Annotation[] = []
  for (const raw of Array.isArray(v) ? v : []) {
    const o = (raw ?? {}) as Obj
    if (typeof o.eventId !== 'string' || !eventIds.delete(o.eventId)) continue
    const emoji = EMOJI.find((e) => e === o.emoji)
    const note = typeof o.note === 'string' ? o.note.trim().slice(0, MAX_NOTE) : ''
    if (!emoji && !note) continue
    out.push({
      eventId: o.eventId,
      ...(emoji && { emoji }),
      ...(note && { note }),
      createdAt: typeof o.createdAt === 'string' ? o.createdAt : new Date(0).toISOString(),
    })
  }
  return out
}

export function parseEnvelope(raw: unknown): ParseResult {
  try {
    const o = obj(raw, 'the file content')
    const version = int(o.schemaVersion, 1, Number.MAX_SAFE_INTEGER, 'the schema version')
    if (version > SCHEMA_VERSION) return { ok: false, reason: 'newer', detail: `schema ${version}` }
    const doc = parseDoc(o.doc)
    const view = obj(o.view, 'the saved view')
    const laneIds = new Set(doc.lanes.map((l) => l.id))
    return {
      ok: true,
      value: {
        schemaVersion: SCHEMA_VERSION,
        doc,
        view: {
          ppy: clampPpy(num(view.ppy, 'the zoom level')),
          panX: num(view.panX, 'the pan position'),
          expandedLaneIds: arr(view.expandedLaneIds, 'the expanded lanes').filter(
            (id): id is string => typeof id === 'string' && laneIds.has(id),
          ),
          userTouched: view.userTouched === true,
        },
        annotations: parseAnnotations(o.annotations, doc),
      },
    }
  } catch (e) {
    if (e instanceof Invalid) return { ok: false, reason: 'invalid', detail: e.message }
    throw e
  }
}
