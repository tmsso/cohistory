import type { EventBox, LaneRow, Tier } from './geometry'
import { AXIS_HEIGHT, spanIconLayout } from './geometry'
import { eventAlpha, visibilityThreshold, xToYear, yearToX } from '../lib/scale'
import { formatYear } from '../lib/time'
import { localize } from '../i18n/locale'
import { categoryColor } from '../categories'
import { drawCategoryGlyph } from './icons'
import type { Annotations } from '../types/annotations'
import { FONT_FAMILY, canvasTextScale, font, lighten, palette, withAlpha } from '../theme'

export interface DrawDims {
  width: number
  height: number
}

type MarkerState = 'normal' | 'hover' | 'selected'

const GLYPH_DARK = 'rgba(12, 17, 23, 0.9)'
const LABEL_OUTLINE = 'rgba(8, 12, 17, 0.82)'
const LABEL_OUTLINE_CLEAR = 'rgba(8, 12, 17, 0)'
/** Width of the fade-out band on clipped labels. */
const LABEL_FADE_W = 20
/** Below this much room a faded label stub isn't worth drawing. */
const MIN_FADE_ROOM = 30
const TIER_LABEL: Record<Tier, string> = { high: '#E6EDF3', mid: '#CBD5DF', low: '#CBD5DF' }
const TIER_LABEL_SIZE: Record<Tier, number> = { high: 12, mid: 11, low: 11 }
const TIER_LABEL_WEIGHT: Record<Tier, number> = { high: 600, mid: 500, low: 500 }

export function drawTimeline(
  ctx: CanvasRenderingContext2D,
  dims: DrawDims,
  ppy: number,
  panX: number,
  rows: LaneRow[],
  allBoxes: EventBox[],
  selectedId: string | null,
  hoveredId: string | null,
  compareYear: number | null = null,
  annotations: Annotations = {},
): void {
  const { width, height } = dims
  const threshold = visibilityThreshold(ppy)
  // Imports bring hundreds of events, mostly off screen. The left margin keeps
  // labels whose marker is just out of view.
  const boxes = allBoxes.filter((b) => b.x < width + 20 && b.x + b.w > -300)

  ctx.clearRect(0, 0, width, height)
  ctx.textBaseline = 'middle'

  drawLaneBands(ctx, width, rows)
  drawEraBands(ctx, dims, ppy, panX)
  drawGrid(ctx, dims, ppy, panX, rows)

  const alphaOf = (b: EventBox) =>
    b.event.id === selectedId || b.event.id === hoveredId
      ? 1
      : eventAlpha(b.event.importance, threshold)

  for (const b of boxes) {
    const a = alphaOf(b)
    if (a <= 0.02) continue
    drawMarker(ctx, b, 'normal', a)
  }
  const hoveredBox = hoveredId ? boxes.find((b) => b.event.id === hoveredId) : undefined
  const selectedBox = selectedId ? boxes.find((b) => b.event.id === selectedId) : undefined
  if (hoveredBox && hoveredId !== selectedId) drawMarker(ctx, hoveredBox, 'hover', 1)
  if (selectedBox) drawMarker(ctx, selectedBox, 'selected', 1)

  drawLabels(ctx, width, boxes, threshold, selectedId, hoveredId)
  for (const b of boxes) {
    const mark = annotations[b.event.id]
    const a = mark ? alphaOf(b) : 0
    if (a > 0.02) drawBadge(ctx, width, b, mark.emoji, a)
  }
  if (compareYear !== null) drawCursorLine(ctx, dims, ppy, panX, compareYear)
}

/** The year axis has a canvas of its own, which stays put while lanes scroll under it. */
export function drawAxisLayer(
  ctx: CanvasRenderingContext2D,
  width: number,
  ppy: number,
  panX: number,
  compareYear: number | null,
): void {
  ctx.clearRect(0, 0, width, AXIS_HEIGHT + 1)
  ctx.textBaseline = 'middle'
  drawAxis(ctx, width, ppy, panX)
  if (compareYear !== null) drawCursorHandle(ctx, ppy, panX, compareYear)
}

function drawLaneBands(ctx: CanvasRenderingContext2D, width: number, rows: LaneRow[]): void {
  for (const r of rows) {
    ctx.fillStyle = r.index % 2 === 1 ? palette.bandB : palette.bandA
    ctx.fillRect(0, r.top, width, r.height)
  }
}

/** The compared year: its full width tinted, with a line down the middle. */
function drawCursorLine(ctx: CanvasRenderingContext2D, dims: DrawDims, ppy: number, panX: number, year: number): void {
  const x0 = yearToX(year, ppy, panX)
  ctx.fillStyle = withAlpha(palette.accent, 0.09)
  ctx.fillRect(x0, AXIS_HEIGHT, ppy, dims.height - AXIS_HEIGHT)
  ctx.strokeStyle = palette.accent
  ctx.lineWidth = 1.5
  ctx.beginPath()
  ctx.moveTo(x0 + ppy / 2, AXIS_HEIGHT)
  ctx.lineTo(x0 + ppy / 2, dims.height)
  ctx.stroke()
}

function drawCursorHandle(ctx: CanvasRenderingContext2D, ppy: number, panX: number, year: number): void {
  const x = yearToX(year + 0.5, ppy, panX)
  const text = formatYear(year)
  ctx.font = font(700, 12)
  const w = ctx.measureText(text).width + 22
  ctx.fillStyle = palette.accent
  ctx.beginPath()
  ctx.roundRect(x - w / 2, 7, w, AXIS_HEIGHT - 14, 8)
  ctx.fill()
  ctx.beginPath()
  ctx.moveTo(x - 5, AXIS_HEIGHT - 7)
  ctx.lineTo(x + 5, AXIS_HEIGHT - 7)
  ctx.lineTo(x, AXIS_HEIGHT)
  ctx.fill()
  ctx.fillStyle = palette.surface
  ctx.textAlign = 'center'
  ctx.fillText(text, x, AXIS_HEIGHT / 2 + 0.5)
  ctx.textAlign = 'left'
}

function niceStep(ppy: number, minPx: number): number {
  const steps = [1, 2, 5, 10, 20, 25, 50, 100, 200, 250, 500, 1000, 2000, 5000]
  for (const s of steps) if (s * ppy >= minPx) return s
  return 10000
}

function pickMinor(major: number, ppy: number): number {
  if ((major / 5) * ppy >= 7) return major / 5
  if ((major / 2) * ppy >= 7) return major / 2
  return 0
}

/** Faint alternating vertical bands per major interval so the eye tracks verticals. */
function drawEraBands(ctx: CanvasRenderingContext2D, dims: DrawDims, ppy: number, panX: number): void {
  const { width, height } = dims
  const major = niceStep(ppy, 64 * canvasTextScale())
  const yStart = Math.floor(xToYear(0, ppy, panX) / major) * major
  const yEnd = Math.ceil(xToYear(width, ppy, panX))
  ctx.fillStyle = 'rgba(255, 255, 255, 0.028)'
  for (let y = yStart; y <= yEnd; y += major) {
    if (Math.round(y / major) % 2 !== 0) continue
    const x0 = yearToX(y, ppy, panX)
    const x1 = yearToX(y + major, ppy, panX)
    ctx.fillRect(x0, AXIS_HEIGHT, x1 - x0, height - AXIS_HEIGHT)
  }
}

function drawGrid(ctx: CanvasRenderingContext2D, dims: DrawDims, ppy: number, panX: number, rows: LaneRow[]): void {
  const { width, height } = dims
  const yStart = Math.floor(xToYear(0, ppy, panX))
  const yEnd = Math.ceil(xToYear(width, ppy, panX))
  const major = niceStep(ppy, 64 * canvasTextScale())
  const minor = pickMinor(major, ppy)

  ctx.lineWidth = 1
  if (minor > 0) {
    ctx.strokeStyle = palette.line
    ctx.globalAlpha = 0.5
    ctx.beginPath()
    for (let y = Math.ceil(yStart / minor) * minor; y <= yEnd; y += minor) {
      const x = Math.round(yearToX(y, ppy, panX)) + 0.5
      ctx.moveTo(x, AXIS_HEIGHT)
      ctx.lineTo(x, height)
    }
    ctx.stroke()
    ctx.globalAlpha = 1
  }

  ctx.strokeStyle = palette.line2
  ctx.beginPath()
  for (let y = Math.ceil(yStart / major) * major; y <= yEnd; y += major) {
    const x = Math.round(yearToX(y, ppy, panX)) + 0.5
    ctx.moveTo(x, AXIS_HEIGHT)
    ctx.lineTo(x, height)
  }
  ctx.stroke()

  ctx.strokeStyle = palette.line
  ctx.beginPath()
  for (const r of rows) {
    const yb = Math.round(r.top + r.height) + 0.5
    ctx.moveTo(0, yb)
    ctx.lineTo(width, yb)
  }
  ctx.stroke()
}

function drawMarker(ctx: CanvasRenderingContext2D, b: EventBox, state: MarkerState, alpha: number): void {
  ctx.globalAlpha = alpha
  if (b.event.kind === 'span') drawSpan(ctx, b, state)
  else drawDot(ctx, b, state)
  ctx.globalAlpha = 1
}

function spanGradient(ctx: CanvasRenderingContext2D, b: EventBox, boost: number): CanvasGradient {
  const base = categoryColor(b.category)
  const g = ctx.createLinearGradient(0, b.y, 0, b.y + b.h)
  g.addColorStop(0, lighten(base, (b.tier === 'low' ? 0.06 : 0.2) + boost))
  g.addColorStop(1, boost > 0 ? lighten(base, boost) : base)
  return g
}

function drawSpan(ctx: CanvasRenderingContext2D, b: EventBox, state: MarkerState): void {
  const hollow = b.event.subject === 'person'
  const r = b.h / 2
  const boost = state === 'hover' ? 0.12 : state === 'selected' ? 0.08 : 0

  if (state === 'selected') {
    ctx.save()
    ctx.shadowColor = 'rgba(0, 0, 0, 0.55)'
    ctx.shadowBlur = 9
    ctx.shadowOffsetY = 2
  }
  ctx.beginPath()
  ctx.roundRect(b.x, b.y, b.w, b.h, r)
  if (hollow) {
    ctx.fillStyle = palette.surface
    ctx.fill()
    ctx.fillStyle = withAlpha(categoryColor(b.category), 0.16 + boost)
    ctx.fill()
    ctx.strokeStyle = categoryColor(b.category)
    ctx.lineWidth = 1.25
    ctx.stroke()
  } else {
    ctx.fillStyle = spanGradient(ctx, b, boost)
    ctx.fill()
  }
  if (state === 'selected') ctx.restore()

  // top sheen for depth
  if (!hollow) drawSheen(ctx, b, r)

  if (state === 'selected') {
    ctx.save()
    ctx.shadowColor = palette.accentGlow
    ctx.shadowBlur = 10
    ctx.lineWidth = 1.75
    ctx.strokeStyle = palette.accent
    ctx.beginPath()
    ctx.roundRect(b.x, b.y, b.w, b.h, r)
    ctx.stroke()
    ctx.restore()
  }

  const icon = spanIconLayout(b)
  if (icon.show) drawCategoryGlyph(ctx, b.category, icon.cx, icon.cy, icon.r, hollow ? categoryColor(b.category) : GLYPH_DARK, b.event.subject)
}

function drawSheen(ctx: CanvasRenderingContext2D, b: EventBox, r: number): void {
  ctx.save()
  ctx.beginPath()
  ctx.roundRect(b.x, b.y, b.w, b.h, r)
  ctx.clip()
  ctx.strokeStyle = withAlpha('#FFFFFF', 0.16)
  ctx.lineWidth = 1
  ctx.beginPath()
  ctx.moveTo(b.x + r, b.y + 0.75)
  ctx.lineTo(b.x + b.w - r, b.y + 0.75)
  ctx.stroke()
  ctx.restore()
}

function drawDot(ctx: CanvasRenderingContext2D, b: EventBox, state: MarkerState): void {
  const cx = b.x + b.w / 2
  const r = b.w / 2
  const base = categoryColor(b.category)

  if (state === 'selected') {
    ctx.save()
    ctx.shadowColor = palette.accentGlow
    ctx.shadowBlur = 10
    ctx.shadowOffsetY = 1
  }
  const g = ctx.createRadialGradient(cx - r * 0.4, b.centerY - r * 0.4, r * 0.2, cx, b.centerY, r)
  g.addColorStop(0, lighten(base, state === 'normal' ? 0.28 : 0.4))
  g.addColorStop(1, base)
  ctx.beginPath()
  ctx.arc(cx, b.centerY, r, 0, Math.PI * 2)
  ctx.fillStyle = g
  ctx.fill()
  if (state === 'selected') ctx.restore()

  ctx.lineWidth = 1.5
  ctx.strokeStyle = state === 'selected' ? palette.accent : palette.surface
  ctx.stroke()

  if (r >= 5) drawCategoryGlyph(ctx, b.category, cx, b.centerY, r * 0.6, GLYPH_DARK, b.event.subject)
}

const BADGE_R = 8

/**
 * The user's own mark, on the marker's top-left corner so it can't be mistaken
 * for the category glyph in the middle. A note without an emoji gets lines.
 */
function drawBadge(ctx: CanvasRenderingContext2D, width: number, b: EventBox, emoji: string | undefined, alpha: number): void {
  if (b.x + b.w < 0 || b.x > width) return
  // stays on screen with a span whose start is scrolled away
  const x = Math.max(b.x + 1, BADGE_R + 1)
  const y = b.y
  ctx.globalAlpha = alpha
  ctx.beginPath()
  ctx.arc(x, y, BADGE_R, 0, Math.PI * 2)
  ctx.fillStyle = palette.panel
  ctx.fill()
  ctx.lineWidth = 1
  ctx.strokeStyle = palette.accent
  ctx.stroke()
  if (emoji) {
    ctx.font = `10px ${FONT_FAMILY}` // fixed: it has to fit the badge
    ctx.textAlign = 'center'
    ctx.fillStyle = palette.ink
    ctx.fillText(emoji, x, y + 0.5)
    ctx.textAlign = 'left'
  } else {
    ctx.beginPath()
    for (const [dy, w] of [[-2.5, 3.5], [0, 3.5], [2.5, 1]]) {
      ctx.moveTo(x - 3.5, y + dy)
      ctx.lineTo(x + w, y + dy)
    }
    ctx.stroke()
  }
  ctx.globalAlpha = 1
}

interface Interval {
  lo: number
  hi: number
}

function drawLabels(
  ctx: CanvasRenderingContext2D,
  width: number,
  boxes: EventBox[],
  threshold: number,
  selectedId: string | null,
  hoveredId: string | null,
): void {
  // Labels collide per sub-row: each packed level has its own horizontal band.
  const bySubRow = new Map<string, EventBox[]>()
  for (const b of boxes) {
    const key = `${b.rowId}#${b.subRow}`
    const list = bySubRow.get(key)
    if (list) list.push(b)
    else bySubRow.set(key, [b])
  }

  for (const list of bySubRow.values()) {
    const ordered = [...list].sort((a, b) => {
      const ap = a.event.id === selectedId || a.event.id === hoveredId ? 1 : 0
      const bp = b.event.id === selectedId || b.event.id === hoveredId ? 1 : 0
      if (ap !== bp) return bp - ap
      return b.event.importance - a.event.importance
    })

    const placed: Interval[] = []
    for (const b of ordered) {
      const forced = b.event.id === selectedId || b.event.id === hoveredId
      const a = forced ? 1 : eventAlpha(b.event.importance, threshold)
      if (a <= 0.02) continue
      // low-importance labels collapse to icon/tick until zoomed in (or tapped)
      if (!forced && b.tier === 'low' && a < 0.985) continue

      ctx.font = font(TIER_LABEL_WEIGHT[b.tier], TIER_LABEL_SIZE[b.tier])
      const text = localize(b.event.title)
      const textW = ctx.measureText(text).width

      // Labels never flip or jump sides: they sit inside the bar (spans with
      // room) or to the marker's right, and overflow fades to transparent at
      // the shape/viewport edge. Hover or selection reveals the full text.
      const icon = spanIconLayout(b)
      const insideAvail = Math.min(b.x + b.w - 8, width - 4) - icon.labelStart
      const inside =
        b.event.kind === 'span' && (insideAvail >= textW + 2 || insideAvail >= MIN_FADE_ROOM)

      let labelX = inside ? icon.labelStart : b.x + b.w + 6
      const avail = inside ? insideAvail : width - 4 - labelX
      const clipped = textW > avail
      let drawnW = Math.min(textW, avail)

      if (forced) {
        // reveal the full title, shifted left only as far as the viewport needs
        labelX = Math.max(4, Math.min(labelX, width - textW - 6))
        drawnW = textW
      } else if (clipped && avail < MIN_FADE_ROOM) {
        continue
      }

      const interval: Interval = { lo: Math.min(labelX, b.x) - 4, hi: labelX + drawnW + 8 }
      if (!forced && overlaps(placed, interval)) continue
      placed.push(interval)

      const color = forced ? palette.accent : inside ? '#EFF4FA' : TIER_LABEL[b.tier]
      const fade = clipped && !forced
      ctx.globalAlpha = a
      ctx.lineWidth = 3
      ctx.lineJoin = 'round'
      ctx.strokeStyle = fade
        ? fadeGradient(ctx, LABEL_OUTLINE, LABEL_OUTLINE_CLEAR, labelX, avail)
        : LABEL_OUTLINE
      ctx.strokeText(text, labelX, b.centerY)
      ctx.fillStyle = fade ? fadeGradient(ctx, color, withAlpha(color, 0), labelX, avail) : color
      ctx.fillText(text, labelX, b.centerY)
      ctx.globalAlpha = 1
    }
  }
}

/**
 * Horizontal gradient that keeps a label solid until the last LABEL_FADE_W px
 * of its available room, then fades it to transparent. Glyph fragments past
 * the end render fully transparent, so no clip rect is needed.
 */
function fadeGradient(
  ctx: CanvasRenderingContext2D,
  solid: string,
  clear: string,
  labelX: number,
  avail: number,
): CanvasGradient {
  const g = ctx.createLinearGradient(
    labelX + Math.max(0, avail - LABEL_FADE_W),
    0,
    labelX + avail,
    0,
  )
  g.addColorStop(0, solid)
  g.addColorStop(1, clear)
  return g
}

function overlaps(placed: Interval[], next: Interval): boolean {
  for (const p of placed) {
    if (next.lo < p.hi && next.hi > p.lo) return true
  }
  return false
}

function drawAxis(ctx: CanvasRenderingContext2D, width: number, ppy: number, panX: number): void {
  ctx.fillStyle = palette.panel
  ctx.fillRect(0, 0, width, AXIS_HEIGHT)
  ctx.strokeStyle = palette.line2
  ctx.lineWidth = 1
  ctx.beginPath()
  ctx.moveTo(0, AXIS_HEIGHT + 0.5)
  ctx.lineTo(width, AXIS_HEIGHT + 0.5)
  ctx.stroke()

  const major = niceStep(ppy, 64 * canvasTextScale())
  const minor = pickMinor(major, ppy)
  const yStart = Math.floor(xToYear(0, ppy, panX))
  const yEnd = Math.ceil(xToYear(width, ppy, panX))

  if (minor > 0) {
    ctx.strokeStyle = palette.line2
    ctx.globalAlpha = 0.7
    ctx.beginPath()
    for (let y = Math.ceil(yStart / minor) * minor; y <= yEnd; y += minor) {
      const x = Math.round(yearToX(y, ppy, panX)) + 0.5
      ctx.moveTo(x, AXIS_HEIGHT - 5)
      ctx.lineTo(x, AXIS_HEIGHT)
    }
    ctx.stroke()
    ctx.globalAlpha = 1
  }

  ctx.font = font(600, 11)
  ctx.fillStyle = palette.inkMuted
  ctx.strokeStyle = palette.inkMuted
  ctx.textAlign = 'center'
  for (let y = Math.ceil(yStart / major) * major; y <= yEnd; y += major) {
    const x = yearToX(y, ppy, panX)
    ctx.beginPath()
    ctx.moveTo(Math.round(x) + 0.5, AXIS_HEIGHT - 9)
    ctx.lineTo(Math.round(x) + 0.5, AXIS_HEIGHT)
    ctx.stroke()
    ctx.fillText(formatYear(y), x, AXIS_HEIGHT / 2)
  }
  ctx.textAlign = 'left'
}
