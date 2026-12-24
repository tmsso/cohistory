// Fetching events and putting them on the timeline, shared by the import sheet
// and the lane sheet.

import { wikidata } from '../adapters/wikidata'
import { laneKindOf, type Entity } from '../adapters/wikidataSearch'
import { SourceError, type SourceFailure } from '../adapters/types'
import { addImportedLane, updateImportedLane } from '../lib/importLane'
import { newId } from '../lib/laneOps'
import { t, type StringKey } from '../i18n'
import type { LaneSource, TimelineEvent } from '../types/timeline'
import { useTimelineStore } from './timelineStore'
import { useUiStore } from './uiStore'
import { withUndo } from './undo'
import { animateFit } from './viewTween'

const FAILURE: Record<SourceFailure, StringKey> = {
  offline: 'importOffline',
  timeout: 'importTimeout',
  busy: 'importBusy',
  failed: 'importFailed',
}
export const sourceErrorText = (e: unknown) => t(FAILURE[e instanceof SourceError ? e.reason : 'failed'])

/** The document as it is now: it may have changed while a slow request ran. */
const current = () => useTimelineStore.getState()

function update(laneId: string, source: LaneSource, events: TimelineEvent[], movesView: boolean): void {
  const lane = current().doc.lanes.find((l) => l.id === laneId)
  if (!lane) return // removed in the meantime
  const result = updateImportedLane(current().doc, laneId, source, events)
  withUndo(
    t(result.added > 0 ? 'importUpdated' : 'importUpToDate', { n: result.added, title: lane.title }),
    () => current().setDoc(result.doc),
    { movesView },
  )
}

/**
 * Fetch a range and add it as a new lane, or into `targetId`. Resolves to the
 * number of events found; with none, the timeline is left alone.
 */
export async function importLane(
  entity: Entity,
  range: { from: number; to: number },
  targetId: string | null,
  signal: AbortSignal,
): Promise<number> {
  const laneId = targetId ?? newId('lane')
  const [{ events, hasMore }, kind] = await Promise.all([
    // Updating means asking again; a new lane may use a remembered answer.
    wikidata.fetchEvents({ entityId: entity.id, laneId, ...range, page: 0 }, { signal, refresh: targetId !== null }),
    // Only decides a label, so its failure should not cost the import.
    targetId ? ('region' as const) : laneKindOf(entity.id, signal).catch(() => 'region' as const),
  ])
  if (signal.aborted || events.length === 0) return events.length

  const source: LaneSource = { source: 'wikidata', id: entity.id, ...range, pages: 1, more: hasMore }
  if (targetId) {
    update(targetId, source, events, true)
  } else {
    withUndo(t('importDone', { n: events.length, title: entity.label }), () =>
      current().setDoc(addImportedLane(current().doc, { id: laneId, title: entity.label.slice(0, 80), kind, source }, events)),
      { movesView: true },
    )
  }
  animateFit()
  useUiStore.getState().revealLane(laneId)
  return events.length
}

/** Fetch the next, less known, page for a lane. Reports the outcome in a toast. */
export async function loadMore(laneId: string): Promise<void> {
  const source = current().doc.lanes.find((l) => l.id === laneId)?.source
  if (!source) return
  const { showToast } = useUiStore.getState()
  showToast(t('importWorking'), { sticky: true })
  try {
    const { id: entityId, from, to, pages } = source
    const { events, hasMore } = await wikidata.fetchEvents({ entityId, laneId, from, to, page: pages })
    update(laneId, { ...source, pages: pages + 1, more: hasMore }, events, false)
  } catch (e) {
    showToast(sourceErrorText(e), { tone: 'error' })
  }
}
