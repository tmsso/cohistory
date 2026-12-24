import { useState } from 'react'
import type { FormEvent } from 'react'
import { Sheet } from './Sheet'
import { useUiStore } from '../store/uiStore'
import { useTimelineStore } from '../store/timelineStore'
import { jumpToYear } from '../store/viewTween'
import { toAstronomical } from '../lib/time'
import { xToYear } from '../lib/scale'
import { t } from '../i18n'

const MAX_YEAR = 9999

export function JumpSheet() {
  const close = useUiStore((s) => s.closeSheet)
  const [center] = useState(() => {
    const s = useTimelineStore.getState()
    return Math.floor(xToYear(s.viewportWidth / 2, s.ppy, s.panX))
  })
  const [text, setText] = useState(String(center > 0 ? center : 1 - center))
  // Phone number pads have no minus key, so the era is a separate control.
  const [bce, setBce] = useState(center <= 0)

  const n = Number(text.trim())
  const valid = /^-?\d+$/.test(text.trim()) && n !== 0 && Math.abs(n) <= MAX_YEAR

  const submit = (e: FormEvent) => {
    e.preventDefault()
    if (!valid) return
    jumpToYear(toAstronomical(Math.abs(n), bce || n < 0))
    close()
  }

  const era = (value: boolean, label: string) => (
    <button
      type="button"
      aria-pressed={bce === value}
      onClick={() => setBce(value)}
      className={`h-12 min-w-14 px-3 text-sm font-semibold ${
        bce === value ? 'bg-accent text-surface' : 'bg-surface text-ink-muted'
      }`}
    >
      {label}
    </button>
  )

  return (
    <Sheet title={t('jumpTitle')} onClose={close}>
      <form onSubmit={submit} className="flex flex-wrap items-center gap-3 pt-1">
        <input
          autoFocus
          aria-label={t('year')}
          inputMode="numeric"
          autoComplete="off"
          value={text}
          onFocus={(e) => e.target.select()}
          onChange={(e) => setText(e.target.value)}
          className="h-12 w-28 rounded-lg border border-line2 bg-surface px-3 text-lg tabular-nums outline-none focus:border-accent"
        />
        <div className="flex overflow-hidden rounded-lg border border-line2">
          {era(false, t('ce'))}
          {era(true, t('bce'))}
        </div>
        <button
          type="submit"
          disabled={!valid}
          className="h-12 flex-1 rounded-lg bg-accent px-5 text-sm font-semibold text-surface disabled:opacity-40"
        >
          {t('go')}
        </button>
      </form>
    </Sheet>
  )
}
