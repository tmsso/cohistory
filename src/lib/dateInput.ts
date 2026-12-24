// A historical date while it is being typed, and back again.

import type { HDate } from '../types/timeline'
import { readYear, yearInput, type YearInput } from './yearInput'

export interface DateInput {
  year: YearInput
  month: number | null
  day: number | null
  circa: boolean
  /** the date being edited */
  base?: HDate
}

export const dateInput = (d: HDate): DateInput => ({
  year: yearInput(d.year),
  month: d.month ?? null,
  day: d.month ? (d.day ?? null) : null,
  circa: d.circa ?? false,
  base: d,
})

/** 29 February in every fourth year: that holds for the Julian calendar too. */
export function daysInMonth(month: number, year: number | null): number {
  if (month === 2) return year === null || year % 4 === 0 ? 29 : 28
  return [4, 6, 9, 11].includes(month) ? 30 : 31
}

/** The date, or null while the year is not a year. */
export function readDate({ year: typed, month, day, circa, base }: DateInput): HDate | null {
  const old = base && yearInput(base.year)
  const sameYear = old?.text === typed.text && old.bce === typed.bce
  const year = sameYear ? base!.year : readYear(typed)
  if (year === null) return null
  const date: HDate = { year }
  if (month) date.month = month
  if (month && day) date.day = Math.min(day, daysInMonth(month, year))
  if (circa) date.circa = true
  // "19th century" stays that vague until someone enters something else.
  const untouched = sameYear && month === (base!.month ?? null) && day === (base!.day ?? null)
  if (untouched && base!.precision) date.precision = base!.precision
  return date
}
