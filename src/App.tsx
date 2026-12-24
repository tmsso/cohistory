import { useEffect } from 'react'
import { useTimelineStore } from './store/timelineStore'
import { useUiStore } from './store/uiStore'
import { boot } from './lib/persistence'
import { t } from './i18n'
import { TimelineView } from './components/TimelineView'
import { SelectionCard } from './components/SelectionCard'
import { MenuSheet } from './components/MenuSheet'
import { JumpSheet } from './components/JumpSheet'
import { LaneSheet } from './components/LaneSheet'
import { Dock } from './components/Dock'
import { Toast } from './components/Toast'
import { Onboarding } from './components/Onboarding'
import { LoadingSkeleton } from './components/LoadingSkeleton'

export default function App() {
  const title = useTimelineStore((s) => s.doc.title)
  const hydrated = useTimelineStore((s) => s.hydrated)
  const sheet = useUiStore((s) => s.sheet)
  const sheetLaneId = useUiStore((s) => s.sheetLaneId)
  const openSheet = useUiStore((s) => s.openSheet)

  useEffect(() => {
    void boot()
  }, [])

  return (
    <div className="flex h-dvh flex-col overflow-hidden bg-surface text-ink">
      <header className="flex items-center justify-between gap-3 border-b border-line bg-panel py-1 pl-4 pr-1.5">
        <h1 className="min-w-0 truncate text-[1.0625rem] font-semibold leading-tight tracking-[-0.01em]">
          {title}
        </h1>
        <button
          type="button"
          aria-label={t('menu')}
          onClick={() => openSheet('menu')}
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-lg leading-none text-ink-muted transition-colors hover:bg-line hover:text-ink"
        >
          ⋯
        </button>
      </header>

      <main className="relative min-h-0 flex-1">
        {/* Mounted only once hydrated: the first resize auto-fits the view, which
            would otherwise overwrite the saved one. */}
        {hydrated ? <TimelineView /> : <LoadingSkeleton />}
        {hydrated && <Onboarding />}
        {/* Everything that floats above the dock shares one stack, so nothing overlaps. */}
        <div className="pointer-events-none absolute inset-x-3 bottom-3 z-30 flex flex-col gap-2">
          <Toast />
          <SelectionCard />
        </div>
      </main>

      <Dock />
      {sheet === 'menu' && <MenuSheet />}
      {sheet === 'jump' && <JumpSheet />}
      {sheet === 'lane' && sheetLaneId && <LaneSheet laneId={sheetLaneId} />}
    </div>
  )
}
