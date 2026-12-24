import { t } from '../i18n'
import { getLocale } from '../i18n/locale'
import { daysInMonth, type DateInput } from '../lib/dateInput'
import { readYear } from '../lib/yearInput'
import { YearField } from './YearField'
import { selectClass } from './fields'

const range = (n: number) => Array.from({ length: n }, (_, i) => i + 1)

/** A year with an optional month and day. Offers only days that exist. */
export function DateField({ label, value, onChange }: { label: string; value: DateInput; onChange: (v: DateInput) => void }) {
  const month = new Intl.DateTimeFormat(getLocale(), { month: 'long', timeZone: 'UTC' })
  const days = value.month ? daysInMonth(value.month, readYear(value.year)) : 0
  const setMonth = (m: number | null) =>
    onChange({ ...value, month: m, day: m && value.day && value.day <= daysInMonth(m, readYear(value.year)) ? value.day : null })

  return (
    <fieldset className="mb-3">
      <legend className="mb-1 text-xs text-ink-muted">{label}</legend>
      <YearField label={label} value={value.year} onChange={(year) => onChange({ ...value, year })} />
      <div className="mt-2 flex flex-wrap items-center gap-2">
        <select
          aria-label={`${label}: ${t('month')}`}
          value={value.month ?? ''}
          onChange={(e) => setMonth(Number(e.target.value) || null)}
          className={`${selectClass} min-w-32 flex-1`}
        >
          <option value="">{t('month')}</option>
          {range(12).map((m) => (
            <option key={m} value={m}>
              {month.format(Date.UTC(2000, m - 1, 1))}
            </option>
          ))}
        </select>
        <select
          aria-label={`${label}: ${t('day')}`}
          value={value.day ?? ''}
          disabled={!value.month}
          onChange={(e) => onChange({ ...value, day: Number(e.target.value) || null })}
          className={`${selectClass} w-20 disabled:opacity-40`}
        >
          <option value="">{t('day')}</option>
          {range(days).map((d) => (
            <option key={d}>{d}</option>
          ))}
        </select>
        <label className="flex h-12 shrink-0 cursor-pointer items-center gap-2 px-1 text-sm">
          <input
            type="checkbox"
            checked={value.circa}
            onChange={(e) => onChange({ ...value, circa: e.target.checked })}
            className="h-5 w-5 accent-accent"
          />
          {t('circa')}
        </label>
      </div>
    </fieldset>
  )
}
