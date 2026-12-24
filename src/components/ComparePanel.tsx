import { useMemo } from 'react'
import { useTimelineStore } from '../store/timelineStore'
import { useUiStore } from '../store/uiStore'
import { revealEvent } from '../store/viewTween'
import { summarizeYear, type Happening } from '../lib/compare'
import { formatHDate, formatYear } from '../lib/time'
import { categoryColor, resolveCategory } from '../categories'
import { localize, t } from '../i18n'
import type { StringKey } from '../i18n/strings'
import type { TimelineEvent } from '../types/timeline'

const HOW: Record<Exclude<Happening, 'point'>, StringKey> = {
  began: 'began',
  ended: 'ended',
  beganAndEnded: 'beganAndEnded',
}

/** "What was going on in this year?", lane by lane, for the canvas year cursor. */
export function ComparePanel() {
  const year = useUiStore((s) => s.compareYear)
  const setYear = useUiStore((s) => s.setCompareYear)
  const doc = useTimelineStore((s) => s.doc)
  const expandedLaneIds = useTimelineStore((s) => s.expandedLaneIds)
  // A selected event shows its card in this spot; dismissing it returns here.
  const hidden = useTimelineStore((s) => s.selectedId !== null)
  const summary = useMemo(
    () => (year === null ? [] : summarizeYear(doc, expandedLaneIds, year)),
    [doc, expandedLaneIds, year],
  )
  if (year === null || hidden) return null

  const quiet = summary.filter((l) => l.happened.length + l.inProgress.length === 0)
  const busy = summary.filter((l) => l.happened.length + l.inProgress.length > 0)
  const nameOf = (l: (typeof summary)[number]) =>
    l.row.own ? `${l.row.lane.title} · ${t('ownEvents')}` : l.row.lane.title

  return (
    <section
      data-testid="compare-panel"
      aria-label={t('compareTitle')}
      className="anim-rise pointer-events-auto mx-auto flex max-h-[42dvh] w-full max-w-2xl flex-col rounded-2xl border border-line2 bg-panel shadow-2xl"
    >
      <header className="flex items-center gap-1 border-b border-line p-1.5">
        <PanelButton label={t('previousYear')} onClick={() => setYear(year - 1)}>
          ‹
        </PanelButton>
        <h2
          data-testid="compare-year"
          aria-live="polite"
          className="min-w-24 text-center text-lg font-semibold tabular-nums text-accent"
        >
          {formatYear(year)}
        </h2>
        <PanelButton label={t('nextYear')} onClick={() => setYear(year + 1)}>
          ›
        </PanelButton>
        <span className="flex-1 truncate px-2 text-xs text-ink-muted">{t('compareHint')}</span>
        <PanelButton label={t('close')} onClick={() => setYear(null)}>
          ✕
        </PanelButton>
      </header>
      <div className="overflow-y-auto overscroll-contain px-3 pb-3">
        {busy.map((l) => (
          <div key={`${l.row.lane.id}${l.row.own ? ':own' : ''}`} data-testid="compare-lane" className="pt-3">
            <h3 className="px-1 text-xs font-semibold uppercase tracking-wide text-ink-muted">{nameOf(l)}</h3>
            <ul>
              {l.happened.map(({ event, how }) => (
                <Entry
                  key={event.id}
                  event={event}
                  note={how === 'point' ? formatHDate((event as { date: Parameters<typeof formatHDate>[0] }).date) : t(HOW[how])}
                />
              ))}
              {l.inProgress.map((event) => (
                <Entry key={event.id} event={event} note={t('inProgress')} faint />
              ))}
            </ul>
          </div>
        ))}
        {quiet.length > 0 && (
          <p data-testid="compare-quiet" className="px-1 pt-3 text-xs leading-relaxed text-ink-muted">
            <span className="font-semibold">{t('nothingRecorded')}</span> {quiet.map(nameOf).join(', ')}
          </p>
        )}
      </div>
    </section>
  )
}

function Entry({ event, note, faint }: { event: TimelineEvent; note: string; faint?: boolean }) {
  const color = categoryColor(resolveCategory(event))
  return (
    <li>
      <button
        type="button"
        onClick={() => revealEvent(event)}
        className="flex min-h-11 w-full items-center gap-2.5 rounded-lg px-1 text-left hover:bg-line/50"
      >
        <span
          aria-hidden
          className="h-2.5 w-2.5 shrink-0 rounded-full border-2"
          // hollow = under way, filled = happened this year
          style={{ borderColor: color, backgroundColor: faint ? 'transparent' : color }}
        />
        <span className="min-w-0 flex-1 text-sm leading-snug">{localize(event.title)}</span>
        <span className="shrink-0 text-xs tabular-nums text-ink-muted">{note}</span>
      </button>
    </li>
  )
}

function PanelButton({ label, onClick, children }: { label: string; onClick: () => void; children: string }) {
  return (
    <button
      type="button"
      aria-label={label}
      onClick={onClick}
      className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-lg text-ink-muted hover:bg-line hover:text-ink"
    >
      {children}
    </button>
  )
}
