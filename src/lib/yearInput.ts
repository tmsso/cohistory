// Years as people type them, turned into astronomical numbering.

import { toAstronomical } from './time'

const MAX_YEAR = 9999

/** What has been typed: a positive number plus an era, as phone keypads have no minus. */
export interface YearInput {
  text: string
  bce: boolean
}

export const yearInput = (year: number): YearInput =>
  year > 0 ? { text: String(year), bce: false } : { text: String(1 - year), bce: true }

/** The year in astronomical numbering, or null while the input is not a year. */
export function readYear({ text, bce }: YearInput): number | null {
  const s = text.trim()
  const n = Number(s)
  if (!/^-?\d+$/.test(s) || n === 0 || Math.abs(n) > MAX_YEAR) return null
  return toAstronomical(Math.abs(n), bce || n < 0)
}
