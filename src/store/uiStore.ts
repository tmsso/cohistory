import { create } from 'zustand'

// Transient interface state. Nothing here is persisted or exported.

export interface Toast {
  id: number
  text: string
  tone: 'info' | 'error'
  /** stays until acted on or dismissed */
  sticky?: boolean
  action?: { label: string; run: () => void }
}

export type Sheet = 'menu' | 'jump' | 'lane' | 'import' | 'event' | 'search'

interface UiState {
  toast: Toast | null
  sheet: Sheet | null
  /** the lane the 'lane' sheet is about */
  sheetLaneId: string | null
  /** the event the 'event' sheet is about; null for a new one */
  sheetEventId: string | null
  /** lane a new event starts on, if one was chosen */
  newEventLaneId: string | null
  /** lane whose title is being typed in place, right after it was added */
  editingLaneId: string | null
  /** the year being compared across lanes, or null when that mode is off */
  compareYear: number | null
  /** lane that was just filled and should be scrolled into view */
  revealLaneId: string | null
  /** height of the cards floating over the timeline */
  coveredHeight: number
  /** opens the browser's install prompt; null when it is not on offer */
  install: (() => void) | null
  /** a newer tab has taken over the timeline */
  otherTab: boolean
  /** bumped to show the first-run tips again */
  tipsReplay: number
  showToast: (text: string, opts?: Partial<Omit<Toast, 'id' | 'text'>>) => void
  dismissToast: (id?: number) => void
  openSheet: (sheet: Sheet) => void
  openLaneSheet: (laneId: string) => void
  openEventSheet: (eventId: string) => void
  openNewEvent: (laneId?: string) => void
  editLaneTitle: (laneId: string | null) => void
  setCompareYear: (year: number | null) => void
  setCoveredHeight: (px: number) => void
  revealLane: (laneId: string | null) => void
  closeSheet: () => void
  replayTips: () => void
}

let nextToastId = 1

export const useUiStore = create<UiState>((set) => ({
  toast: null,
  sheet: null,
  sheetLaneId: null,
  sheetEventId: null,
  newEventLaneId: null,
  editingLaneId: null,
  compareYear: null,
  revealLaneId: null,
  coveredHeight: 0,
  install: null,
  otherTab: false,
  tipsReplay: 0,
  showToast: (text, opts) => set({ toast: { tone: 'info', ...opts, id: nextToastId++, text } }),
  // Passing an id makes a stale timer harmless once a newer toast is showing.
  dismissToast: (id) =>
    set((s) => (s.toast && (id === undefined || s.toast.id === id) ? { toast: null } : s)),
  openSheet: (sheet) => set({ sheet }),
  openLaneSheet: (sheetLaneId) => set({ sheet: 'lane', sheetLaneId }),
  openEventSheet: (sheetEventId) => set({ sheet: 'event', sheetEventId }),
  openNewEvent: (laneId) => set({ sheet: 'event', sheetEventId: null, newEventLaneId: laneId ?? null }),
  editLaneTitle: (editingLaneId) => set({ editingLaneId }),
  setCompareYear: (compareYear) => set({ compareYear }),
  setCoveredHeight: (coveredHeight) => set({ coveredHeight }),
  revealLane: (revealLaneId) => set({ revealLaneId }),
  closeSheet: () => set({ sheet: null }),
  replayTips: () => set((s) => ({ tipsReplay: s.tipsReplay + 1 })),
}))
