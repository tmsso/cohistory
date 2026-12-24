import { useRef, useState } from 'react'
import type { PointerEvent as ReactPointerEvent } from 'react'
import { useTimelineStore } from '../store/timelineStore'
import { useUiStore } from '../store/uiStore'
import { t } from '../i18n'
import { AXIS_HEIGHT, HEADER_WIDTH, type LaneRow } from '../render/geometry'

const LONG_PRESS_MS = 220
const CANCEL_MOVE = 10
/** Width of the vertical group rail that expanded parents get: a 44px touch target plus border. */
const RAIL_W = 45

interface DragState {
  id: string
  from: number
  grabDy: number
  top: number // current top within the rows region (px)
  target: number
}

/** Consecutive child rows of one expanded parent. */
interface GroupSegment {
  parentId: string
  start: number
  end: number // inclusive
}

function groupSegments(rows: LaneRow[]): GroupSegment[] {
  const out: GroupSegment[] = []
  for (let i = 0; i < rows.length; i++) {
    const pid = rows[i].own ? rows[i].lane.id : rows[i].lane.parentId
    if (rows[i].depth === 0 || pid == null) continue
    const last = out.at(-1)
    if (last && last.parentId === pid && last.end === i - 1) last.end = i
    else out.push({ parentId: pid, start: i, end: i })
  }
  return out
}

/** Sticky lane headers with drill-down, drag-to-reorder, rename, and remove. */
export function LaneHeaders({ rows }: { rows: LaneRow[] }) {
  const lanes = useTimelineStore((s) => s.doc.lanes)
  const reorderLanes = useTimelineStore((s) => s.reorderLanes)
  const renameLane = useTimelineStore((s) => s.renameLane)
  const openLaneSheet = useUiStore((s) => s.openLaneSheet)
  const editing = useUiStore((s) => s.editingLaneId)
  const setEditing = useUiStore((s) => s.editLaneTitle)
  const addLane = useTimelineStore((s) => s.addLane)
  const expandLane = useTimelineStore((s) => s.expandLane)
  const collapseLane = useTimelineStore((s) => s.collapseLane)

  const rowsRef = useRef<HTMLDivElement>(null)
  const [drag, setDrag] = useState<DragState | null>(null)
  const pressTimer = useRef<number | null>(null)
  const pressStart = useRef<{ x: number; y: number } | null>(null)

  const rowsTop = () => rowsRef.current?.getBoundingClientRect().top ?? 0
  const localTop = (i: number) => rows[i].top - AXIS_HEIGHT
  const hasKids = (laneId: string) => lanes.some((l) => l.parentId === laneId)
  const laneTitle = (laneId: string) => lanes.find((l) => l.id === laneId)?.title ?? ''

  const segments = groupSegments(rows)
  const lastRow = rows.at(-1)
  const rowsHeight = lastRow ? lastRow.top + lastRow.height - AXIS_HEIGHT : 0

  const begin = (from: number, id: string, clientY: number) => {
    const top = localTop(from)
    setDrag({ id, from, grabDy: clientY - rowsTop() - top, top, target: from })
  }

  const clearPress = () => {
    if (pressTimer.current != null) clearTimeout(pressTimer.current)
    pressTimer.current = null
    pressStart.current = null
  }

  const onRowPointerDown = (
    e: ReactPointerEvent<HTMLDivElement>,
    from: number,
    id: string,
  ) => {
    if (editing || rows[from].own) return
    const target = e.target as HTMLElement
    const fromHandle = !!target.closest('[data-handle]')
    e.currentTarget.setPointerCapture(e.pointerId)
    if (fromHandle) {
      begin(from, id, e.clientY)
      return
    }
    // long-press elsewhere on the row
    pressStart.current = { x: e.clientX, y: e.clientY }
    pressTimer.current = window.setTimeout(() => begin(from, id, e.clientY), LONG_PRESS_MS)
  }

  const onRowPointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (!drag) {
      if (pressStart.current) {
        const moved =
          Math.abs(e.clientX - pressStart.current.x) + Math.abs(e.clientY - pressStart.current.y)
        if (moved > CANCEL_MOVE) clearPress()
      }
      return
    }
    const top = e.clientY - rowsTop() - drag.grabDy
    const centerY = top + rows[drag.from].height / 2
    // reordering stays within the dragged lane's sibling group
    const pid = rows[drag.from].lane.parentId
    let target = drag.from
    let best = Infinity
    for (let i = 0; i < rows.length; i++) {
      if (rows[i].own || rows[i].lane.parentId !== pid) continue
      const d = Math.abs(rows[i].top - AXIS_HEIGHT + rows[i].height / 2 - centerY)
      if (d < best) {
        best = d
        target = i
      }
    }
    setDrag({ ...drag, top, target })
  }

  // The row captures the pointer for dragging, which also redirects click events
  // away from the title button, so a plain tap is recognised here instead.
  const onRowPointerUp = (laneId: string) => {
    const tapped = pressStart.current !== null
    clearPress()
    if (drag) {
      reorderLanes(drag.from, drag.target)
      setDrag(null)
    } else if (tapped) {
      openLaneSheet(laneId)
    }
  }
  const onRowPointerCancel = () => {
    clearPress()
    setDrag(null)
  }

  const startAdd = (parentId?: string) => {
    const id = addLane(parentId)
    setEditing(id)
  }

  return (
    <div
      className="relative shrink-0 border-r border-line bg-headercol"
      style={{ width: HEADER_WIDTH }}
    >
      <div style={{ height: AXIS_HEIGHT }} className="sticky top-0 z-20 border-b border-line bg-panel" />

      <div ref={rowsRef} className="relative" style={{ height: rowsHeight }}>
        {rows.map((row, i) => {
          const lane = row.lane
          const isDragging = drag?.id === lane.id
          const expandable = !row.own && row.depth === 0 && hasKids(lane.id)
          return (
            <div
              key={row.own ? `${lane.id}:own` : lane.id}
              data-testid="lane-header"
              data-lane-id={lane.id}
              data-depth={row.depth}
              style={{
                top: localTop(i),
                height: row.height,
                touchAction: 'none',
                paddingLeft: row.depth * RAIL_W,
              }}
              className={`group absolute inset-x-0 flex items-stretch overflow-hidden border-b border-line ${
                isDragging ? 'opacity-30' : ''
              }`}
              onPointerDown={(e) => onRowPointerDown(e, i, lane.id)}
              onPointerMove={onRowPointerMove}
              onPointerUp={() => onRowPointerUp(lane.id)}
              onPointerCancel={onRowPointerCancel}
            >
              <span
                data-handle
                aria-hidden
                className={`flex cursor-grab touch-none select-none items-center px-2 text-ink-faint active:cursor-grabbing ${
                  row.depth > 0 ? 'w-2 overflow-hidden px-0 opacity-0' : ''
                }`}
              >
                ⠿
              </span>
              {editing === lane.id ? (
                <input
                  autoFocus
                  defaultValue={lane.title}
                  onFocus={(e) => e.target.select()}
                  onPointerDown={(e) => e.stopPropagation()}
                  onBlur={(e) => {
                    renameLane(lane.id, e.target.value.trim() || lane.title)
                    setEditing(null)
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') (e.target as HTMLInputElement).blur()
                    if (e.key === 'Escape') setEditing(null)
                  }}
                  className="my-auto min-w-0 flex-1 rounded border border-line2 bg-surface px-1 py-0.5 text-[0.8125rem] text-ink outline-none"
                />
              ) : (
                <button
                  type="button"
                  aria-label={t('laneOptionsFor', { title: lane.title })}
                  // keyboard activation only; taps are handled on pointer up
                  onClick={(e) => e.detail === 0 && openLaneSheet(lane.id)}
                  className="min-w-0 flex-1 text-left text-[0.8125rem] font-semibold leading-[1.15] text-ink"
                >
                  <span data-testid="lane-title" className="line-clamp-2 hyphens-auto wrap-anywhere">
                    {row.own ? t('ownEvents') : lane.title}
                  </span>
                </button>
              )}
              {expandable ? (
                <button
                  type="button"
                  aria-label={t('expandLane', { title: lane.title })}
                  onPointerDown={(e) => e.stopPropagation()}
                  onClick={() => expandLane(lane.id)}
                  className="-ml-3 flex w-11 shrink-0 items-center justify-end pr-2.5 text-[0.75rem] text-ink-muted transition-colors hover:text-ink"
                >
                  ▸
                </button>
              ) : (
                <span
                  aria-hidden
                  className="pointer-events-none flex shrink-0 [[data-depth='1']_&]:hidden items-center px-2.5 text-sm leading-none text-ink-faint"
                >
                  ⋮
                </span>
              )}
            </div>
          )
        })}

        {/* Group rails: one per expanded parent, spanning its child rows.
            Tap the rail to collapse; the + at its foot adds a sub-lane. */}
        {segments.map((seg) => {
          const top = localTop(seg.start)
          const height = rows[seg.end].top + rows[seg.end].height - rows[seg.start].top
          return (
            <div
              key={seg.parentId}
              className="absolute left-0 z-10 flex flex-col border-b border-r border-line bg-panel"
              style={{ top, height, width: RAIL_W }}
            >
              <button
                type="button"
                aria-label={t('collapseLane', { title: laneTitle(seg.parentId) })}
                onPointerDown={(e) => e.stopPropagation()}
                onClick={() => collapseLane(seg.parentId)}
                className="flex min-h-0 flex-1 flex-col items-center gap-1 overflow-hidden pt-1.5 text-accent transition-colors hover:bg-line/40"
              >
                <span className="text-[0.625rem] leading-none">▾</span>
                <span
                  className="text-[0.6875rem] font-semibold uppercase tracking-[0.08em] text-ink-muted"
                  style={{ writingMode: 'vertical-rl' }}
                >
                  {laneTitle(seg.parentId)}
                </span>
              </button>
              {height >= 88 && <button
                type="button"
                aria-label={t('addSubLaneTo', { title: laneTitle(seg.parentId) })}
                onPointerDown={(e) => e.stopPropagation()}
                onClick={() => startAdd(seg.parentId)}
                className="flex h-11 shrink-0 items-center justify-center border-t border-line text-lg leading-none text-ink-faint transition-colors hover:bg-line/40 hover:text-ink"
              >
                +
              </button>}
            </div>
          )
        })}

        {drag && (
          <>
            <div
              className="pointer-events-none absolute inset-x-1 z-10 h-0.5 rounded bg-accent"
              style={{ top: localTop(drag.target) - 1 }}
            />
            <div
              className="pointer-events-none absolute inset-x-1 z-20 flex items-center gap-1.5 rounded-lg border border-accent/70 bg-panel px-2 shadow-2xl"
              style={{
                height: rows[drag.from].height - 6,
                top: drag.top + 3,
              }}
            >
              <span className="text-ink-faint">⠿</span>
              <span className="line-clamp-2 text-[0.8125rem] font-semibold leading-[1.15] text-ink">
                {rows.find((r) => r.lane.id === drag.id)?.lane.title}
              </span>
            </div>
          </>
        )}
      </div>

      <button
        type="button"
        onClick={() => startAdd()}
        className="flex h-11 w-full items-center gap-1.5 border-b border-line px-3 text-[0.75rem] font-medium text-ink-muted transition-colors hover:bg-line/40 hover:text-ink"
      >
        <span className="text-base leading-none">+</span> {t('addLane')}
      </button>
      <button
        type="button"
        onClick={() => useUiStore.getState().openSheet('import')}
        className="flex h-11 w-full items-center gap-1.5 whitespace-nowrap border-b border-line px-3 text-[0.75rem] font-medium text-ink-muted transition-colors hover:bg-line/40 hover:text-ink"
      >
        <span aria-hidden className="text-base leading-none">⌕</span> {t('importLaneShort')}
      </button>
    </div>
  )
}
