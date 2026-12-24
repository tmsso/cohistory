import { useEffect } from 'react'
import { useTimelineStore } from './store/timelineStore'
import { useUiStore } from './store/uiStore'
import { animateFit, zoomAround } from './store/viewTween'
import { boot } from './lib/persistence'
import { t } from './i18n'
import { TimelineView } from './components/TimelineView'
import { SelectionCard } from './components/SelectionCard'
import { MenuSheet } from './components/MenuSheet'
import { Toast } from './components/Toast'
import { Onboarding } from './components/Onboarding'
import { LoadingSkeleton } from './components/LoadingSkeleton'

export default function App() {
  const title = useTimelineStore((s) => s.doc.title)
  const hydrated = useTimelineStore((s) => s.hydrated)
  const sheet = useUiStore((s) => s.sheet)
  const openSheet = useUiStore((s) => s.openSheet)

  useEffect(() => {
    void boot()
  }, [])

  return (
    <div className="flex h-dvh flex-col overflow-hidden bg-surface text-ink">
      <header className="flex items-center justify-between gap-3 border-b border-line bg-panel px-4 py-2.5">
        <div className="min-w-0">
          <h1 className="truncate text-[17px] font-semibold leading-tight tracking-[-0.01em]">
            {title}
          </h1>
        </div>
        <div className="flex shrink-0 items-center gap-1">
          <ToolButton label="Zoom out" onClick={() => zoomAround(1 / 1.6)}>
            −
          </ToolButton>
          <ToolButton label="Zoom in" onClick={() => zoomAround(1.6)}>
            +
          </ToolButton>
          <button
            type="button"
            data-testid="fit"
            onClick={animateFit}
            className="h-11 rounded-lg border border-line bg-surface px-3 text-[11px] font-semibold tracking-wide text-ink-muted transition-colors hover:border-line2 hover:text-ink active:bg-line"
          >
            FIT
          </button>
          <ToolButton label={t('menu')} onClick={() => openSheet('menu')}>
            ⋯
          </ToolButton>
        </div>
      </header>

      <main className="relative min-h-0 flex-1">
        {/* Mounted only once hydrated: the first resize auto-fits the view, which
            would otherwise overwrite the saved one. */}
        {hydrated ? <TimelineView /> : <LoadingSkeleton />}
        {hydrated && <Onboarding />}
      </main>

      {/* Everything that floats at the bottom shares one stack, so nothing overlaps. */}
      <div className="pointer-events-none fixed inset-x-3 bottom-3 z-30 flex flex-col gap-2">
        <Toast />
        <SelectionCard />
      </div>
      {sheet === 'menu' && <MenuSheet />}
    </div>
  )
}

function ToolButton({
  label,
  onClick,
  children,
}: {
  label: string
  onClick: () => void
  children: React.ReactNode
}) {
  return (
    <button
      type="button"
      aria-label={label}
      onClick={onClick}
      className="flex h-11 w-11 items-center justify-center rounded-lg border border-line bg-surface text-lg leading-none text-ink-muted transition-colors hover:border-line2 hover:text-ink active:bg-line"
    >
      {children}
    </button>
  )
}
