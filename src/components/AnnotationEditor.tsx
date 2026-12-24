import { useState } from 'react'
import { useTimelineStore } from '../store/timelineStore'
import { EMOJI, MAX_NOTE } from '../types/annotations'
import { t } from '../i18n'

/** Personal emoji and note for one event, inside its card. */
export function AnnotationEditor({ eventId }: { eventId: string }) {
  const mark = useTimelineStore((s) => s.annotations[eventId])
  const annotate = useTimelineStore((s) => s.annotate)
  const [open, setOpen] = useState<'emoji' | 'note' | null>(null)
  const toggle = (which: 'emoji' | 'note') => setOpen(open === which ? null : which)

  const chip =
    'flex h-11 min-w-11 items-center justify-center gap-1.5 rounded-lg px-2 text-xs font-medium text-ink-muted hover:bg-line hover:text-ink'

  return (
    <>
      {mark?.note && open !== 'note' && (
        <p data-testid="note" className="mt-2 whitespace-pre-wrap break-words border-l-2 border-accent pl-2.5 text-[0.8125rem] leading-snug">
          {mark.note}
        </p>
      )}
      <div className="-ml-2 mt-1 flex">
        <button
          type="button"
          aria-expanded={open === 'emoji'}
          aria-label={mark?.emoji ? t('changeEmoji', { emoji: mark.emoji }) : t('addEmoji')}
          onClick={() => toggle('emoji')}
          className={chip}
        >
          <span aria-hidden className="text-lg leading-none">
            {mark?.emoji ?? '☺'}
          </span>
          {!mark?.emoji && t('react')}
        </button>
        <button type="button" aria-expanded={open === 'note'} onClick={() => toggle('note')} className={chip}>
          <span aria-hidden className="text-base leading-none">
            ✎
          </span>
          {mark?.note ? t('editNote') : t('addNote')}
        </button>
      </div>
      {open === 'emoji' && (
        <div role="group" aria-label={t('addEmoji')} className="grid grid-cols-7 justify-items-center">
          {EMOJI.map((emoji) => (
            <button
              key={emoji}
              type="button"
              aria-pressed={mark?.emoji === emoji}
              aria-label={emoji}
              onClick={() => {
                // tapping the current one takes it off
                annotate(eventId, { emoji: mark?.emoji === emoji ? undefined : emoji })
                setOpen(null)
              }}
              className="h-11 w-11 rounded-lg text-xl leading-none hover:bg-line aria-pressed:bg-accent/25 aria-pressed:ring-1 aria-pressed:ring-accent"
            >
              {emoji}
            </button>
          ))}
        </div>
      )}
      {open === 'note' && (
        <form
          onSubmit={(e) => {
            e.preventDefault()
            const note = String(new FormData(e.currentTarget).get('note') ?? '').trim()
            annotate(eventId, { note: note || undefined })
            setOpen(null)
          }}
          className="flex items-end gap-2"
        >
          <textarea
            autoFocus
            name="note"
            aria-label={t('noteLabel')}
            rows={2}
            maxLength={MAX_NOTE}
            defaultValue={mark?.note}
            placeholder={t('notePlaceholder')}
            className="min-w-0 flex-1 resize-none rounded-lg border border-line2 bg-surface px-3 py-2 text-base outline-none focus:border-accent"
          />
          <button type="submit" className="h-11 shrink-0 rounded-lg bg-accent px-4 text-sm font-semibold text-surface">
            {t('save')}
          </button>
        </form>
      )}
    </>
  )
}
