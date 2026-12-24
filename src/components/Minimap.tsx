import { useMemo, useRef } from 'react'
import type { KeyboardEvent, PointerEvent } from 'react'
import { useTimelineStore } from '../store/timelineStore'
import { animateView, cancelTween } from '../store/viewTween'
import { densityHistogram, paddedExtent } from '../render/density'
import { BASE_YEAR, xToYear } from '../lib/scale'
import { formatYear } from '../lib/time'
import { t } from '../i18n'

const BINS = 90

/** Event density over the whole timeline, with a draggable window for the view. */
export function Minimap() {
  const doc = useTimelineStore((s) => s.doc)
  const ppy = useTimelineStore((s) => s.ppy)
  const panX = useTimelineStore((s) => s.panX)
  const width = useTimelineStore((s) => s.viewportWidth)
  const ref = useRef<HTMLDivElement>(null)
  /** years between the grabbed point and the view centre, while dragging */
  const grab = useRef<number | null>(null)

  const extent = useMemo(() => paddedExtent(doc), [doc])
  const bins = useMemo(() => densityHistogram(doc, extent, BINS), [doc, extent])
  if (doc.events.length === 0) return <div className="h-11" />

  const span = extent.max - extent.min
  const peak = Math.max(...bins, 1)
  const viewLo = xToYear(0, ppy, panX)
  const viewHi = xToYear(width, ppy, panX)
  const center = (viewLo + viewHi) / 2
  const pct = (year: number) => Math.min(100, Math.max(0, ((year - extent.min) / span) * 100))

  const panFor = (year: number) => (year - BASE_YEAR) * ppy - width / 2
  const yearAt = (e: PointerEvent) => {
    const r = ref.current!.getBoundingClientRect()
    return extent.min + ((e.clientX - r.left) / r.width) * span
  }

  const onPointerDown = (e: PointerEvent<HTMLDivElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId)
    const s = useTimelineStore.getState()
    s.markTouched()
    const year = yearAt(e)
    if (year >= viewLo && year <= viewHi) {
      cancelTween()
      grab.current = center - year
    } else {
      grab.current = 0
      animateView({ ppy, panX: panFor(year) })
    }
  }
  const onPointerMove = (e: PointerEvent<HTMLDivElement>) => {
    if (grab.current === null || (e.movementX === 0 && e.movementY === 0)) return
    cancelTween()
    useTimelineStore.getState().setPanX(panFor(yearAt(e) + grab.current))
  }
  const release = () => {
    grab.current = null
  }
  const onKeyDown = (e: KeyboardEvent) => {
    const dir = e.key === 'ArrowLeft' ? -1 : e.key === 'ArrowRight' ? 1 : 0
    if (!dir) return
    e.preventDefault()
    useTimelineStore.getState().markTouched()
    animateView({ ppy, panX: panX + (dir * width) / 4 })
  }

  return (
    <div
      ref={ref}
      role="slider"
      tabIndex={0}
      aria-label={t('minimap')}
      aria-valuemin={Math.floor(extent.min)}
      aria-valuemax={Math.ceil(extent.max)}
      aria-valuenow={Math.round(center)}
      aria-valuetext={`${formatYear(Math.floor(viewLo))} – ${formatYear(Math.floor(viewHi))}`}
      data-testid="minimap"
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={release}
      onPointerCancel={release}
      onKeyDown={onKeyDown}
      className="relative h-11 min-w-0 shrink-0 cursor-pointer touch-none select-none rounded-md outline-none sm:flex-1 sm:shrink focus-visible:ring-2 focus-visible:ring-accent"
    >
      <svg
        viewBox={`0 0 ${BINS} 100`}
        preserveAspectRatio="none"
        aria-hidden
        className="absolute inset-x-0 top-1.5 h-8 w-full rounded-md bg-surface"
      >
        {bins.map((n, i) =>
          n > 0 ? (
            <rect
              key={i}
              x={i}
              width={0.8}
              // square root keeps sparse years visible beside a dense peak
              height={12 + 80 * Math.sqrt(n / peak)}
              y={88 - 80 * Math.sqrt(n / peak)}
              className="fill-event"
            />
          ) : null,
        )}
      </svg>
      <div
        data-testid="minimap-window"
        className="pointer-events-none absolute top-1.5 h-8 min-w-3 rounded-md border-2 border-accent bg-accent/15"
        style={{ left: `min(${pct(viewLo)}%, 100% - 12px)`, width: `${pct(viewHi) - pct(viewLo)}%` }}
      />
    </div>
  )
}
