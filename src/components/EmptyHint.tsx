import { useTimelineStore } from '../store/timelineStore'
import { useUiStore } from '../store/uiStore'
import { t } from '../i18n'

/** What to do with a timeline that has no events yet. */
export function EmptyHint() {
  const empty = useTimelineStore((s) => s.hydrated && s.doc.events.length === 0)
  const comparing = useUiStore((s) => s.compareYear !== null)
  if (!empty || comparing) return null
  const { openNewEvent, openSheet } = useUiStore.getState()
  return (
    <section
      data-testid="empty-hint"
      className="anim-rise pointer-events-auto mx-auto w-full max-w-md rounded-2xl border border-line2 bg-panel p-4 text-center shadow-2xl"
    >
      <h2 className="text-[0.9375rem] font-semibold">{t('emptyTitle')}</h2>
      <p className="mb-3 mt-1 text-[0.8125rem] text-ink-muted">{t('emptyText')}</p>
      <div className="flex flex-col gap-2">
        <button
          type="button"
          onClick={() => openNewEvent()}
          className="min-h-12 rounded-lg bg-accent px-4 text-sm font-semibold text-surface"
        >
          {t('emptyAdd')}
        </button>
        <button
          type="button"
          onClick={() => openSheet('import')}
          className="min-h-12 rounded-lg border border-line2 px-4 text-sm font-semibold hover:bg-line"
        >
          {t('importLane')}
        </button>
      </div>
    </section>
  )
}
