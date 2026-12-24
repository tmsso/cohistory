import { create } from 'zustand'

// Transient interface state. Nothing here is persisted or exported.

export interface Toast {
  id: number
  text: string
  tone: 'info' | 'error'
  action?: { label: string; run: () => void }
}

export type Sheet = 'menu' | 'jump'

interface UiState {
  toast: Toast | null
  sheet: Sheet | null
  /** bumped to show the first-run tips again */
  tipsReplay: number
  showToast: (text: string, opts?: Partial<Omit<Toast, 'id' | 'text'>>) => void
  dismissToast: (id?: number) => void
  openSheet: (sheet: Sheet) => void
  closeSheet: () => void
  replayTips: () => void
}

let nextToastId = 1

export const useUiStore = create<UiState>((set) => ({
  toast: null,
  sheet: null,
  tipsReplay: 0,
  showToast: (text, opts) => set({ toast: { tone: 'info', ...opts, id: nextToastId++, text } }),
  // Passing an id makes a stale timer harmless once a newer toast is showing.
  dismissToast: (id) =>
    set((s) => (s.toast && (id === undefined || s.toast.id === id) ? { toast: null } : s)),
  openSheet: (sheet) => set({ sheet }),
  closeSheet: () => set({ sheet: null }),
  replayTips: () => set((s) => ({ tipsReplay: s.tipsReplay + 1 })),
}))
