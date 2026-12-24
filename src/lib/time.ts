import type { HDate, TimelineEvent } from '../types/timeline'
import { getLocale, type Locale } from '../i18n/locale'

const DAYS_IN_YEAR = 365.25
const AVG_DAYS_IN_MONTH = 30.4375
const MONTHS: Record<Locale, string[]> = {
  en: ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'],
  hu: ['jan.', 'febr.', 'márc.', 'ápr.', 'máj.', 'jún.', 'júl.', 'aug.', 'szept.', 'okt.', 'nov.', 'dec.'],
}

/**
 * Normalize a date to a single fractional-year value so all zoom/scale math
 * runs on one numeric axis (DESIGN.md §3). Approximation is fine — it only
 * needs to be monotonic and visually correct, not calendar-exact.
 */
export function toFractionalYear(d: HDate): number {
  const month = d.month ?? 1
  const day = d.day ?? 1
  const dayOfYear = (month - 1) * AVG_DAYS_IN_MONTH + (day - 1)
  return d.year + dayOfYear / DAYS_IN_YEAR
}

export function eventStartYear(e: TimelineEvent): number {
  return toFractionalYear(e.kind === 'point' ? e.date : e.start)
}

export function eventEndYear(e: TimelineEvent): number {
  return toFractionalYear(e.kind === 'point' ? e.date : e.end)
}

/** Astronomical year for a calendar year and era (there is no year 0: 1 BCE → 0). */
export function toAstronomical(year: number, bce: boolean): number {
  return bce ? 1 - year : year
}

/** Format an integer year, e.g. for axis labels ("44 BCE", "i. e. 44"). */
export function formatYear(year: number): string {
  const y = Math.round(year)
  if (y > 0) return String(y)
  return getLocale() === 'hu' ? `i. e. ${1 - y}` : `${1 - y} BCE`
}

/** Hungarian decades take a vowel-harmony suffix: 1840-es, 2000-es, but 1830-as, 1900-as. */
function formatDecade(decade: number): string {
  if (getLocale() === 'en') return `${decade}s`
  const front = [10, 40, 50, 70, 90].includes(decade % 100) || decade % 1000 === 0
  return `${decade}-${front ? 'es' : 'as'} évek`
}

function formatCentury(century: number): string {
  if (getLocale() === 'hu') return `${century}. század`
  const teen = century % 100 >= 11 && century % 100 <= 13
  return `${century}${teen ? 'th' : (['th', 'st', 'nd', 'rd'][century % 10] ?? 'th')} century`
}

/** Human-readable date, respecting language, precision and circa. */
export function formatHDate(d: HDate): string {
  const hu = getLocale() === 'hu'
  let s = formatYear(d.year)
  if (d.precision === 'century' && d.year > 0) s = formatCentury(Math.ceil(d.year / 100))
  else if (d.precision === 'decade' && d.year > 0) s = formatDecade(Math.floor(d.year / 10) * 10)
  else if (d.month) {
    const month = MONTHS[getLocale()][d.month - 1]
    if (hu) s = `${s}. ${month}${d.day ? ` ${d.day}.` : ''}`
    else s = d.day ? `${d.day} ${month} ${s}` : `${month} ${s}`
  }
  if (!d.circa) return s
  return hu ? `kb. ${s}` : `c. ${s}`
}
