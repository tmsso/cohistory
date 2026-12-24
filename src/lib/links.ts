import type { TimelineEvent } from '../types/timeline'

/** Wikipedia's search box URL: an exact title match goes straight to the article. */
export function wikipediaSearchUrl(title: string): string {
  return `https://en.wikipedia.org/w/index.php?${new URLSearchParams({ search: title })}`
}

export function webSearchUrl(e: TimelineEvent, title: string): string {
  const year = (e.kind === 'point' ? e.date : e.start).year
  // The year separates common titles ("March Revolution") from their namesakes.
  return `https://www.google.com/search?${new URLSearchParams({ q: year > 0 ? `${title} ${year}` : title })}`
}
