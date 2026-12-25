import { useEffect } from 'react'
import { useTimelineStore } from './store/timelineStore'
import { useSettings } from './store/settingsStore'
import { usePlayStore } from './store/playStore'
import { useUiStore } from './store/uiStore'
import { boot } from './lib/persistence'
import { t } from './i18n'
import { TimelineView } from './components/TimelineView'
import { MenuSheet } from './components/MenuSheet'
import { ImportSheet } from './components/ImportSheet'
import { JumpSheet } from './components/JumpSheet'
import { LaneSheet } from './components/LaneSheet'
import { EventSheet } from './components/EventSheet'
import { SearchSheet } from './components/SearchSheet'
import { Dock } from './components/Dock'
import { FloatingStack } from './components/FloatingStack'
import { Onboarding } from './components/Onboarding'
import { FullScreenNotice, NoticeButton } from './components/FullScreenNotice'
import { LoadingSkeleton } from './components/LoadingSkeleton'

const iconButton =
  'flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-lg leading-none text-ink-muted transition-colors hover:bg-line hover:text-ink'

export default function App() {
  // No component below is memoised, so subscribing here re-renders every string.
  useSettings((s) => s.locale)
  const title = useTimelineStore((s) => s.doc.title)
  const hydrated = useTimelineStore((s) => s.hydrated)
  const sheet = useUiStore((s) => s.sheet)
  const sheetLaneId = useUiStore((s) => s.sheetLaneId)
  const sheetEventId = useUiStore((s) => s.sheetEventId)
  const playing = usePlayStore((s) => s.before !== null)
  const openSheet = useUiStore((s) => s.openSheet)
  const otherTab = useUiStore((s) => s.otherTab)

  useEffect(() => {
    void boot()
  }, [])

  if (otherTab) {
    return (
      <FullScreenNotice title={t('otherTabTitle')} text={t('otherTabText')}>
        {/* Loading again makes this the newest tab, with the other one's edits. */}
        <NoticeButton primary onClick={() => location.reload()}>
          {t('continueHere')}
        </NoticeButton>
      </FullScreenNotice>
    )
  }

  return (
    <div className="flex h-dvh flex-col overflow-hidden bg-surface pl-[env(safe-area-inset-left)] pr-[env(safe-area-inset-right)] text-ink">
      <header className="flex items-center justify-between gap-3 border-b border-line bg-panel pb-1 pl-4 pr-1.5 pt-[calc(0.25rem+env(safe-area-inset-top))]">
        <h1 className="min-w-0 truncate text-[1.0625rem] font-semibold leading-tight tracking-[-0.01em]">
          {playing ? t('play') : title}
        </h1>
        {playing ? (
          <button
            type="button"
            onClick={() => usePlayStore.getState().exit()}
            className="h-11 shrink-0 rounded-lg px-3 text-sm font-semibold text-accent hover:bg-line"
          >
            {t('playExit')}
          </button>
        ) : (
          <div className="flex shrink-0">
            <button type="button" aria-label={t('searchEvents')} onClick={() => openSheet('search')} className={iconButton}>
              <svg aria-hidden viewBox="0 0 20 20" className="h-5 w-5 fill-none stroke-current stroke-2">
                <circle cx="8.5" cy="8.5" r="5.5" />
                <path d="M13 13l4.5 4.5" strokeLinecap="round" />
              </svg>
            </button>
            <button type="button" aria-label={t('menu')} onClick={() => openSheet('menu')} className={iconButton}>
              ⋯
            </button>
          </div>
        )}
      </header>

      <main className="relative min-h-0 flex-1">
        {/* Mounted only once hydrated: the first resize auto-fits the view, which
            would otherwise overwrite the saved one. */}
        {hydrated ? <TimelineView /> : <LoadingSkeleton />}
        {hydrated && <Onboarding />}
        <FloatingStack />
      </main>

      <Dock />
      {sheet === 'menu' && <MenuSheet />}
      {sheet === 'search' && <SearchSheet />}
      {sheet === 'jump' && <JumpSheet />}
      {sheet === 'import' && <ImportSheet />}
      {sheet === 'lane' && sheetLaneId && <LaneSheet laneId={sheetLaneId} />}
      {sheet === 'event' && <EventSheet key={sheetEventId} eventId={sheetEventId} />}
    </div>
  )
}
