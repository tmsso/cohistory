// Rules of the two games, free of any interface. Randomness is passed in, so
// tests can replay a game.

import type { Timeline, TimelineEvent } from '../types/timeline'
import { localize } from '../i18n/locale'

export const ROUNDS = 5
/** Obscure events make for frustrating questions: ask only about the best known. */
const POOL_SIZE = 60

export type Random = () => number
export type Pair = [TimelineEvent, TimelineEvent]
export type Order = 'first' | 'same' | 'second'

export const startYear = (e: TimelineEvent) => (e.kind === 'point' ? e.date.year : e.start.year)

/** The same happening can sit on two lanes, e.g. one war imported for both sides. */
export function sameEvent(a: TimelineEvent, b: TimelineEvent): boolean {
  if (a.id === b.id) return true
  if (a.sourceRef && b.sourceRef) return a.sourceRef.id === b.sourceRef.id
  return localize(a.title) === localize(b.title)
}

/** Events with a definite year that their own title does not give away. */
export function questionPool(doc: Timeline): TimelineEvent[] {
  return doc.events
    .filter((e) => {
      const date = e.kind === 'point' ? e.date : e.start
      const vague = date.circa || (date.precision ?? 'year') === 'decade' || date.precision === 'century'
      return !vague && e.subject !== 'person' && !/\d\d/.test(localize(e.title))
    })
    .sort((a, b) => b.importance - a.importance)
    .slice(0, POOL_SIZE)
}

function shuffled<T>(items: readonly T[], random: Random): T[] {
  const out = [...items]
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1))
    ;[out[i], out[j]] = [out[j], out[i]]
  }
  return out
}

/** Questions for "guess the year"; fewer than ROUNDS if the timeline is too small. */
export function yearQuestions(doc: Timeline, random: Random): TimelineEvent[] {
  const picked: TimelineEvent[] = []
  for (const e of shuffled(questionPool(doc), random)) {
    if (picked.length === ROUNDS) break
    if (!picked.some((p) => sameEvent(p, e))) picked.push(e)
  }
  return picked
}

/** Pairs from different top-level lanes: this app is about what happened side by side. */
export function pairQuestions(doc: Timeline, random: Random): Pair[] {
  const parentOf = new Map(doc.lanes.map((l) => [l.id, l.parentId]))
  const topLane = (e: TimelineEvent) => parentOf.get(e.laneId) ?? e.laneId
  const pool = shuffled(questionPool(doc), random)
  const pairs: Pair[] = []
  const used = new Set<string>()
  for (const a of pool) {
    if (pairs.length === ROUNDS) break
    if (used.has(a.id)) continue
    const b = pool.find((x) => !used.has(x.id) && topLane(x) !== topLane(a) && !sameEvent(a, x))
    if (!b) continue
    used.add(a.id).add(b.id)
    pairs.push([a, b])
  }
  return pairs
}

export type Closeness = 'exact' | 'decade' | 'century' | 'far'

/** Exact year: a trophy. Within a decade: points, more the closer. Within a century: kind words. */
export function scoreYear(guess: number, actual: number): { closeness: Closeness; points: number; off: number } {
  const off = Math.abs(guess - actual)
  if (off === 0) return { closeness: 'exact', points: 15, off }
  if (off <= 10) return { closeness: 'decade', points: 11 - off, off }
  return { closeness: off <= 100 ? 'century' : 'far', points: 0, off }
}

export function orderOf([a, b]: Pair): Order {
  const d = startYear(a) - startYear(b)
  return d === 0 ? 'same' : d < 0 ? 'first' : 'second'
}
export const ORDER_POINTS = 5
