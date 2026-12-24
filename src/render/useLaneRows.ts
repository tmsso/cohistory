import { useEffect, useMemo, useRef, useState } from 'react'
import { useTimelineStore } from '../store/timelineStore'
import { reducedMotion } from '../store/viewTween'
import { computeLaneRows, type LaneRow } from './geometry'

const DURATION_MS = 200

/** Rows part-way between two layouts. New rows grow open; the rest slide. */
function blend(from: Map<string, LaneRow>, to: LaneRow[], k: number): LaneRow[] {
  const mix = (a: number, b: number) => a + (b - a) * k
  return to.map((row) => {
    const old = from.get(row.lane.id)
    if (!old) return { ...row, height: row.height * k, unit: row.unit * k }
    return {
      ...row,
      top: mix(old.top, row.top),
      height: mix(old.height, row.height),
      unit: mix(old.unit, row.unit),
    }
  })
}

/**
 * Lane rows for both the headers and the canvas. They share one array, so the
 * two halves stay aligned on every frame of an add/remove/reorder animation.
 */
export function useLaneRows(): LaneRow[] {
  const doc = useTimelineStore((s) => s.doc)
  const viewportHeight = useTimelineStore((s) => s.viewportHeight)
  const expandedLaneIds = useTimelineStore((s) => s.expandedLaneIds)
  const target = useMemo(
    () => computeLaneRows(doc, viewportHeight, expandedLaneIds),
    [doc, viewportHeight, expandedLaneIds],
  )

  const [animated, setAnimated] = useState<{ target: LaneRow[]; rows: LaneRow[] } | null>(null)
  const last = useRef({ rows: target, viewportHeight })

  useEffect(() => {
    const from = last.current
    last.current = { rows: target, viewportHeight }
    // A resize should track the window, not trail behind it.
    if (from.rows === target || from.viewportHeight !== viewportHeight || reducedMotion()) return
    const same =
      from.rows.length === target.length &&
      from.rows.every((r, i) => r.lane.id === target[i].lane.id && r.height === target[i].height)
    if (same) return

    const fromById = new Map(from.rows.map((r) => [r.lane.id, r]))
    const t0 = performance.now()
    let frame = requestAnimationFrame(function step(now) {
      const k = Math.min(1, Math.max(0, (now - t0) / DURATION_MS))
      const rows = k < 1 ? blend(fromById, target, 1 - Math.pow(1 - k, 3)) : target
      last.current = { rows, viewportHeight }
      setAnimated(k < 1 ? { target, rows } : null)
      if (k < 1) frame = requestAnimationFrame(step)
    })
    return () => cancelAnimationFrame(frame)
  }, [target, viewportHeight])

  return animated?.target === target ? animated.rows : target
}
