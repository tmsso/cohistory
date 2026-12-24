import { en, hu, type Params, type StringKey } from './strings'
import { getLocale } from './locale'

export { localize, type Locale, type Localized } from './locale'
export type { StringKey } from './strings'

/**
 * Look up a UI string and fill its {placeholders}. Not a hook: App re-renders
 * the whole tree when the language changes, so every call sees the new one.
 */
export function t(key: StringKey, params: Params = {}): string {
  const text = (getLocale() === 'hu' ? hu : en)[key]
  return text.replace(/\{(\w+)\}/g, (_, name: string) => String(params[name] ?? ''))
}
