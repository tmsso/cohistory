// Core data model for cohistory (DESIGN.md §3).
// Hand-authored first; shaped so an optional Wikidata/CSV adapter can emit it later.

import type { Category } from '../categories'
import type { Locale, Localized } from '../i18n/locale'

/** Precision of a historical date — drives uncertainty rendering. */
export type Precision = 'day' | 'month' | 'year' | 'decade' | 'century'

/**
 * A historical date. `year` may be negative for BCE (astronomical numbering:
 * year 0 == 1 BCE). `month`/`day` are optional; absence means year-level precision.
 */
export interface HDate {
  year: number
  month?: number // 1-12
  day?: number // 1-31
  circa?: boolean
  precision?: Precision
}

export type LaneKind = 'region' | 'theme' | 'event'

/** A horizontal track. `parentId` supports vertical drill-down (Phase 4). */
export interface LaneSource {
  source: 'wikidata'
  /** Wikidata item id of the place or topic */
  id: string
  from: number
  to: number
  /** result pages fetched so far, and whether there are more */
  pages: number
  more: boolean
  /** Holds events split off from the lane that is kept up to date with this source. */
  part?: true
  /** items the user deleted or moved away; an update does not bring them back */
  skip?: string[]
}

export interface Lane {
  id: string
  kind: LaneKind
  title: string
  order: number
  parentId: string | null
  /** Set on a lane filled from a source, so it can be updated later. */
  source?: LaneSource
}

export type Subject = 'person' | 'work'

export interface SourceRef {
  source: 'wikidata'
  /** Wikidata item id, e.g. Q234188 */
  id: string
  /** Wikipedia article titles by language (titles, not URLs: links are built from them) */
  article?: Partial<Record<Locale, string>>
}

interface EventBase {
  id: string
  laneId: string
  title: Localized
  /** 0-100; drives level-of-detail visibility (Phase 2). */
  importance: number
  /** One sentence shown on the event's card. */
  description?: Localized
  /** Where an imported event came from; also how a re-import recognises it. */
  sourceRef?: SourceRef
  /** Changed by hand since it was imported: an update from the source leaves it alone. */
  edited?: true
  /**
   * What the bar or dot stands for, when it is not simply something that happened:
   * a person's lifetime or a work (book, painting, opera). It decides the glyph, and
   * a lifetime is drawn hollow so that 50 years of life never read as 50 years of war.
   */
  subject?: Subject
  /** Optional explicit category; otherwise inferred from the title. */
  category?: Category
}

/** An instantaneous event (a battle, an election). */
export interface PointEvent extends EventBase {
  kind: 'point'
  date: HDate
}

/** A duration (a war, a parliament, a famine). */
export interface SpanEvent extends EventBase {
  kind: 'span'
  start: HDate
  end: HDate
}

export type TimelineEvent = PointEvent | SpanEvent

/** The whole document: lanes + events sharing one time axis. */
export interface Timeline {
  id: string
  title: string
  lanes: Lane[]
  events: TimelineEvent[]
}
