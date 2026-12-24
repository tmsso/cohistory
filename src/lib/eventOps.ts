// Changing single events: pure document → document functions, like laneOps.ts.

import type { Lane, Timeline, TimelineEvent } from '../types/timeline'
import { getLocale, localize, type Localized } from '../i18n/locale'
import { addLane, lanesUpdatedWith } from './importLane'

/** Importance in the three steps people choose from. */
export const LEVELS = { major: 90, normal: 65, detail: 30 } as const
export type Level = keyof typeof LEVELS

export const levelOf = (importance: number): Level =>
  importance >= 78 ? 'major' : importance >= 48 ? 'normal' : 'detail'

/** An imported event has a finer value, which is kept until another step is chosen. */
export const importanceFor = (level: Level, old?: number): number =>
  old !== undefined && levelOf(old) === level ? old : LEVELS[level]

/**
 * New text for a title or description. With several languages, only the one in use
 * changes; text typed for a new event belongs to all of them.
 */
export function retext(old: Localized | undefined, text: string): Localized {
  if (old === undefined) return text
  if (localize(old) === text) return old
  return typeof old === 'string' ? text : { ...old, [getLocale()]: text }
}

/** Comparable form of an event's own content: where it sits does not count. */
function content(e: TimelineEvent): string {
  return JSON.stringify({ ...e, laneId: '', edited: true }, (_, v: unknown) =>
    v !== null && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.entries(v).sort()) : v,
  )
}

/**
 * An imported event that is deleted or moved out of reach would return with the next
 * update from Wikidata, so its lane remembers not to add it again.
 */
function withoutReturn(doc: Timeline, event: TimelineEvent, movedTo?: string): Lane[] {
  const qid = event.sourceRef?.id
  if (!qid) return doc.lanes
  const byId = new Map(doc.lanes.map((l) => [l.id, l]))
  let from = byId.get(event.laneId)
  while (from && !from.source) from = byId.get(from.parentId ?? '')
  const source = from?.source
  const home = source?.part ? doc.lanes.find((l) => l.source?.id === source.id && !l.source.part) : from
  if (!home?.source) return doc.lanes
  if (movedTo && lanesUpdatedWith(doc, home.id, home.source.id).has(movedTo)) return doc.lanes
  const skip = [...new Set([...(home.source.skip ?? []), qid])]
  return doc.lanes.map((l) => (l.id === home.id ? { ...l, source: { ...l.source!, skip } } : l))
}

/** Put a changed event in place of the old one. Returns the same document if nothing changed. */
export function replaceEvent(doc: Timeline, event: TimelineEvent): Timeline {
  const old = doc.events.find((e) => e.id === event.id)
  if (!old) return doc
  const changed = content(old) !== content(event)
  const moved = old.laneId !== event.laneId
  if (!changed && !moved) return doc
  const next = changed && event.sourceRef ? { ...event, edited: true as const } : event
  return {
    ...doc,
    lanes: moved ? withoutReturn(doc, old, event.laneId) : doc.lanes,
    events: doc.events.map((e) => (e.id === event.id ? next : e)),
  }
}

/** Add an event; with `newLane`, on a new lane at the bottom, whose id the event carries. */
export function addEvent(doc: Timeline, event: TimelineEvent, newLane?: string): Timeline {
  if (newLane === undefined) return { ...doc, events: [...doc.events, event] }
  return addLane(doc, { id: event.laneId, title: newLane, kind: 'region' }, [event])
}

export function deleteEvent(doc: Timeline, eventId: string): Timeline {
  const old = doc.events.find((e) => e.id === eventId)
  if (!old) return doc
  return { ...doc, lanes: withoutReturn(doc, old), events: doc.events.filter((e) => e.id !== eventId) }
}
