import { t } from '../i18n'
import type { YearInput } from '../lib/yearInput'

export function YearField({
  label,
  value,
  onChange,
  autoFocus,
}: {
  label: string
  value: YearInput
  onChange: (v: YearInput) => void
  autoFocus?: boolean
}) {
  const era = (bce: boolean, text: string) => (
    <button
      type="button"
      aria-pressed={value.bce === bce}
      aria-label={`${label}: ${text}`}
      onClick={() => onChange({ ...value, bce })}
      className={`h-12 min-w-14 px-3 text-sm font-semibold ${
        value.bce === bce ? 'bg-accent text-surface' : 'bg-surface text-ink-muted'
      }`}
    >
      {text}
    </button>
  )
  return (
    <div className="flex items-center gap-3">
      <input
        autoFocus={autoFocus}
        aria-label={label}
        inputMode="numeric"
        autoComplete="off"
        value={value.text}
        onFocus={(e) => e.target.select()}
        onChange={(e) => onChange({ ...value, text: e.target.value })}
        className="h-12 w-28 rounded-lg border border-line2 bg-surface px-3 text-lg tabular-nums outline-none focus:border-accent"
      />
      <div className="flex overflow-hidden rounded-lg border border-line2">
        {era(false, t('ce'))}
        {era(true, t('bce'))}
      </div>
    </div>
  )
}
