import { create } from 'zustand'
import {
  ORDER_POINTS, orderOf, pairQuestions, sameEvent, scoreYear, startYear, yearQuestions,
  type Order, type Pair,
} from '../lib/play'
import { dataExtent } from '../lib/scale'
import type { TimelineEvent } from '../types/timeline'
import { useTimelineStore } from './timelineStore'
import { useUiStore } from './uiStore'
import { animateFit, cancelTween, revealEvent } from './viewTween'

// Play mode: a separate state of the app, not a layer over exploring. Entering
// remembers the view and leaving puts it back; the saved timeline never sees a game.

const KEY = 'cohistory:play'

type ViewBefore = Pick<
  ReturnType<typeof useTimelineStore.getState>,
  'ppy' | 'panX' | 'expandedLaneIds' | 'userTouched' | 'selectedId'
>
export type Question = { game: 'year'; event: TimelineEvent } | { game: 'order'; pair: Pair }
export type Answer =
  | ({ game: 'year' } & ReturnType<typeof scoreYear>)
  | { game: 'order'; chosen: Order; right: Order; points: number }
export type GameId = Question['game']

interface Records {
  year: number
  order: number
  trophies: number
}

interface PlayState {
  /** the exploring view to return to; null when not playing */
  before: ViewBefore | null
  compareBefore: number | null
  questions: Question[]
  round: number
  answer: Answer | null
  score: number
  /** set after the last round */
  finished: { game: GameId; newBest: boolean } | null
  records: Records
  enter: () => void
  exit: () => void
  start: (game: GameId) => void
  guessYear: () => void
  guessOrder: (chosen: Order) => void
  next: () => void
}

function loadRecords(): Records {
  let raw: Partial<Records> | null = null
  try {
    raw = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Partial<Records> | null
  } catch {
    // blocked or damaged storage: start from zero
  }
  const n = (v: unknown) => (typeof v === 'number' && v > 0 ? v : 0)
  return { year: n(raw?.year), order: n(raw?.order), trophies: n(raw?.trophies) }
}
function saveRecords(records: Records): Records {
  try {
    localStorage.setItem(KEY, JSON.stringify(records))
  } catch {
    // records last until the tab closes
  }
  return records
}

const IDLE = { questions: [], round: 0, answer: null, score: 0, finished: null }

export const usePlayStore = create<PlayState>((set, get) => {
  /** Show the board for a question: everything fits, nothing is given away. */
  const present = (question: Question | undefined) => {
    const timeline = useTimelineStore.getState()
    timeline.select(null)
    timeline.setHovered(null)
    animateFit()
    const extent = dataExtent(timeline.doc)
    // Start at the edge: in the middle, the untouched marker is too often right.
    const edge = extent ? Math.floor(extent.min) : null
    useUiStore.getState().setCompareYear(question?.game === 'year' ? edge : null)
  }
  const question = () => get().questions[get().round]

  return {
    ...IDLE,
    before: null,
    compareBefore: null,
    records: loadRecords(),

    enter: () => {
      const { ppy, panX, expandedLaneIds, userTouched, selectedId } = useTimelineStore.getState()
      const ui = useUiStore.getState()
      cancelTween()
      set({ ...IDLE, before: { ppy, panX, expandedLaneIds, userTouched, selectedId }, compareBefore: ui.compareYear })
      ui.closeSheet()
      ui.dismissToast() // its Undo would change the timeline in the middle of a game
      present(undefined)
    },
    exit: () => {
      const { before, compareBefore } = get()
      if (!before) return
      cancelTween()
      useTimelineStore.setState({ ...before, hoveredId: null })
      useUiStore.getState().setCompareYear(compareBefore)
      set({ ...IDLE, before: null, compareBefore: null })
    },

    start: (game) => {
      const { doc } = useTimelineStore.getState()
      const questions: Question[] =
        game === 'year'
          ? yearQuestions(doc, Math.random).map((event) => ({ game, event }))
          : pairQuestions(doc, Math.random).map((pair) => ({ game, pair }))
      if (questions.length === 0) return
      set({ ...IDLE, questions })
      present(questions[0])
    },

    guessYear: () => {
      const q = question()
      const guess = useUiStore.getState().compareYear
      if (q?.game !== 'year' || get().answer || guess === null) return
      const result = scoreYear(guess, startYear(q.event))
      set((s) => ({
        answer: { game: 'year', ...result },
        score: s.score + result.points,
        records:
          result.closeness === 'exact'
            ? saveRecords({ ...s.records, trophies: s.records.trophies + 1 })
            : s.records,
      }))
      revealEvent(q.event)
    },
    guessOrder: (chosen) => {
      const q = question()
      if (q?.game !== 'order' || get().answer) return
      const right = orderOf(q.pair)
      const points = chosen === right ? ORDER_POINTS : 0
      set((s) => ({ answer: { game: 'order', chosen, right, points }, score: s.score + points }))
      useTimelineStore.getState().setHovered(q.pair[1].id) // both light up
      revealEvent(q.pair[0])
    },

    next: () => {
      const { round, questions, score, records } = get()
      const game = questions[round]?.game
      if (!get().answer || !game) return
      if (round + 1 < questions.length) {
        set({ round: round + 1, answer: null })
        present(questions[round + 1])
        return
      }
      const newBest = score > records[game]
      set({
        ...IDLE,
        score,
        finished: { game, newBest },
        records: newBest ? saveRecords({ ...records, [game]: score }) : records,
      })
      present(undefined)
    },
  }
})

/** Events that would give the answer away, including copies of them on other lanes. */
export function isHidden(event: TimelineEvent): boolean {
  const { questions, round, answer } = usePlayStore.getState()
  const q = questions[round]
  if (!q || answer) return false
  return q.game === 'year' ? sameEvent(q.event, event) : q.pair.some((e) => sameEvent(e, event))
}

/** While playing, taps on the timeline only ever place the year being guessed. */
export function canvasRole(): 'explore' | 'guess' | 'locked' {
  const { before, questions, round, answer } = usePlayStore.getState()
  if (!before) return 'explore'
  return questions[round]?.game === 'year' && !answer ? 'guess' : 'locked'
}
