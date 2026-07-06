import { useEffect, useRef } from 'react'
import { useTimelineStore } from '../store/timelineStore'
import { AXIS_HEIGHT, computeLaneRows } from '../render/geometry'
import { LaneHeaders } from './LaneHeaders'
import { TimelineCanvas } from './TimelineCanvas'

/** Sticky lane headers + horizontally-pannable canvas content (DESIGN.md §5). */
export function TimelineView() {
  const doc = useTimelineStore((s) => s.doc)
  const viewportHeight = useTimelineStore((s) => s.viewportHeight)
  const expandedLaneIds = useTimelineStore((s) => s.expandedLaneIds)
  const setViewportHeight = useTimelineStore((s) => s.setViewportHeight)
  const outerRef = useRef<HTMLDivElement>(null)

  // Measure the view area; lane rows stretch to fill it (scrolls if they can't).
  useEffect(() => {
    const el = outerRef.current
    if (!el) return
    const ro = new ResizeObserver(() => setViewportHeight(el.clientHeight))
    ro.observe(el)
    return () => ro.disconnect()
  }, [setViewportHeight])

  const rows = computeLaneRows(doc, viewportHeight, expandedLaneIds)
  const last = rows.at(-1)
  const contentHeight = last ? last.top + last.height : AXIS_HEIGHT

  return (
    <div ref={outerRef} className="h-full overflow-y-auto">
      <div className="flex w-full items-start">
        <LaneHeaders rows={rows} />
        <div
          className="relative min-w-0 flex-1 overflow-hidden bg-surface"
          style={{ height: contentHeight }}
        >
          <TimelineCanvas />
        </div>
      </div>
    </div>
  )
}
