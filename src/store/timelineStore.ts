import { create } from 'zustand'
import type { Lane, Timeline } from '../types/timeline'
import { clampPpy, DEFAULT_PPY, fitView } from '../lib/scale'
import { childrenOf, visibleLanes } from '../lib/lanes'
import { t } from '../i18n'
import { demo1848 } from '../data/demo1848'
import type { Annotation, Annotations } from '../types/annotations'
import type { Envelope } from '../lib/schema'

interface TimelineState {
  doc: Timeline
  /** personal emoji/notes by event id; may outlive a removed event so undo restores them */
  annotations: Annotations
  /** false until the saved timeline has been read from storage */
  hydrated: boolean
  /** pixels per year (horizontal zoom) */
  ppy: number
  /** horizontal pan offset in content pixels */
  panX: number
  /** current canvas content width in CSS px */
  viewportWidth: number
  /** height of the timeline view area; lane rows stretch to fill it */
  viewportHeight: number
  /** true once the user pans/zooms; suspends auto-fit on resize */
  userTouched: boolean
  /** lanes whose rows are replaced by their children's rows */
  expandedLaneIds: string[]
  selectedId: string | null
  hoveredId: string | null

  /** Replace document and view, from storage or an imported file. */
  hydrate: (saved: Envelope) => void
  setView: (ppy: number, panX: number) => void
  setPanX: (panX: number) => void
  markTouched: () => void
  setViewport: (width: number) => void
  setViewportHeight: (height: number) => void
  select: (id: string | null) => void
  setHovered: (id: string | null) => void

  // lane editing
  expandLane: (id: string) => void
  collapseLane: (id: string) => void
  reorderLanes: (from: number, to: number) => void
  addLane: (parentId?: string) => string
  renameLane: (id: string, title: string) => void
  setDoc: (doc: Timeline) => void
  /** Change one part of an event's mark; clearing both parts removes it. */
  annotate: (eventId: string, change: Pick<Partial<Annotation>, 'emoji' | 'note'>) => void
}

export const useTimelineStore = create<TimelineState>((set) => ({
  doc: demo1848,
  annotations: {},
  hydrated: false,
  ppy: DEFAULT_PPY,
  panX: 0,
  viewportWidth: 0,
  viewportHeight: 0,
  userTouched: false,
  expandedLaneIds: [],
  selectedId: null,
  hoveredId: null,

  hydrate: ({ doc, view, annotations }) =>
    set((s) => {
      // An untouched view re-fits to this screen; a touched one is restored exactly.
      const fitted = !view.userTouched && s.viewportWidth > 0 ? fitView(s.viewportWidth, doc) : view
      return {
        doc,
        annotations: Object.fromEntries(annotations.map((a) => [a.eventId, a])),
        ppy: fitted.ppy,
        panX: fitted.panX,
        expandedLaneIds: view.expandedLaneIds,
        userTouched: view.userTouched,
        selectedId: null,
        hoveredId: null,
      }
    }),

  setView: (ppy, panX) => set({ ppy: clampPpy(ppy), panX }),
  setPanX: (panX) => set({ panX }),
  markTouched: () => set((s) => (s.userTouched ? s : { userTouched: true })),

  setViewport: (width) =>
    set((s) => {
      if (width <= 0 || s.userTouched) return { viewportWidth: width }
      const v = fitView(width, s.doc)
      return { viewportWidth: width, ppy: v.ppy, panX: v.panX }
    }),

  setViewportHeight: (height) =>
    set((s) => (s.viewportHeight === height ? s : { viewportHeight: height })),

  select: (selectedId) => set({ selectedId }),
  setHovered: (hoveredId) => set((s) => (s.hoveredId === hoveredId ? s : { hoveredId })),

  expandLane: (id) =>
    set((s) =>
      s.expandedLaneIds.includes(id) ? s : { expandedLaneIds: [...s.expandedLaneIds, id] },
    ),

  collapseLane: (id) =>
    set((s) => ({ expandedLaneIds: s.expandedLaneIds.filter((x) => x !== id) })),

  // `from`/`to` index the visible rows; reordering stays within a sibling group.
  reorderLanes: (from, to) =>
    set((s) => {
      const visible = visibleLanes(s.doc, s.expandedLaneIds)
      if (from < 0 || from >= visible.length || to < 0 || to >= visible.length || from === to) {
        return s
      }
      if (visible[from].own || visible[to].own) return s
      const a = visible[from].lane
      const b = visible[to].lane
      if (a.parentId !== b.parentId) return s
      const sibs = childrenOf(s.doc, a.parentId)
      const sibFrom = sibs.findIndex((l) => l.id === a.id)
      const sibTo = sibs.findIndex((l) => l.id === b.id)
      const [moved] = sibs.splice(sibFrom, 1)
      sibs.splice(sibTo, 0, moved)
      const orderOf = new Map(sibs.map((l, i) => [l.id, i]))
      return {
        doc: {
          ...s.doc,
          lanes: s.doc.lanes.map((l) =>
            orderOf.has(l.id) ? { ...l, order: orderOf.get(l.id)! } : l,
          ),
        },
      }
    }),

  addLane: (parentId) => {
    const id = `lane_${crypto.randomUUID().slice(0, 8)}`
    set((s) => {
      const parent = parentId ? s.doc.lanes.find((l) => l.id === parentId) : undefined
      const order = childrenOf(s.doc, parent?.id ?? null).reduce((m, l) => Math.max(m, l.order), -1) + 1
      const lane: Lane = {
        id,
        kind: parent?.kind ?? 'region',
        title: parent ? t('newSubLane') : t('newLane'),
        order,
        parentId: parent?.id ?? null,
      }
      return { doc: { ...s.doc, lanes: [...s.doc.lanes, lane] } }
    })
    return id
  },

  renameLane: (id, title) =>
    set((s) => ({
      doc: { ...s.doc, lanes: s.doc.lanes.map((l) => (l.id === id ? { ...l, title } : l)) },
    })),

  annotate: (eventId, change) =>
    set((s) => {
      const { [eventId]: old, ...rest } = s.annotations
      const next = { ...(old ?? { eventId, createdAt: new Date().toISOString() }), ...change }
      return { annotations: next.emoji || next.note ? { ...rest, [eventId]: next } : rest }
    }),

  // Dropping lanes or events must not leave the view pointing at them.
  setDoc: (doc) =>
    set((s) => {
      const laneIds = new Set(doc.lanes.map((l) => l.id))
      const alive = (id: string | null) => (doc.events.some((e) => e.id === id) ? id : null)
      return {
        doc,
        expandedLaneIds: s.expandedLaneIds.filter((id) => laneIds.has(id)),
        selectedId: alive(s.selectedId),
        hoveredId: alive(s.hoveredId),
      }
    }),
}))
