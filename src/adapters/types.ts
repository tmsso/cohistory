// The boundary for outside data. Wikidata is the first source; a CSV file or a
// spreadsheet would implement the same interface (DESIGN.md §6).

import type { TimelineEvent } from '../types/timeline'

export interface SourceQuery {
  /** the source's own id of a place or topic, e.g. Q17 for Japan */
  entityId: string
  /** lane the events are for */
  laneId: string
  /** first and last year, inclusive, astronomical numbering */
  from: number
  to: number
  /** 0-based; pages run from best to least known */
  page: number
}

export interface SourceResult {
  events: TimelineEvent[]
  hasMore: boolean
}

export interface FetchOptions {
  signal?: AbortSignal
  /** skip the cache and ask again */
  refresh?: boolean
}

export interface Source {
  id: string
  fetchEvents(query: SourceQuery, options?: FetchOptions): Promise<SourceResult>
}

/** Every way a source can let us down, so the interface can say something useful. */
export type SourceFailure = 'offline' | 'timeout' | 'busy' | 'failed'

export class SourceError extends Error {
  readonly reason: SourceFailure
  constructor(reason: SourceFailure, detail = '') {
    super(`${reason}${detail && `: ${detail}`}`)
    this.reason = reason
  }
}
