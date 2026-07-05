import type { Lane, Timeline, TimelineEvent } from '../types/timeline'
import { eventEndYear, eventStartYear } from '../lib/time'
import { yearToX } from '../lib/scale'
import { layout } from '../theme'
import { resolveCategory, type Category } from '../categories'

// Layout constants come from the theme so DOM and canvas stay row-aligned.
export const AXIS_HEIGHT = layout.axisHeight
export const HEADER_WIDTH = layout.headerWidth

/** Sub-row height bounds; lanes stretch to fill the viewport between them. */
export const UNIT_MIN = 48
export const UNIT_MAX = 84
/** Height of the add-lane button row (h-9), reserved when distributing space. */
export const ADD_LANE_H = 36

const MIN_SPAN_W = 6

export type Tier = 'high' | 'mid' | 'low'

export function tierOf(importance: number): Tier {
  if (importance >= 80) return 'high'
  if (importance >= 62) return 'mid'
  return 'low'
}

/** Span bar heights and point-marker radii per importance tier. */
export const SPAN_H: Record<Tier, number> = { high: 24, mid: 18, low: 12 }
export const POINT_R: Record<Tier, number> = { high: 8, mid: 6.5, low: 5 }

export interface LaneRow {
  lane: Lane
  index: number
  top: number
  height: number
  /** height of one sub-row within this lane */
  unit: number
  subRows: number
  /** span event id → sub-row index (spans pack greedily, below the point row) */
  spanRowOf: Map<string, number>
  /** sub-row index shared by all point events in this lane */
  pointRow: number
}

export interface EventBox {
  event: TimelineEvent
  tier: Tier
  category: Category
  subRow: number
  x: number
  y: number
  w: number
  h: number
  centerY: number
}

export function sortedLanes(doc: Timeline): Lane[] {
  return [...doc.lanes].sort((a, b) => a.order - b.order)
}

interface PackedLane {
  spanRowOf: Map<string, number>
  pointRow: number
  subRows: number
}

/**
 * Pack a lane's spans onto sub-rows (greedy interval packing in year space, so
 * the result is zoom-independent). When a lane holds both kinds, points get a
 * dedicated top sub-row so dots float above the bars instead of on them.
 */
function packLane(doc: Timeline, laneId: string): PackedLane {
  const spans = doc.events
    .filter((e) => e.laneId === laneId && e.kind === 'span')
    .map((e) => ({ id: e.id, lo: eventStartYear(e), hi: eventEndYear(e) }))
    .sort((a, b) => a.lo - b.lo || b.hi - a.hi)

  const rowEnds: number[] = []
  const spanRowOf = new Map<string, number>()
  for (const s of spans) {
    let r = rowEnds.findIndex((end) => s.lo >= end)
    if (r === -1) {
      r = rowEnds.length
      rowEnds.push(s.hi)
    } else {
      rowEnds[r] = s.hi
    }
    spanRowOf.set(s.id, r)
  }

  const hasPoints = doc.events.some((e) => e.laneId === laneId && e.kind === 'point')
  const spanOffset = hasPoints && rowEnds.length > 0 ? 1 : 0
  if (spanOffset) for (const [id, r] of spanRowOf) spanRowOf.set(id, r + spanOffset)

  return { spanRowOf, pointRow: 0, subRows: Math.max(1, rowEnds.length + spanOffset) }
}

/**
 * Lane rows sized to fill the viewport: one sub-row per packed level, with the
 * shared sub-row height stretched between UNIT_MIN and UNIT_MAX.
 */
export function computeLaneRows(doc: Timeline, viewportHeight: number): LaneRow[] {
  const lanes = sortedLanes(doc)
  const packed = lanes.map((lane) => packLane(doc, lane.id))
  const total = packed.reduce((n, p) => n + p.subRows, 0) || 1
  const avail = Math.max(0, viewportHeight - AXIS_HEIGHT - ADD_LANE_H)
  const unit = Math.max(UNIT_MIN, Math.min(UNIT_MAX, Math.floor(avail / total)))

  let top = AXIS_HEIGHT
  return lanes.map((lane, i) => {
    const p = packed[i]
    const height = p.subRows * unit
    const row: LaneRow = { lane, index: i, top, height, unit, ...p }
    top += height
    return row
  })
}

function subRowCenter(row: LaneRow, subRow: number): number {
  return row.top + (subRow + 0.5) * row.unit
}

/** Screen-space boxes for every event on a placed lane. */
export function computeEventBoxes(
  doc: Timeline,
  rows: LaneRow[],
  ppy: number,
  panX: number,
): EventBox[] {
  const rowByLane = new Map(rows.map((r) => [r.lane.id, r]))
  const boxes: EventBox[] = []
  for (const e of doc.events) {
    const row = rowByLane.get(e.laneId)
    if (!row) continue
    const tier = tierOf(e.importance)
    const category = resolveCategory(e)
    if (e.kind === 'point') {
      const r = POINT_R[tier]
      const cx = yearToX(eventStartYear(e), ppy, panX)
      const cy = subRowCenter(row, row.pointRow)
      boxes.push({
        event: e,
        tier,
        category,
        subRow: row.pointRow,
        x: cx - r,
        y: cy - r,
        w: r * 2,
        h: r * 2,
        centerY: cy,
      })
    } else {
      const h = SPAN_H[tier]
      const subRow = row.spanRowOf.get(e.id) ?? 0
      const cy = subRowCenter(row, subRow)
      const x0 = yearToX(eventStartYear(e), ppy, panX)
      const x1 = yearToX(eventEndYear(e), ppy, panX)
      boxes.push({
        event: e,
        tier,
        category,
        subRow,
        x: x0,
        y: cy - h / 2,
        w: Math.max(MIN_SPAN_W, x1 - x0),
        h,
        centerY: cy,
      })
    }
  }
  return boxes
}

export interface SpanIcon {
  show: boolean
  cx: number
  cy: number
  r: number
  /** x at which the label should start (after the icon if shown) */
  labelStart: number
}

/**
 * Where a span's category icon sits and where its label should begin. When the
 * span's start is scrolled off the left edge, the icon (and label) stick to the
 * viewport edge as long as they still fit inside the visible part of the bar.
 */
export function spanIconLayout(b: EventBox): SpanIcon {
  const r = Math.min(8, b.h * 0.34)
  const rawCx = b.x + 7 + r
  const maxCx = b.x + b.w - r - 7
  const cx = Math.min(Math.max(rawCx, r + 8), maxCx)
  const show = b.event.kind === 'span' && b.h >= 14 && b.w > r * 2 + 16
  return { show, cx, cy: b.centerY, r, labelStart: show ? cx + r + 6 : Math.max(b.x, 0) + 8 }
}

/** Topmost-drawn box under a point, with touch padding. */
export function hitTest(boxes: EventBox[], px: number, py: number): EventBox | null {
  const pad = 8
  for (let i = boxes.length - 1; i >= 0; i--) {
    const b = boxes[i]
    if (px >= b.x - pad && px <= b.x + b.w + pad && py >= b.y - pad && py <= b.y + b.h + pad) {
      return b
    }
  }
  return null
}
