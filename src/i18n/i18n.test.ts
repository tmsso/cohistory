import { afterEach, describe, expect, it } from 'vitest'
import { localize, t } from '.'
import { setLocale } from './locale'
import { en, hu, type StringKey } from './strings'
import { formatHDate, formatYear } from '../lib/time'
import { wikipediaSearchUrl } from '../lib/links'

afterEach(() => setLocale('en'))

describe('strings', () => {
  it('has the same placeholders in both languages', () => {
    const slots = (s: string) => (s.match(/\{\w+\}/g) ?? []).sort()
    for (const key of Object.keys(en) as StringKey[]) expect(slots(hu[key]), key).toEqual(slots(en[key]))
  })
  it('follows the active language', () => {
    setLocale('hu')
    expect(t('removedLane', { title: 'India' })).toBe('„India” eltávolítva')
  })
})

describe('localized content', () => {
  it('falls back instead of going blank', () => {
    setLocale('hu')
    expect(localize({ en: 'War', hu: 'Háború' })).toBe('Háború')
    expect(localize({ en: 'War' })).toBe('War')
    setLocale('en')
    expect(localize({ hu: 'Háború' })).toBe('Háború')
    expect(localize('plain')).toBe('plain')
  })
  it('links to the Wikipedia that matches the title language', () => {
    setLocale('hu')
    expect(wikipediaSearchUrl({ hu: 'Mohácsi csata' })).toContain('//hu.wikipedia')
    expect(wikipediaSearchUrl('Great Famine')).toContain('//en.wikipedia')
  })
})

describe('dates', () => {
  const cases = [
    [{ year: 1848, month: 3, day: 15 }, '15 Mar 1848', '1848. márc. 15.'],
    [{ year: 1848, month: 3 }, 'Mar 1848', '1848. márc.'],
    [{ year: 1848, circa: true }, 'c. 1848', 'kb. 1848'],
    [{ year: -43 }, '44 BCE', 'i. e. 44'],
    [{ year: 1845, precision: 'decade' }, '1840s', '1840-es évek'],
    [{ year: 1830, precision: 'decade' }, '1830s', '1830-as évek'],
    [{ year: 2004, precision: 'decade' }, '2000s', '2000-es évek'],
    [{ year: 1905, precision: 'decade' }, '1900s', '1900-as évek'],
    [{ year: 1801, precision: 'century' }, '19th century', '19. század'],
    [{ year: 1200, precision: 'century' }, '12th century', '12. század'],
  ] as const
  it('formats in both languages', () => {
    for (const [date, english, magyar] of cases) {
      setLocale('en')
      expect(formatHDate(date)).toBe(english)
      setLocale('hu')
      expect(formatHDate(date)).toBe(magyar)
    }
    expect(formatYear(0)).toBe('i. e. 1')
  })
})
