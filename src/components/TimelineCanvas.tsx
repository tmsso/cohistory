import { useCallback, useEffect, useLayoutEffect, useRef } from 'react'
import type { PointerEvent as ReactPointerEvent } from 'react'
import { useTimelineStore } from '../store/timelineStore'
import { useUiStore } from '../store/uiStore'
import { canvasRole, isHidden, usePlayStore } from '../store/playStore'
import { useSettings } from '../store/settingsStore'
import { AXIS_HEIGHT, computeEventBoxes, hitTest, type LaneRow } from '../render/geometry'
import { cancelTween, zoomAround } from '../store/viewTween'
import { drawAxisLayer, drawTimeline } from '../render/draw'
import { BASE_YEAR, clampZoom, visibilityThreshold, xToYear, yearToX } from '../lib/scale'

const DRAG_THRESHOLD = 4
const DOUBLE_TAP_MS = 280
/** How close to the year cursor a press must be to grab it. */
const CURSOR_GRAB = 22

const store = useTimelineStore

export function TimelineCanvas({ rows }: { rows: LaneRow[] }) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const axisRef = useRef<HTMLCanvasElement>(null)
  const sizeRef = useRef({ width: 0, height: 0 })
  const pointers = useRef(new Map<number, { x: number; y: number }>())
  const dragRef = useRef<{ startX: number; startPan: number; moved: boolean } | null>(null)
  const pinchRef = useRef<{ startDist: number; startPpy: number; anchorYear: number } | null>(null)
  /** true while the compare-year cursor is being dragged */
  const scrubbing = useRef(false)
  const lastTap = useRef({ t: 0, x: 0, y: 0, comparing: false })

  const doc = store((s) => s.doc)
  const ppy = store((s) => s.ppy)
  const panX = store((s) => s.panX)
  const selectedId = store((s) => s.selectedId)
  const hoveredId = store((s) => s.hoveredId)
  const annotations = store((s) => s.annotations)
  const textScale = useSettings((s) => s.textScale)
  const locale = useSettings((s) => s.locale)
  const compareYear = useUiStore((s) => s.compareYear)
  const question = usePlayStore((s) => s.questions[s.round])
  const answer = usePlayStore((s) => s.answer)

  // The last tap of one question and the first of the next are not a double tap.
  useEffect(() => {
    lastTap.current.t = 0
  }, [question, answer])

  // Pointer handlers and draw() read the newest rows without being re-created.
  const rowsRef = useRef(rows)
  useLayoutEffect(() => {
    rowsRef.current = rows
  }, [rows])

  const draw = useCallback(() => {
    const ctx = canvasRef.current?.getContext('2d')
    if (!ctx) return
    const s = store.getState()
    const rows = rowsRef.current
    const boxes = computeEventBoxes(s.doc, rows, s.ppy, s.panX).filter((b) => !isHidden(b.event))
    const { compareYear } = useUiStore.getState()
    drawTimeline(ctx, sizeRef.current, s.ppy, s.panX, rows, boxes, s.selectedId, s.hoveredId, compareYear, s.annotations)
    const axis = axisRef.current?.getContext('2d')
    if (axis) drawAxisLayer(axis, sizeRef.current.width, s.ppy, s.panX, compareYear)
  }, [])

  // Size to parent in device pixels; the store auto-fits until the user takes control.
  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas?.parentElement) return
    const parent = canvas.parentElement
    const ro = new ResizeObserver(() => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2)
      const w = parent.clientWidth
      const h = parent.clientHeight
      sizeRef.current = { width: w, height: h }
      const resize = (c: HTMLCanvasElement | null, height: number) => {
        if (!c) return
        c.width = Math.round(w * dpr)
        c.height = Math.round(height * dpr)
        c.style.width = `${w}px`
        c.style.height = `${height}px`
        c.getContext('2d')?.setTransform(dpr, 0, 0, dpr, 0, 0)
      }
      resize(canvas, h)
      resize(axisRef.current, AXIS_HEIGHT + 1)
      store.getState().setViewport(w)
      draw()
    })
    ro.observe(parent)
    return () => ro.disconnect()
  }, [draw])

  // Redraw on state change and once webfonts are ready.
  useEffect(() => {
    draw()
  }, [doc, ppy, panX, rows, selectedId, hoveredId, compareYear, annotations, textScale, locale, question, answer, draw])
  useEffect(() => {
    let alive = true
    document.fonts.ready.then(() => {
      if (alive) draw()
    })
    return () => {
      alive = false
    }
  }, [draw])

  // wheel zoom (ctrl/trackpad-pinch) / horizontal pan
  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const onWheel = (e: WheelEvent) => {
      e.preventDefault()
      cancelTween()
      const rect = canvas.getBoundingClientRect()
      const s = store.getState()
      s.markTouched()
      if (e.ctrlKey) {
        const x = e.clientX - rect.left
        const year = xToYear(x, s.ppy, s.panX)
        const ppyNext = clampZoom(s.ppy * Math.exp(-e.deltaY * 0.01), s.viewportWidth, s.doc)
        s.setView(ppyNext, (year - BASE_YEAR) * ppyNext - x)
      } else {
        const dx = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY
        s.setPanX(s.panX + dx)
      }
    }
    canvas.addEventListener('wheel', onWheel, { passive: false })
    return () => canvas.removeEventListener('wheel', onWheel)
  }, [])

  const rect = () => canvasRef.current?.getBoundingClientRect()
  const toCanvas = (clientX: number, clientY: number) => {
    const r = rect()
    return { x: clientX - (r?.left ?? 0), y: clientY - (r?.top ?? 0) }
  }

  /** Whether a press is on the year axis, which covers whatever lane is scrolled beneath it. */
  const onAxis = (clientY: number) => clientY < (axisRef.current?.getBoundingClientRect().bottom ?? 0)

  /** Put the compare cursor on the year under a canvas x position. */
  const scrubTo = (x: number) => {
    const s = store.getState()
    const year = Math.floor(xToYear(x, s.ppy, s.panX))
    if (useUiStore.getState().compareYear !== year) useUiStore.getState().setCompareYear(year)
  }

  const onPointerDown = useCallback((e: ReactPointerEvent<HTMLCanvasElement>) => {
    canvasRef.current?.setPointerCapture(e.pointerId)
    cancelTween()
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY })
    const n = pointers.current.size
    const { compareYear } = useUiStore.getState()
    if (n === 1 && compareYear !== null && canvasRole() !== 'locked') {
      const p = toCanvas(e.clientX, e.clientY)
      const s = store.getState()
      const cursorX = yearToX(compareYear + 0.5, s.ppy, s.panX)
      if (onAxis(e.clientY) || Math.abs(p.x - cursorX) <= CURSOR_GRAB) {
        scrubbing.current = true
        s.select(null)
        scrubTo(p.x)
        return
      }
    }
    scrubbing.current = false // a second finger turns a scrub into a pinch
    if (n === 1) {
      dragRef.current = { startX: e.clientX, startPan: store.getState().panX, moved: false }
    } else if (n === 2) {
      dragRef.current = null
      const [a, b] = [...pointers.current.values()]
      const midX = toCanvas((a.x + b.x) / 2, 0).x
      const s = store.getState()
      pinchRef.current = {
        startDist: Math.hypot(a.x - b.x, a.y - b.y),
        startPpy: s.ppy,
        anchorYear: xToYear(midX, s.ppy, s.panX),
      }
    }
  }, [])

  const onPointerMove = useCallback((e: ReactPointerEvent<HTMLCanvasElement>) => {
    if (pointers.current.has(e.pointerId)) {
      pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY })
    }
    const n = pointers.current.size

    if (scrubbing.current) {
      scrubTo(toCanvas(e.clientX, 0).x)
      return
    }

    if (n >= 2 && pinchRef.current) {
      const [a, b] = [...pointers.current.values()]
      const dist = Math.hypot(a.x - b.x, a.y - b.y)
      const midX = toCanvas((a.x + b.x) / 2, 0).x
      const { startDist, startPpy, anchorYear } = pinchRef.current
      const s = store.getState()
      const next = clampZoom(startPpy * (dist / startDist), s.viewportWidth, s.doc)
      s.markTouched()
      s.setView(next, (anchorYear - BASE_YEAR) * next - midX)
      return
    }

    if (n === 1 && dragRef.current) {
      const d = dragRef.current
      const dx = e.clientX - d.startX
      const s = store.getState()
      if (Math.abs(dx) > DRAG_THRESHOLD) {
        d.moved = true
        s.markTouched()
      }
      s.setPanX(d.startPan - dx)
      return
    }

    if (n === 0 && e.pointerType === 'mouse' && canvasRole() === 'explore') {
      const p = toCanvas(e.clientX, e.clientY)
      const s = store.getState()
      const boxes = computeEventBoxes(s.doc, rowsRef.current, s.ppy, s.panX)
      const hit = onAxis(e.clientY) ? null : hitTest(boxes, p.x, p.y, visibilityThreshold(s.ppy))
      s.setHovered(hit ? hit.event.id : null)
    }
  }, [])

  const onPointerUp = useCallback(
    (e: ReactPointerEvent<HTMLCanvasElement>) => {
      const wasDrag = dragRef.current
      pointers.current.delete(e.pointerId)
      canvasRef.current?.releasePointerCapture(e.pointerId)
      const remaining = pointers.current.size
      if (scrubbing.current) {
        scrubbing.current = false
        return
      }

      if (pinchRef.current && remaining < 2) {
        pinchRef.current = null
        if (remaining === 1) {
          const [p] = [...pointers.current.values()]
          dragRef.current = { startX: p.x, startPan: store.getState().panX, moved: true }
        }
        return
      }

      if (wasDrag && remaining === 0) {
        dragRef.current = null
        if (wasDrag.moved) return
        const p = toCanvas(e.clientX, e.clientY)
        const now = performance.now()
        const lt = lastTap.current
        const comparing = useUiStore.getState().compareYear !== null
        // Taps before and after switching modes mean different things: not a double tap.
        const sameSpot = Math.hypot(p.x - lt.x, p.y - lt.y) < 28 && lt.comparing === comparing
        if (now - lt.t < DOUBLE_TAP_MS && sameSpot) {
          lastTap.current = { t: 0, x: 0, y: 0, comparing }
          zoomAround(1.9, p.x)
          return
        }
        lastTap.current = { t: now, x: p.x, y: p.y, comparing }
        if (canvasRole() === 'locked') return
        const s = store.getState()
        if (comparing) {
          s.select(null)
          scrubTo(p.x)
          return
        }
        const boxes = computeEventBoxes(s.doc, rowsRef.current, s.ppy, s.panX)
        const hit = onAxis(e.clientY) ? null : hitTest(boxes, p.x, p.y, visibilityThreshold(s.ppy))
        s.select(hit ? hit.event.id : null)
      }
    },
    [],
  )

  return (
    <>
      {/* Zero-height sticky wrapper: the axis floats over the top without taking space.
          Touches pass through to the canvas below, which knows about the axis (onAxis). */}
      <div className="pointer-events-none sticky top-0 z-10 h-0">
        <canvas ref={axisRef} aria-hidden className="block" />
      </div>
      <canvas
        ref={canvasRef}
        data-testid="timeline-canvas"
        className="block h-full w-full cursor-grab touch-none select-none active:cursor-grabbing"
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
        onPointerLeave={() => canvasRole() === 'explore' && store.getState().setHovered(null)}
      />
    </>
  )
}
