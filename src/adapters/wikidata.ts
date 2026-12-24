// Wikidata → timeline events. Labels, descriptions and dates are CC0; no
// Wikipedia prose is fetched, because that would bring attribution and
// share-alike duties with it.
//
// With no backend, every browser asks Wikidata directly. Treat it as best effort:
// answers are cached for good, failures are typed, and nothing in the app waits
// for it except the import itself.

import { createStore, get, set } from 'idb-keyval'
import type { HDate, TimelineEvent } from '../types/timeline'
import type { Locale, Localized } from '../i18n/locale'
import { newId } from '../lib/laneOps'
import { toFractionalYear } from '../lib/time'
import { categoryFromP31 } from '../categories'
import { EVENT_CLASSES } from './p31'
import { buildEventQuery, PAGE_SIZE } from './wikidataQuery'
import { SourceError, type FetchOptions, type Source, type SourceQuery, type SourceResult } from './types'

const ENDPOINT = 'https://query.wikidata.org/sparql'
/** Wikidata itself gives up at 60 s; big countries take up to about 20 s. */
const TIMEOUT_MS = 50_000

export type Row = Partial<Record<string, { value: string }>>

/** One event as Wikidata describes it, before it is given a lane. This is what gets cached. */
export type Fact = Omit<TimelineEvent, 'id' | 'laneId'> & { sourceRef: { source: 'wikidata'; id: string } }

/**
 * Read a Wikidata time. Uses a pattern, not Date, which mishandles BCE years.
 * Wikidata pads coarse dates to 1 January, so precision decides what is real.
 */
export function parseTime(value?: string, precision?: string): HDate | null {
  const m = /^([+-]?\d+)-(\d\d)-(\d\d)T/.exec(value ?? '')
  if (!m) return null
  const year = Number(m[1])
  const p = Number(precision)
  if (p >= 11) return { year, month: Number(m[2]), day: Number(m[3]) }
  if (p === 10) return { year, month: Number(m[2]) }
  if (p === 9) return { year }
  if (p === 8) return { year, precision: 'decade' }
  if (p === 7) return { year, precision: 'century' }
  return null // millennia and coarser say nothing useful on this axis
}

/**
 * 0-100 from fame (Wikipedia languages) and from rank within the result.
 *
 * Language counts are heavily skewed, hence the logarithm: 200 languages → 100,
 * 47 → 77, 9 → 50. That alone would leave a lane for a lesser-known place empty
 * until deep zoom, so the best of any import are lifted into view.
 */
export function importanceOf(links: number, rank: number): number {
  const fame = 10 + 12 * Math.log2(links + 1)
  const standing = 90 - 60 * Math.sqrt(rank / PAGE_SIZE)
  return Math.round(Math.min(100, Math.max(5, fame, standing)))
}

function localized(row: Row, name: string): Partial<Record<Locale, string>> {
  const out: Partial<Record<Locale, string>> = {}
  for (const l of ['en', 'hu'] as const) {
    const text = row[`${name}_${l}`]?.value
    // Wikidata writes common nouns in lower case ("mohácsi csata"), which looks
    // like a mistake as a title. A label like "Q123" means "no label"
    if (text && !/^Q\d+$/.test(text)) out[l] = text[0].toLocaleUpperCase(l) + text.slice(1)
  }
  return out
}
const orUndefined = (text: Localized) => (Object.keys(text).length > 0 ? text : undefined)

/** Turn result rows into events, best known first. Several rows can describe one event. */
export function toFacts(rows: Row[], firstRank = 0): Fact[] {
  const facts = new Map<string, Fact>()
  const ranked = rows.toSorted((a, b) => Number(b.links?.value ?? 0) - Number(a.links?.value ?? 0))
  for (const row of ranked) {
    const id = row.e?.value.split('/').pop() ?? ''
    if (!/^Q\d+$/.test(id) || facts.has(id)) continue
    const title = localized(row, 'label')
    if (Object.keys(title).length === 0) continue

    const start = parseTime(row.s?.value, row.sp?.value)
    const end = parseTime(row.t?.value, row.tp?.value)
    const date = parseTime(row.d?.value, row.dp?.value) ?? start ?? end
    if (!date) continue
    const isSpan = start && end && toFractionalYear(start) < toFractionalYear(end)

    const category = categoryFromP31(row.c?.value.split('/').pop())
    const article = localized(row, 'article')
    facts.set(id, {
      title,
      importance: importanceOf(Number(row.links?.value ?? 0), firstRank + facts.size),
      // "general" is a class nobody chose; the title may say something better
      ...(category && category !== 'general' && { category }),
      ...(orUndefined(localized(row, 'desc')) && { description: localized(row, 'desc') }),
      sourceRef: { source: 'wikidata', id, ...(orUndefined(article) && { article }) },
      ...(isSpan ? { kind: 'span', start, end } : { kind: 'point', date }),
    } as Fact)
  }
  return [...facts.values()]
}

async function askWikidata(query: string, signal?: AbortSignal): Promise<Row[]> {
  if (!navigator.onLine) throw new SourceError('offline')
  const timeout = AbortSignal.timeout(TIMEOUT_MS)
  let response: Response
  try {
    response = await fetch(`${ENDPOINT}?${new URLSearchParams({ query, format: 'json' })}`, {
      headers: { Accept: 'application/sparql-results+json' },
      signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
    })
    if (response.status === 429 || response.status === 503) throw new SourceError('busy')
    if (response.status === 504) throw new SourceError('timeout')
    if (!response.ok) throw new SourceError('failed', String(response.status))
    const body = (await response.json()) as { results?: { bindings?: Row[] } }
    if (!Array.isArray(body.results?.bindings)) throw new SourceError('failed', 'unexpected answer')
    return body.results.bindings
  } catch (e) {
    if (e instanceof SourceError || signal?.aborted) throw e
    if (timeout.aborted) throw new SourceError('timeout')
    // A slow query is cut off mid-JSON, which surfaces as a syntax error.
    if (e instanceof SyntaxError) throw new SourceError('timeout')
    throw new SourceError(navigator.onLine ? 'failed' : 'offline', String(e))
  }
}

interface CacheEntry {
  facts: Fact[]
  hasMore: boolean
}
/** Bump when the query or the shape of a Fact changes. */
const CACHE_VERSION = 1

// A database of its own, so cached answers never mix with the user's timeline.
let store: ReturnType<typeof createStore> | undefined
const cache = () => (store ??= createStore('cohistory-wikidata', 'answers'))

export const wikidata: Source = {
  id: 'wikidata',

  async fetchEvents(query: SourceQuery, { signal, refresh }: FetchOptions = {}): Promise<SourceResult> {
    const { entityId, from, to, page, laneId } = query
    const key = `v${CACHE_VERSION}:${entityId}:${from}:${to}:${page}`
    let entry = refresh ? undefined : await get<CacheEntry>(key, cache()).catch(() => undefined)
    if (!entry) {
      const rows = await askWikidata(buildEventQuery(query, EVENT_CLASSES), signal)
      // The query asks for one event more than a page, to learn whether there is a next one.
      const facts = toFacts(rows, page * PAGE_SIZE)
      const hasMore = new Set(rows.map((r) => r.e?.value)).size > PAGE_SIZE
      entry = { facts: facts.slice(0, PAGE_SIZE), hasMore }
      await set(key, entry, cache()).catch(() => {}) // a full disk only costs a refetch
    }
    return {
      events: entry.facts.map((f) => ({ ...f, id: newId('ev'), laneId }) as TimelineEvent),
      hasMore: entry.hasMore,
    }
  },
}
