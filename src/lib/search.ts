// Finding events by what they are called.

import type { Timeline, TimelineEvent } from '../types/timeline'
import type { Localized } from '../i18n/locale'
import { eventStartYear } from './time'

const LIMIT = 50

/** Lower case without accents, so that "becs" finds "Bécs". */
export const fold = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()

/** Every language counts: people may remember either name. */
const texts = (l: Localized | undefined) =>
  (l === undefined ? [] : typeof l === 'string' ? [l] : Object.values(l)).map(fold)

/** How well one text matches: 0 whole beginning, 1 every word begins a word, 2 somewhere inside. */
function rank(text: string, words: string[], query: string): number | null {
  if (!words.every((w) => text.includes(w))) return null
  if (text.startsWith(query)) return 0
  const parts = text.split(/[^\p{L}\p{N}]+/u)
  return words.every((w) => parts.some((p) => p.startsWith(w))) ? 1 : 2
}

/** Best matches first: titles before descriptions, then the better known. */
export function searchEvents(doc: Timeline, text: string): TimelineEvent[] {
  const query = fold(text).trim().replace(/\s+/g, ' ')
  if (!query) return []
  const words = query.split(' ')
  const found: { e: TimelineEvent; score: number }[] = []
  for (const e of doc.events) {
    const best = (l: Localized | undefined, extra: number) =>
      texts(l).flatMap((s) => {
        const r = rank(s, words, query)
        return r === null ? [] : [r + extra]
      })
    const scores = [...best(e.title, 0), ...best(e.description, 3)]
    if (scores.length > 0) found.push({ e, score: Math.min(...scores) })
  }
  return found
    .sort((a, b) => a.score - b.score || b.e.importance - a.e.importance || eventStartYear(a.e) - eventStartYear(b.e))
    .slice(0, LIMIT)
    .map((f) => f.e)
}
