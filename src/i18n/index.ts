import { en, type Params, type StringKey } from './strings'

/** Look up a UI string and fill its {placeholders}. */
export function t(key: StringKey, params: Params = {}): string {
  return en[key].replace(/\{(\w+)\}/g, (_, name: string) => String(params[name] ?? ''))
}
