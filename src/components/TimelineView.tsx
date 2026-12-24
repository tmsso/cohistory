import { useEffect, useLayoutEffect, useRef } from 'react'
import { useTimelineStore } from '../store/timelineStore'
import { usePlayStore } from '../store/playStore'
import { useUiStore } from '../store/uiStore'
import { reducedMotion } from '../store/viewTween'
import { AXIS_HEIGHT, computeEventBoxes } from '../render/geometry'
import { useLaneRows } from '../render/useLaneRows'
import { LaneHeaders } from './LaneHeaders'
import { TimelineCanvas } from './TimelineCanvas'

/** Sticky lane headers + horizontally-pannable canvas content (DESIGN.md §5). */
export function TimelineView() {
  const setViewportHeight = useTimelineStore((s) => s.setViewportHeight)
  const coveredHeight = useUiStore((s) => s.coveredHeight)
  const outerRef = useRef<HTMLDivElement>(null)

  // Measure the view area; lane rows stretch to fill it (scrolls if they can't).
  useEffect(() => {
    const el = outerRef.current
    if (!el) return
    const ro = new ResizeObserver(() => setViewportHeight(el.clientHeight))
    ro.observe(el)
    return () => ro.disconnect()
  }, [setViewportHeight])

  const rows = useLaneRows()
  // Keep the selected event out from under its own card (and on screen when it
  // was picked from the compare panel rather than tapped).
  const selectedId = useTimelineStore((s) => s.selectedId)
  const rowsRef = useRef(rows)
  useLayoutEffect(() => {
    rowsRef.current = rows
  }, [rows])
  useEffect(() => {
    const el = outerRef.current
    if (!el || !selectedId) return
    const s = useTimelineStore.getState()
    const box = computeEventBoxes(s.doc, rowsRef.current, s.ppy, s.panX).find((b) => b.event.id === selectedId)
    if (!box) return
    const visibleTop = el.scrollTop + AXIS_HEIGHT
    const visibleBottom = el.scrollTop + el.clientHeight - coveredHeight - 24
    const delta =
      box.y + box.h + 12 > visibleBottom
        ? box.y + box.h + 12 - visibleBottom
        : Math.min(0, box.y - 12 - visibleTop)
    if (delta) el.scrollBy({ top: delta, behavior: reducedMotion() ? 'auto' : 'smooth' })
  }, [selectedId, coveredHeight])

  // Bring a freshly imported lane into view, following it while rows animate.
  const revealLaneId = useUiStore((s) => s.revealLaneId)
  useEffect(() => {
    const row = rows.find((r) => r.lane.id === revealLaneId)
    const el = outerRef.current
    if (!row || !el) return
    const bottom = row.top + row.height + coveredHeight + 24 - el.clientHeight
    el.scrollTop = Math.min(row.top - AXIS_HEIGHT, Math.max(el.scrollTop, bottom))
  }, [revealLaneId, rows, coveredHeight])
  useEffect(() => {
    if (!revealLaneId) return
    const timer = setTimeout(() => useUiStore.getState().revealLane(null), 700)
    return () => clearTimeout(timer)
  }, [revealLaneId])

  // Leaving Play mode returns to the exact place, vertical scroll included.
  const playing = usePlayStore((s) => s.before !== null)
  useLayoutEffect(() => {
    const el = outerRef.current
    if (!playing || !el) return
    const { scrollTop } = el
    return () => {
      // after the panel is gone and the content has its old height again
      requestAnimationFrame(() => requestAnimationFrame(() => (el.scrollTop = scrollTop)))
    }
  }, [playing])

  const last = rows.at(-1)
  const contentHeight = last ? last.top + last.height : AXIS_HEIGHT

  return (
    <div ref={outerRef} className="h-full overflow-y-auto">
      {/* Room to scroll the last lanes clear of a card or toast floating over them. */}
      <div className="flex w-full items-start" style={{ paddingBottom: coveredHeight > 0 ? coveredHeight + 24 : 0 }}>
        {/* Lanes cannot be edited in the middle of a game. */}
        <div inert={playing} className="shrink-0">
          <LaneHeaders rows={rows} />
        </div>
        <div
          className="relative min-w-0 flex-1 overflow-clip bg-surface"
          style={{ height: contentHeight }}
        >
          <TimelineCanvas rows={rows} />
        </div>
      </div>
    </div>
  )
}
