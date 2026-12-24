import { useState } from 'react'
import type { FormEvent } from 'react'
import { Sheet } from './Sheet'
import { YearField } from './YearField'
import { readYear, yearInput } from '../lib/yearInput'
import { useUiStore } from '../store/uiStore'
import { useTimelineStore } from '../store/timelineStore'
import { jumpToYear } from '../store/viewTween'
import { xToYear } from '../lib/scale'
import { t } from '../i18n'

export function JumpSheet() {
  const close = useUiStore((s) => s.closeSheet)
  const [center] = useState(() => {
    const s = useTimelineStore.getState()
    return Math.floor(xToYear(s.viewportWidth / 2, s.ppy, s.panX))
  })
  const [input, setInput] = useState(() => yearInput(center))
  const year = readYear(input)

  const submit = (e: FormEvent) => {
    e.preventDefault()
    if (year === null) return
    jumpToYear(year)
    close()
  }

  return (
    <Sheet title={t('jumpTitle')} onClose={close}>
      <form onSubmit={submit} className="flex flex-wrap items-center gap-3 pt-1">
        <YearField autoFocus label={t('year')} value={input} onChange={setInput} />
        <button
          type="submit"
          disabled={year === null}
          className="h-12 flex-1 rounded-lg bg-accent px-5 text-sm font-semibold text-surface disabled:opacity-40"
        >
          {t('go')}
        </button>
      </form>
    </Sheet>
  )
}
