// Test-only window hook. main.tsx loads it only in Vite's "e2e" mode, so
// production bundles never contain it.
import { useTimelineStore } from './store/timelineStore'
import { usePlayStore } from './store/playStore'
import { useUiStore } from './store/uiStore'
import { isAnimating } from './store/viewTween'
import { wikidata } from './adapters/wikidata'
import { computeEventBoxes, computeLaneRows } from './render/geometry'

export interface TestHook {
  store: typeof useTimelineStore
  isAnimating: () => boolean
  wikidata: typeof wikidata
  play: typeof usePlayStore
  ui: typeof useUiStore
  setCompareYear: (year: number) => void
  /** Canvas-local boxes for every event currently placed on a row. */
  boxes: () => { id: string; x: number; y: number; w: number; h: number; subRow: number; rowId: string }[]
}

declare global {
  interface Window {
    __cohistory?: TestHook
  }
}

window.__cohistory = {
  store: useTimelineStore,
  isAnimating,
  wikidata,
  play: usePlayStore,
  ui: useUiStore,
  setCompareYear: (year) => useUiStore.getState().setCompareYear(year),
  boxes: () => {
    const s = useTimelineStore.getState()
    const rows = computeLaneRows(s.doc, s.viewportHeight, s.expandedLaneIds)
    return computeEventBoxes(s.doc, rows, s.ppy, s.panX).map((b) => ({
      id: b.event.id, x: b.x, y: b.y, w: b.w, h: b.h, subRow: b.subRow, rowId: b.rowId,
    }))
  },
}
