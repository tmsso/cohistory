import { useState } from 'react'
import { Sheet } from './Sheet'
import { inputClass } from './fields'
import { useTimelineStore } from '../store/timelineStore'
import { useUiStore } from '../store/uiStore'
import { showEvent } from '../store/showEvent'
import { categoryColor, resolveCategory } from '../categories'
import { searchEvents } from '../lib/search'
import { formatHDate } from '../lib/time'
import { localize, t } from '../i18n'

/** Find an event on the timeline by its name. */
export function SearchSheet() {
  const doc = useTimelineStore((s) => s.doc)
  const close = useUiStore((s) => s.closeSheet)
  const [text, setText] = useState('')
  const found = searchEvents(doc, text)
  const pick = (e: (typeof found)[number]) => {
    close()
    showEvent(e)
  }

  return (
    <Sheet title={t('searchEvents')} onClose={close}>
      <form
        onSubmit={(e) => {
          e.preventDefault()
          if (found[0]) pick(found[0])
        }}
      >
        <input
          autoFocus
          type="search"
          aria-label={t('searchLabel')}
          placeholder={t('searchLabel')}
          value={text}
          maxLength={100}
          autoComplete="off"
          onChange={(e) => setText(e.target.value)}
          className={inputClass}
        />
      </form>
      <div role="status" className="min-h-6 px-2 pt-2 text-sm text-ink-muted">
        {text.trim() && found.length === 0 && t('searchNothing')}
      </div>
      {/* A fixed height, so the field does not move under the finger while typing. */}
      <ul className="h-[45dvh] overflow-y-auto">
        {found.map((e) => (
          <li key={e.id}>
            <button
              type="button"
              data-testid="found"
              onClick={() => pick(e)}
              className="flex min-h-12 w-full items-center gap-3 rounded-lg px-2 py-1.5 text-left hover:bg-line/50"
            >
              <span
                aria-hidden
                className="h-2 w-2 shrink-0 rounded-full"
                style={{ backgroundColor: categoryColor(resolveCategory(e)) }}
              />
              <span className="min-w-0 flex-1">
                <span className="block text-[0.9375rem] font-medium">{localize(e.title)}</span>
                <span className="block text-xs text-ink-muted">{doc.lanes.find((l) => l.id === e.laneId)?.title}</span>
              </span>
              <span className="shrink-0 text-xs tabular-nums text-ink-muted">
                {formatHDate(e.kind === 'point' ? e.date : e.start)}
              </span>
            </button>
          </li>
        ))}
      </ul>
    </Sheet>
  )
}
