import type { TimelineEvent } from '../types/timeline'
import { getLocale, localize, type Localized } from '../i18n/locale'

/** Wikipedia's search box URL: an exact title match goes straight to the article. */
export function wikipediaSearchUrl(title: Localized): string {
  // Ask the Hungarian Wikipedia only for a title that really is Hungarian.
  const host = typeof title !== 'string' && title[getLocale()] ? getLocale() : 'en'
  return `https://${host}.wikipedia.org/w/index.php?${new URLSearchParams({ search: localize(title) })}`
}

export function webSearchUrl(e: TimelineEvent, title: string): string {
  const year = (e.kind === 'point' ? e.date : e.start).year
  // The year separates common titles ("March Revolution") from their namesakes.
  return `https://www.google.com/search?${new URLSearchParams({ q: year > 0 ? `${title} ${year}` : title })}`
}
