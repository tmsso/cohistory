import { create } from 'zustand'
import { setCanvasTextScale } from '../theme'

// Device preferences. Kept apart from the timeline so that importing someone
// else's file never changes how the app looks on this device.

const KEY = 'cohistory:settings'

export const TEXT_SCALES = [1, 1.15, 1.3] as const
export type TextScale = (typeof TEXT_SCALES)[number]

interface Settings {
  textScale: TextScale
}
interface SettingsState extends Settings {
  setTextScale: (textScale: TextScale) => void
}

function load(): Settings {
  let raw: Partial<Settings> | null = null
  try {
    raw = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Partial<Settings> | null
  } catch {
    // blocked or damaged storage: use the defaults
  }
  return { textScale: TEXT_SCALES.find((s) => s === raw?.textScale) ?? 1 }
}

function apply({ textScale }: Settings): void {
  // DOM text is sized in rem, canvas text through theme.font().
  document.documentElement.style.fontSize = `${textScale * 100}%`
  setCanvasTextScale(textScale)
}

const initial = load()
apply(initial)

export const useSettings = create<SettingsState>((set) => ({
  ...initial,
  setTextScale: (textScale) => {
    apply({ textScale })
    set({ textScale })
  },
}))

useSettings.subscribe(({ textScale }) => {
  try {
    localStorage.setItem(KEY, JSON.stringify({ textScale } satisfies Settings))
  } catch {
    // the setting still applies until the tab closes
  }
})
