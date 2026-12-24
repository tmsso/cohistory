// Autosave to IndexedDB plus JSON file export/import.
// idb-keyval is a ~600-byte promise wrapper around IndexedDB; localStorage would
// block the main thread on every save and caps out at about 5 MB.

import { get, set } from 'idb-keyval'
import { parseEnvelope, SCHEMA_VERSION, type Envelope } from './schema'
import { useTimelineStore } from '../store/timelineStore'
import { usePlayStore } from '../store/playStore'
import { useUiStore } from '../store/uiStore'
import { withUndo } from '../store/undo'
import { t } from '../i18n'

const DOC_KEY = 'cohistory:doc'
/** Unreadable saves are parked here instead of being overwritten by the demo. */
const REJECTED_KEY = 'cohistory:doc:rejected'
/**
 * Synchronous last-moment copy. Browsers abort IndexedDB writes that start while
 * a page unloads, so an edit made just before a reload would otherwise be lost.
 */
const PENDING_KEY = 'cohistory:pending'
const SAVE_DELAY_MS = 500

export function snapshot(): Envelope {
  // While a game runs, the view to keep is the one from before it.
  const s = { ...useTimelineStore.getState(), ...usePlayStore.getState().before }
  return {
    schemaVersion: SCHEMA_VERSION,
    doc: s.doc,
    view: {
      ppy: s.ppy,
      panX: s.panX,
      expandedLaneIds: s.expandedLaneIds,
      userTouched: s.userTouched,
    },
    annotations: s.doc.events.flatMap((e) => s.annotations[e.id] ?? []),
  }
}

let timer: number | undefined
let saveWarned = false

async function save(): Promise<void> {
  clearTimeout(timer)
  timer = undefined
  try {
    await set(DOC_KEY, snapshot())
    localStorage.removeItem(PENDING_KEY)
  } catch {
    if (!saveWarned) useUiStore.getState().showToast(t('saveFailed'), { tone: 'error' })
    saveWarned = true
  }
}

function startAutosave(): void {
  useTimelineStore.subscribe((s, prev) => {
    if (
      s.doc === prev.doc &&
      s.annotations === prev.annotations &&
      s.ppy === prev.ppy &&
      s.panX === prev.panX &&
      s.expandedLaneIds === prev.expandedLaneIds &&
      s.userTouched === prev.userTouched
    ) {
      return
    }
    clearTimeout(timer)
    timer = window.setTimeout(save, SAVE_DELAY_MS)
  })
  // Phones kill background tabs without warning: write pending edits on hide.
  const flush = () => {
    if (timer === undefined) return
    try {
      localStorage.setItem(PENDING_KEY, JSON.stringify(snapshot()))
    } catch {
      // Too large or blocked: the IndexedDB write below still usually lands.
    }
    void save()
  }
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') flush()
  })
  window.addEventListener('pagehide', flush)
}

/** The pending copy exists only if the final write never completed, so it is newer. */
function readPending(): unknown {
  try {
    const raw: unknown = JSON.parse(localStorage.getItem(PENDING_KEY) ?? 'null')
    return parseEnvelope(raw).ok ? raw : undefined
  } catch {
    return undefined
  }
}

let booted = false

/**
 * Load the saved timeline, then start autosaving. Order matters: saving before
 * the load finishes would overwrite the user's timeline with the demo.
 */
export async function boot(): Promise<void> {
  if (booted) return // StrictMode runs effects twice in development
  booted = true
  try {
    const raw = readPending() ?? (await get<unknown>(DOC_KEY))
    if (raw !== undefined) {
      const parsed = parseEnvelope(raw)
      if (parsed.ok) {
        useTimelineStore.getState().hydrate(parsed.value)
      } else {
        await set(REJECTED_KEY, raw)
        useUiStore.getState().showToast(t('storedInvalid'), { tone: 'error' })
      }
    }
  } catch {
    // IndexedDB unavailable: run from the demo; the first save attempt warns.
  }
  useTimelineStore.setState({ hydrated: true })
  startAutosave()
}

export function exportFile(): void {
  const blob = new Blob([JSON.stringify(snapshot(), null, 2)], { type: 'application/json' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = `cohistory-${new Date().toISOString().slice(0, 10)}.json`
  a.click()
  // Safari needs the URL to outlive the click handler.
  setTimeout(() => URL.revokeObjectURL(url), 10_000)
}

/** Replace the timeline from a file. On any failure the current one is untouched. */
export async function importFile(file: File): Promise<void> {
  const ui = useUiStore.getState()
  let raw: unknown
  try {
    raw = JSON.parse(await file.text())
  } catch {
    ui.showToast(t('importNotJson'), { tone: 'error' })
    return
  }
  const parsed = parseEnvelope(raw)
  if (!parsed.ok) {
    ui.showToast(
      parsed.reason === 'newer' ? t('importNewer') : t('importInvalid', { detail: parsed.detail }),
      { tone: 'error' },
    )
    return
  }
  withUndo(t('imported', { title: parsed.value.doc.title }), () =>
    useTimelineStore.getState().hydrate(parsed.value),
    { movesView: true },
  )
}
