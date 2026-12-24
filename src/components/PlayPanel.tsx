import type { ReactNode } from 'react'
import { usePlayStore, type Answer, type GameId, type Question } from '../store/playStore'
import { useTimelineStore } from '../store/timelineStore'
import { useUiStore } from '../store/uiStore'
import { pairQuestions, startYear, yearQuestions, type Order } from '../lib/play'
import { formatHDate, formatYear } from '../lib/time'
import { categoryColor, resolveCategory } from '../categories'
import { localize, t } from '../i18n'
import type { TimelineEvent } from '../types/timeline'

/** Everything Play mode shows, in the place where cards normally float. */
export function PlayPanel() {
  const question = usePlayStore((s) => s.questions[s.round])
  const answer = usePlayStore((s) => s.answer)
  const finished = usePlayStore((s) => s.finished)
  return (
    <section
      data-testid="play-panel"
      aria-label={t('play')}
      className="anim-rise pointer-events-auto mx-auto w-full max-w-lg rounded-2xl border border-line2 bg-panel p-4 shadow-2xl"
    >
      {question ? (
        <Round question={question} answer={answer} />
      ) : finished ? (
        <Finished game={finished.game} newBest={finished.newBest} />
      ) : (
        <Choose />
      )}
    </section>
  )
}

function Choose() {
  const doc = useTimelineStore((s) => s.doc)
  const { records, start } = usePlayStore()
  // Counting the questions a game would get is the simplest test of "big enough".
  const ready = { year: yearQuestions(doc, () => 0).length > 0, order: pairQuestions(doc, () => 0).length > 0 }
  const game = (id: GameId, title: string, hint: string) => (
    <button
      type="button"
      disabled={!ready[id]}
      onClick={() => start(id)}
      className="flex min-h-16 w-full items-center justify-between gap-3 rounded-xl border border-line2 bg-surface px-4 py-2 text-left hover:border-accent disabled:opacity-40"
    >
      <span>
        <span className="block text-[0.9375rem] font-semibold">{title}</span>
        <span className="block text-xs text-ink-muted">{hint}</span>
      </span>
      {records[id] > 0 && (
        <span className="shrink-0 text-xs tabular-nums text-ink-muted">{t('playBest', { n: records[id] })}</span>
      )}
    </button>
  )
  return (
    <div className="flex flex-col gap-2">
      {game('year', t('playYear'), t('playYearHint'))}
      {game('order', t('playOrder'), t('playOrderHint'))}
      {(!ready.year || !ready.order) && <p className="text-xs text-ink-muted">{t('playTooSmall')}</p>}
      {records.trophies > 0 && (
        <p className="text-xs text-ink-muted">🏆 {t('playTrophies', { n: records.trophies })}</p>
      )}
    </div>
  )
}

function Round({ question, answer }: { question: Question; answer: Answer | null }) {
  const { round, questions, score, next } = usePlayStore()
  return (
    <>
      <div className="mb-2 flex justify-between text-xs tabular-nums text-ink-muted">
        <span>{t('playRound', { n: round + 1, of: questions.length })}</span>
        <span>{t('playScore', { n: score })}</span>
      </div>
      {question.game === 'year' ? (
        <YearRound event={question.event} answered={answer !== null} />
      ) : (
        <OrderRound pair={question.pair} answer={answer?.game === 'order' ? answer : null} />
      )}
      <div role="status">{answer && <Verdict question={question} answer={answer} />}</div>
      {answer && (
        <Primary autoFocus onClick={next}>
          {round + 1 < questions.length ? t('playNext') : t('playFinish')}
        </Primary>
      )}
    </>
  )
}

function YearRound({ event, answered }: { event: TimelineEvent; answered: boolean }) {
  const year = useUiStore((s) => s.compareYear)
  const setYear = useUiStore((s) => s.setCompareYear)
  const guess = usePlayStore((s) => s.guessYear)
  const step = (by: number, label: string, sign: string) => (
    <button
      type="button"
      aria-label={label}
      onClick={() => year !== null && setYear(year + by)}
      className="flex h-12 w-12 shrink-0 items-center justify-center rounded-lg border border-line2 text-lg text-ink-muted hover:text-ink"
    >
      {sign}
    </button>
  )
  return (
    <>
      <p className="text-xs text-ink-muted">{t(event.kind === 'span' ? 'playWhenBegan' : 'playWhen')}</p>
      <EventName event={event} />
      {!answered && year !== null && (
        <>
          <p className="mb-2 mt-1 text-xs text-ink-muted">{t('playDragHint')}</p>
          <div className="flex gap-2">
            {step(-1, t('previousYear'), '‹')}
            <Primary onClick={guess}>{t('playGuess', { year: formatYear(year) })}</Primary>
            {step(1, t('nextYear'), '›')}
          </div>
        </>
      )}
    </>
  )
}

function OrderRound({ pair, answer }: { pair: [TimelineEvent, TimelineEvent]; answer: Extract<Answer, { game: 'order' }> | null }) {
  const guess = usePlayStore((s) => s.guessOrder)
  const option = (order: Order, content: ReactNode) => (
    <button
      type="button"
      disabled={answer !== null}
      data-right={answer ? answer.right === order : undefined}
      onClick={() => guess(order)}
      className={`min-h-12 w-full rounded-lg border px-3 py-2 text-left ${
        !answer
          ? 'border-line2 bg-surface hover:border-accent'
          : answer.right === order
            ? 'border-accent bg-accent/15'
            : `border-line2 ${answer.chosen === order ? 'line-through decoration-ink-faint' : ''}`
      }`}
    >
      {content}
    </button>
  )
  const when = (e: TimelineEvent) =>
    answer && <span className="text-xs tabular-nums text-ink-muted">{formatYear(startYear(e))}</span>
  return (
    <>
      <p className="mb-2 text-xs text-ink-muted">{t('playWhichFirst')}</p>
      <div className="flex flex-col gap-2">
        {option('first', <><EventName event={pair[0]} />{when(pair[0])}</>)}
        {option('second', <><EventName event={pair[1]} />{when(pair[1])}</>)}
        {option('same', <span className="text-[0.9375rem] font-medium">{t('playSameYear')}</span>)}
      </div>
    </>
  )
}

function Verdict({ question, answer }: { question: Question; answer: Answer }) {
  let text: string
  if (answer.game === 'order') {
    text = answer.points > 0 ? t('playRight', { n: answer.points }) : t('playWrong')
  } else {
    const key = { exact: 'playExact', decade: 'playDecade', century: 'playCentury', far: 'playFar' } as const
    text = t(key[answer.closeness], { n: answer.points, off: answer.off })
  }
  const event = question.game === 'year' ? question.event : null
  return (
    <div className="anim-rise my-3">
      {answer.game === 'year' && answer.closeness === 'exact' && (
        <span aria-hidden className="anim-pop float-left mr-3 text-4xl">🏆</span>
      )}
      <p className="text-[0.9375rem] font-semibold text-accent">{text}</p>
      {event && (
        <p className="text-sm text-ink-muted">
          {formatHDate(event.kind === 'point' ? event.date : event.start)}
          {event.kind === 'span' && ` – ${formatHDate(event.end)}`}
        </p>
      )}
    </div>
  )
}

function Finished({ game, newBest }: { game: GameId; newBest: boolean }) {
  const { score, start } = usePlayStore()
  const back = () => usePlayStore.setState({ finished: null })
  return (
    <div className="text-center">
      <p className="text-xs text-ink-muted">{t(game === 'year' ? 'playYear' : 'playOrder')}</p>
      <p className="anim-pop my-1 text-3xl font-semibold tabular-nums text-accent">{t('playPoints', { n: score })}</p>
      <p role="status" className="mb-3 text-sm text-ink-muted">{newBest ? t('playNewBest') : t('playThanks')}</p>
      <div className="flex gap-2">
        <button
          type="button"
          onClick={back}
          className="h-12 flex-1 rounded-lg border border-line2 text-sm font-semibold text-ink-muted hover:text-ink"
        >
          {t('playOther')}
        </button>
        <Primary autoFocus onClick={() => start(game)}>
          {t('playAgain')}
        </Primary>
      </div>
    </div>
  )
}

function EventName({ event }: { event: TimelineEvent }) {
  const lane = useTimelineStore((s) => s.doc.lanes.find((l) => l.id === event.laneId)?.title)
  return (
    <span className="flex items-baseline gap-2">
      <span
        aria-hidden
        className="h-2.5 w-2.5 shrink-0 rounded-full"
        style={{ backgroundColor: categoryColor(resolveCategory(event)) }}
      />
      <span className="min-w-0">
        <span className="text-[0.9375rem] font-semibold leading-snug">{localize(event.title)}</span>{' '}
        <span className="text-xs text-ink-muted">{lane}</span>
      </span>
    </span>
  )
}

function Primary({ onClick, autoFocus, children }: { onClick: () => void; autoFocus?: boolean; children: ReactNode }) {
  return (
    <button
      type="button"
      autoFocus={autoFocus}
      onClick={onClick}
      className="h-12 w-full flex-1 rounded-lg bg-accent px-4 text-sm font-semibold tabular-nums text-surface"
    >
      {children}
    </button>
  )
}
