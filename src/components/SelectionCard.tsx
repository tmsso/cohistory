import { useTimelineStore } from '../store/timelineStore'
import { useUiStore } from '../store/uiStore'
import { formatHDate } from '../lib/time'
import { AnnotationEditor } from './AnnotationEditor'
import { usePresence } from '../lib/usePresence'
import { sourceUrl, webSearchUrl, wikipediaSearchUrl } from '../lib/links'
import { localize, t } from '../i18n'
import { categoryLabel, categoryColor, resolveCategory } from '../categories'

/** DOM overlay card for the currently-selected event (DESIGN.md §5). */
const SUBJECT = { person: 'subjectPerson', work: 'subjectWork' } as const

export function SelectionCard() {
  const doc = useTimelineStore((s) => s.doc)
  const selectedId = useTimelineStore((s) => s.selectedId)
  const select = useTimelineStore((s) => s.select)

  const { shown: ev, leaving } = usePresence(
    doc.events.find((e) => e.id === selectedId) ?? null,
    140,
  )
  if (!ev) return null
  const link = 'inline-flex h-11 items-center gap-1 rounded-lg px-2 font-medium text-event-link hover:bg-line'

  const lane = doc.lanes.find((l) => l.id === ev.laneId)
  const category = resolveCategory(ev)
  const title = localize(ev.title)
  const when =
    ev.kind === 'point'
      ? formatHDate(ev.date)
      : `${formatHDate(ev.start)} – ${formatHDate(ev.end)}`

  return (
    <div
      data-testid="selection-card"
      className={`${leaving ? 'anim-sink' : 'anim-rise pointer-events-auto'} mx-auto w-full max-w-2xl rounded-2xl border border-line2 bg-panel/95 p-4 shadow-2xl backdrop-blur`}>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2 text-[0.6875rem] font-medium uppercase tracking-wide text-ink-muted">
            <span className="truncate">{lane?.title}</span>
            <span className="text-ink-faint">·</span>
            <span className="tabular-nums text-ink-faint normal-case">{when}</span>
          </div>
          <h2 className="mt-1 text-[0.9375rem] font-semibold leading-tight text-ink">{title}</h2>
          <div className="mt-2 flex items-center gap-2 text-[0.6875rem] text-ink-faint">
            <span className="inline-flex items-center gap-1.5 rounded-md bg-line px-1.5 py-0.5 font-medium text-ink-muted">
              <span
                className="h-2 w-2 rounded-full"
                style={{ backgroundColor: categoryColor(category) }}
              />
              {categoryLabel(category)}
            </span>
            <span className="rounded-md bg-line px-1.5 py-0.5 font-medium text-ink-muted">
              {t(ev.subject ? SUBJECT[ev.subject] : ev.kind === 'point' ? 'kindPoint' : 'kindSpan')}
            </span>
            <span className="tabular-nums">{t('importance', { n: ev.importance })}</span>
          </div>
          {ev.description && (
            <p data-testid="description" className="mt-1 text-[0.8125rem] leading-snug text-ink-muted">
              {localize(ev.description)}
            </p>
          )}
          <AnnotationEditor key={ev.id} eventId={ev.id} />
          <div className="-mb-2 -ml-2 flex flex-wrap text-xs">
            <button type="button" onClick={() => useUiStore.getState().openEventSheet(ev.id)} className={`${link} min-w-11 justify-center`}>
              {t('edit')}
            </button>
            <a className={link} href={ev.sourceRef ? sourceUrl(ev.sourceRef) : wikipediaSearchUrl(ev.title)} target="_blank" rel="noreferrer">
              {ev.sourceRef && !ev.sourceRef.article ? 'Wikidata' : t('learnMore')} <span aria-hidden>↗</span>
            </a>
            <a className={link} href={webSearchUrl(ev, title)} target="_blank" rel="noreferrer">
              {t('webSearch')} <span aria-hidden>↗</span>
            </a>
          </div>
        </div>
        <button
          type="button"
          onClick={() => select(null)}
          aria-label={t('dismiss')}
          className="-mr-2 -mt-2 flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-ink-muted transition-colors hover:bg-line hover:text-ink"
        >
          ✕
        </button>
      </div>
    </div>
  )
}
