// Which language is active, kept dependency-free so that pure formatting code
// (dates, canvas labels) can read it without importing a store.

export const LOCALES = ['en', 'hu'] as const
export type Locale = (typeof LOCALES)[number]

/** Text that may exist in several languages. A plain string is language-neutral. */
export type Localized = string | Partial<Record<Locale, string>>

let active: Locale = 'en'
export const getLocale = () => active
export const setLocale = (locale: Locale) => {
  active = locale
}

/** The active language, else English, else whatever exists. Never blank by accident. */
export function localize(text: Localized): string {
  if (typeof text === 'string') return text
  return text[active] ?? text.en ?? Object.values(text)[0] ?? ''
}
