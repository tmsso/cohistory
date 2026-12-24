import { create } from 'zustand'
import { setCanvasTextScale } from '../theme'
import { LOCALES, setLocale, type Locale } from '../i18n/locale'

// Device preferences. Kept apart from the timeline so that importing someone
// else's file never changes how the app looks on this device.

const KEY = 'cohistory:settings'

export const TEXT_SCALES = [1, 1.15, 1.3] as const
export type TextScale = (typeof TEXT_SCALES)[number]

interface Settings {
  textScale: TextScale
  locale: Locale
}
interface SettingsState extends Settings {
  setTextScale: (textScale: TextScale) => void
  setLocale: (locale: Locale) => void
}

function load(): Settings {
  let raw: Partial<Settings> | null = null
  try {
    raw = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Partial<Settings> | null
  } catch {
    // blocked or damaged storage: use the defaults
  }
  return {
    textScale: TEXT_SCALES.find((s) => s === raw?.textScale) ?? 1,
    locale:
      LOCALES.find((l) => l === raw?.locale) ?? (navigator.language.startsWith('hu') ? 'hu' : 'en'),
  }
}

function apply({ textScale, locale }: Settings): void {
  // DOM text is sized in rem, canvas text through theme.font().
  document.documentElement.style.fontSize = `${textScale * 100}%`
  setCanvasTextScale(textScale)
  setLocale(locale)
  document.documentElement.lang = locale
}

const initial = load()
apply(initial)

export const useSettings = create<SettingsState>((set, get) => {
  // Applied before the store notifies, so the re-render already sees the change.
  const change = (part: Partial<Settings>) => {
    apply({ ...get(), ...part })
    set(part)
  }
  return {
    ...initial,
    setTextScale: (textScale) => change({ textScale }),
    setLocale: (locale) => change({ locale }),
  }
})

useSettings.subscribe(({ textScale, locale }) => {
  try {
    localStorage.setItem(KEY, JSON.stringify({ textScale, locale } satisfies Settings))
  } catch {
    // the setting still applies until the tab closes
  }
})
