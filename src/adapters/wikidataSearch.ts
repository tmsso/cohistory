// Finding the place or topic a user means, on www.wikidata.org's API. This is a
// different, much faster service than the query one in wikidata.ts.

import { getLocale } from '../i18n/locale'
import type { LaneKind } from '../types/timeline'
import { SourceError } from './types'

const API = 'https://www.wikidata.org/w/api.php'
const TIMEOUT_MS = 12_000

export interface Entity {
  id: string
  label: string
  description: string
}

async function ask(params: Record<string, string>, signal?: AbortSignal): Promise<unknown> {
  if (!navigator.onLine) throw new SourceError('offline')
  const timeout = AbortSignal.timeout(TIMEOUT_MS)
  try {
    // origin=* asks for an anonymous cross-origin answer
    const response = await fetch(`${API}?${new URLSearchParams({ ...params, format: 'json', origin: '*' })}`, {
      signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
    })
    if (response.status === 429 || response.status === 503) throw new SourceError('busy')
    if (!response.ok) throw new SourceError('failed', String(response.status))
    return await response.json()
  } catch (e) {
    if (e instanceof SourceError || signal?.aborted) throw e
    if (timeout.aborted) throw new SourceError('timeout')
    throw new SourceError(navigator.onLine ? 'failed' : 'offline', String(e))
  }
}

export async function searchEntities(text: string, signal?: AbortSignal): Promise<Entity[]> {
  const language = getLocale()
  const answer = (await ask(
    { action: 'wbsearchentities', search: text, language, uselang: language, type: 'item', limit: '8' },
    signal,
  )) as { search?: { id?: string; label?: string; description?: string }[] }
  return (answer.search ?? []).flatMap(({ id, label, description }) =>
    id && /^Q\d+$/.test(id) ? [{ id, label: label ?? id, description: description ?? '' }] : [],
  )
}

/** A place has coordinates (P625) on Wikidata; anything else becomes a theme lane. */
export async function laneKindOf(id: string, signal?: AbortSignal): Promise<LaneKind> {
  const answer = (await ask({ action: 'wbgetclaims', entity: id, property: 'P625' }, signal)) as {
    claims?: { P625?: unknown[] }
  }
  return answer.claims?.P625?.length ? 'region' : 'theme'
}
