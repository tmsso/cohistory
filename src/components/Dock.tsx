import type { ReactNode } from 'react'
import { Minimap } from './Minimap'
import { usePlayStore } from '../store/playStore'
import { useUiStore } from '../store/uiStore'
import { useTimelineStore } from '../store/timelineStore'
import { xToYear } from '../lib/scale'
import { animateFit, zoomAround } from '../store/viewTween'
import { t } from '../i18n'

/** Frequent controls, kept at the bottom edge where a thumb can reach them. */
export function Dock() {
  const openSheet = useUiStore((s) => s.openSheet)
  const comparing = useUiStore((s) => s.compareYear !== null)
  const playing = usePlayStore((s) => s.before !== null)
  const setCompareYear = useUiStore((s) => s.setCompareYear)
  return (
    <nav
      aria-label={t('controls')}
      data-testid="dock"
      className="flex shrink-0 flex-col gap-1 border-t border-line bg-panel px-2 pb-[calc(0.375rem+env(safe-area-inset-bottom))] pt-1 sm:flex-row-reverse sm:items-center sm:gap-4 sm:px-3"
    >
      <Minimap />
      <div className="flex items-center gap-1 sm:gap-1.5">
        <DockButton label={t('zoomOut')} onClick={() => zoomAround(1 / 1.6)}>
          −
        </DockButton>
        <DockButton label={t('zoomIn')} onClick={() => zoomAround(1.6)}>
          +
        </DockButton>
        <DockButton label={t('fitHint')} testId="fit" onClick={animateFit}>
          <span className="text-xs font-semibold">{t('fit')}</span>
        </DockButton>
        {!playing && (
          <>
            <DockButton label={t('addEvent')} testId="add-event" onClick={() => useUiStore.getState().openNewEvent()}>
              <span className="text-xs font-semibold">{t('add')}</span>
            </DockButton>
            <DockButton label={t('jumpTitle')} onClick={() => openSheet('jump')}>
              <span className="text-xs font-semibold">{t('year')}</span>
            </DockButton>
            <DockButton
              label={t('compareTitle')}
              pressed={comparing}
              onClick={() => {
                const s = useTimelineStore.getState()
                s.select(null)
                setCompareYear(comparing ? null : Math.floor(xToYear(s.viewportWidth / 2, s.ppy, s.panX)))
              }}
            >
              <span className="text-xs font-semibold">{t('compare')}</span>
            </DockButton>
          </>
        )}
      </div>
    </nav>
  )
}

export function DockButton({
  label,
  onClick,
  testId,
  pressed,
  children,
}: {
  label: string
  onClick: () => void
  testId?: string
  pressed?: boolean
  children: ReactNode
}) {
  return (
    <button
      type="button"
      aria-label={label}
      aria-pressed={pressed}
      title={label}
      data-testid={testId}
      onClick={onClick}
      // px, not rem: at the largest text size six buttons only just fit a phone
      className={`flex h-11 min-w-[44px] flex-auto items-center justify-center rounded-lg border px-1.5 sm:px-3 text-lg leading-none transition-colors sm:flex-none ${
        pressed
          ? 'border-accent bg-accent/15 text-accent'
          : 'border-line bg-surface text-ink-muted hover:border-line2 hover:text-ink active:bg-line'
      }`}
    >
      {children}
    </button>
  )
}
