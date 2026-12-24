import type { Lane, Timeline, TimelineEvent } from '../types/timeline'
import { eventEndYear, eventStartYear } from '../lib/time'
import { subtreeIds, visibleLanes } from '../lib/lanes'
import { eventAlpha, yearToX } from '../lib/scale'
import { layout } from '../theme'
import { resolveCategory, type Category } from '../categories'

// Layout constants come from the theme so DOM and canvas stay row-aligned.
export const AXIS_HEIGHT = layout.axisHeight
export const HEADER_WIDTH = layout.headerWidth

/** Sub-row height bounds; lanes stretch to fill the viewport between them. */
export const UNIT_MIN = 48
export const UNIT_MAX = 84
/** Height of the two add-lane buttons (h-11 each), reserved when distributing space. */
export const ADD_LANE_H = 88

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
  /** nesting depth: 0 for top-level, 1+ for children of expanded lanes */
  depth: number
  /** an expanded parent's own events (see VisibleLane.own) */
  own?: boolean
  /** every lane id whose events render in this row (self + collapsed descendants) */
  laneIds: string[]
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
  /** lane id of the visible row hosting this event (differs from event.laneId when pooled) */
  rowId: string
  subRow: number
  x: number
  y: number
  w: number
  h: number
  centerY: number
}

interface PackedLane {
  spanRowOf: Map<string, number>
  pointRow: number
  subRows: number
}

/**
 * Pack a row's spans onto sub-rows (greedy interval packing in year space, so
 * the result is zoom-independent). A collapsed subtree's events pool into one
 * row, so packing runs over every lane id the row hosts. When a row holds both
 * kinds, points get a dedicated top sub-row so dots float above the bars.
 */
function packLane(doc: Timeline, laneIds: string[]): PackedLane {
  const spans = doc.events
    .filter((e) => laneIds.includes(e.laneId) && e.kind === 'span')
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

  const hasPoints = doc.events.some((e) => laneIds.includes(e.laneId) && e.kind === 'point')
  const spanOffset = hasPoints && rowEnds.length > 0 ? 1 : 0
  if (spanOffset) for (const [id, r] of spanRowOf) spanRowOf.set(id, r + spanOffset)

  return { spanRowOf, pointRow: 0, subRows: Math.max(1, rowEnds.length + spanOffset) }
}

/**
 * Lane rows sized to fill the viewport: one sub-row per packed level, with the
 * shared sub-row height stretched between UNIT_MIN and UNIT_MAX. An expanded
 * lane's row is replaced by its children's rows; a collapsed lane's row hosts
 * its whole subtree's events.
 */
export function computeLaneRows(
  doc: Timeline,
  viewportHeight: number,
  expandedIds: readonly string[] = [],
): LaneRow[] {
  const visible = visibleLanes(doc, expandedIds)
  const hosted = visible.map((v) => (v.own ? [v.lane.id] : subtreeIds(doc, v.lane.id)))
  const packed = hosted.map((ids) => packLane(doc, ids))
  const total = packed.reduce((n, p) => n + p.subRows, 0) || 1
  const avail = Math.max(0, viewportHeight - AXIS_HEIGHT - ADD_LANE_H)
  const unit = Math.max(UNIT_MIN, Math.min(UNIT_MAX, Math.floor(avail / total)))

  let top = AXIS_HEIGHT
  return visible.map((v, i) => {
    const p = packed[i]
    const height = p.subRows * unit
    const row: LaneRow = {
      lane: v.lane,
      depth: v.depth,
      own: v.own,
      laneIds: hosted[i],
      index: i,
      top,
      height,
      unit,
      ...p,
    }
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
  const rowByLane = new Map(rows.flatMap((r) => r.laneIds.map((id) => [id, r] as const)))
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
        rowId: row.lane.id,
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
        rowId: row.lane.id,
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

/**
 * The event a tap means: the closest marker within touch padding, not merely the
 * topmost, since neighbouring dots' padded areas overlap. Events that the zoom
 * level hides cannot be hit.
 */
export function hitTest(boxes: EventBox[], px: number, py: number, threshold = 0): EventBox | null {
  const pad = 8
  let best: EventBox | null = null
  let bestScore = Infinity
  for (const b of boxes) {
    if (eventAlpha(b.event.importance, threshold) <= 0.02) continue
    const dx = Math.max(b.x - px, 0, px - (b.x + b.w))
    const dy = Math.max(b.y - py, 0, py - (b.y + b.h))
    if (dx > pad || dy > pad) continue
    // Distance to the shape first; inside overlapping shapes, the nearer centre.
    const toCentre = Math.hypot(px - (b.x + b.w / 2), py - b.centerY)
    const score = Math.hypot(dx, dy) * 1000 + toCentre
    if (score <= bestScore) {
      best = b
      bestScore = score
    }
  }
  return best
}
