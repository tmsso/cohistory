import { create } from 'zustand'

// Transient interface state. Nothing here is persisted or exported.

export interface Toast {
  id: number
  text: string
  tone: 'info' | 'error'
}

export type Sheet = 'menu'

interface UiState {
  toast: Toast | null
  sheet: Sheet | null
  showToast: (text: string, opts?: Partial<Omit<Toast, 'id' | 'text'>>) => void
  dismissToast: (id?: number) => void
  openSheet: (sheet: Sheet) => void
  closeSheet: () => void
}

let nextToastId = 1

export const useUiStore = create<UiState>((set) => ({
  toast: null,
  sheet: null,
  showToast: (text, opts) => set({ toast: { tone: 'info', ...opts, id: nextToastId++, text } }),
  // Passing an id makes a stale timer harmless once a newer toast is showing.
  dismissToast: (id) =>
    set((s) => (s.toast && (id === undefined || s.toast.id === id) ? { toast: null } : s)),
  openSheet: (sheet) => set({ sheet }),
  closeSheet: () => set({ sheet: null }),
}))
