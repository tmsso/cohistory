import { useState, type ReactNode } from 'react'
import { Sheet } from './Sheet'
import { DateField } from './DateField'
import { inputClass, selectClass } from './fields'
import { useTimelineStore } from '../store/timelineStore'
import { useUiStore } from '../store/uiStore'
import { withUndo } from '../store/undo'
import { revealEvent } from '../store/viewTween'
import { CATEGORIES, categoryLabel, resolveCategory, type Category } from '../categories'
import { dateInput, readDate } from '../lib/dateInput'
import { addEvent, deleteEvent, importanceFor, levelOf, LEVELS, replaceEvent, retext, type Level } from '../lib/eventOps'
import { newId } from '../lib/laneOps'
import { childrenOf, subtreeIds, visibleLanes } from '../lib/lanes'
import { xToYear, zoomToShow } from '../lib/scale'
import { toFractionalYear } from '../lib/time'
import { localize, t } from '../i18n'
import type { TimelineEvent } from '../types/timeline'

const MAX_TITLE = 120
/** Choice in the lane list that makes one. */
const NEW_LANE = ''
const MAX_DESCRIPTION = 300
const LEVEL_LABEL = { major: 'levelMajor', normal: 'levelNormal', detail: 'levelDetail' } as const

/** Add an event, or change or delete one. */
export function EventSheet({ eventId }: { eventId: string | null }) {
  const saved = useTimelineStore((s) => s.doc.events.find((e) => e.id === eventId))
  const [blank] = useState(blankEvent)
  if (eventId === null) return <EventForm event={blank} isNew />
  return saved ? <EventForm event={saved} /> : null
}

/** Where a new event starts out: on the lane and in the year being looked at. */
function blankEvent(): TimelineEvent {
  const { doc, selectedId, ppy, panX, viewportWidth } = useTimelineStore.getState()
  const { newEventLaneId, compareYear } = useUiStore.getState()
  const near = doc.events.find((e) => e.id === selectedId)?.laneId
  const middle = Math.floor(xToYear(viewportWidth / 2, ppy, panX))
  return {
    id: newId('ev'),
    laneId: newEventLaneId ?? near ?? childrenOf(doc, null)[0]?.id ?? NEW_LANE,
    title: '',
    // The usual step, unless that would make it vanish at the present zoom.
    importance: zoomToShow(LEVELS.normal) <= ppy ? LEVELS.normal : LEVELS.major,
    kind: 'point',
    date: { year: Math.max(-9998, Math.min(9999, compareYear ?? middle)) },
  }
}

function EventForm({ event, isNew = false }: { event: TimelineEvent; isNew?: boolean }) {
  const doc = useTimelineStore((s) => s.doc)
  const close = useUiStore((s) => s.closeSheet)
  const [title, setTitle] = useState(() => localize(event.title))
  const [laneId, setLaneId] = useState(event.laneId)
  const [laneName, setLaneName] = useState('')
  const [kind, setKind] = useState(event.kind)
  const [start, setStart] = useState(() => {
    const date = dateInput(event.kind === 'point' ? event.date : event.start)
    // With nothing on the timeline, the year in view means nothing either.
    return isNew && doc.events.length === 0 ? { ...date, year: { text: '', bce: false } } : date
  })
  const [end, setEnd] = useState(() => (event.kind === 'point' ? start : dateInput(event.end)))
  const [category, setCategory] = useState<Category | ''>(event.category ?? '')
  const [level, setLevel] = useState<Level>(() => levelOf(event.importance))
  const [description, setDescription] = useState(() => (event.description ? localize(event.description) : ''))

  const from = readDate(start)
  const to = readDate(end)
  const reversed = kind === 'span' && from !== null && to !== null && toFractionalYear(to) < toFractionalYear(from)
  const text = title.trim()
  const newTitle = retext(event.title, text)

  /** The event as the form describes it, or null while something is missing. */
  const read = (): TimelineEvent | null => {
    if (!text || !from || (kind === 'span' && (!to || reversed))) return null
    const { id, sourceRef, subject, edited } = event
    const about = description.trim()
    const base = {
      id,
      laneId,
      title: newTitle,
      importance: importanceFor(level, event.importance),
      ...(about && { description: retext(event.description, about) }),
      ...(sourceRef && { sourceRef }),
      ...(edited && { edited }),
      ...(subject && { subject }),
      ...(category && { category }),
    }
    return kind === 'point' ? { ...base, kind, date: from } : { ...base, kind, start: from, end: to! }
  }
  const result = read()

  const save = () => {
    if (!result) return
    const { setDoc } = useTimelineStore.getState()
    const newLane = laneId === NEW_LANE
    const event = newLane ? { ...result, laneId: newId('lane') } : result
    const after = isNew || newLane
      ? addEvent(isNew ? doc : deleteEvent(doc, event.id), event, newLane ? laneName.trim() || t('newLane') : undefined)
      : replaceEvent(doc, event)
    withUndo(t(isNew ? 'eventAdded' : 'eventSaved', { title: localize(event.title) }), () => setDoc(after), { movesView: true })
    close()
    // The row on screen may be that of a collapsed parent.
    const row = visibleLanes(after, useTimelineStore.getState().expandedLaneIds).find(
      (l) => l.lane.id === event.laneId || (!l.own && subtreeIds(after, l.lane.id).includes(event.laneId)),
    )
    if (row) useUiStore.getState().revealLane(row.lane.id)
    revealEvent(event, { zoomIn: true })
  }
  const remove = () => {
    const { setDoc } = useTimelineStore.getState()
    withUndo(t('eventDeleted', { title: localize(event.title) }), () => setDoc(deleteEvent(doc, event.id)))
    close()
  }

  const lanes = childrenOf(doc, null).flatMap((l) => [
    { id: l.id, label: l.title },
    ...childrenOf(doc, l.id).map((c) => ({ id: c.id, label: `${l.title} › ${c.title}` })),
  ])

  return (
    <Sheet title={t(isNew ? 'addEvent' : 'editEvent')} onClose={close} keepOpen>
      <form
        onSubmit={(e) => {
          e.preventDefault()
          save()
        }}
      >
        <Field label={t('eventTitle')}>
          <input autoFocus={isNew} value={title} maxLength={MAX_TITLE} autoComplete="off" onChange={(e) => setTitle(e.target.value)} className={inputClass} />
        </Field>
        <Choice
          label={t('eventKind')}
          value={kind}
          onChange={setKind}
          options={[
            ['point', t('oneDate')],
            ['span', t('fromTo')],
          ]}
        />
        <DateField label={t(kind === 'point' ? 'eventDate' : 'eventStart')} value={start} onChange={setStart} />
        {kind === 'span' && <DateField label={t('eventEnd')} value={end} onChange={setEnd} />}
        <p role="alert" className="text-sm text-danger empty:hidden">
          {reversed && t('endBeforeStart')}
        </p>
        <Field label={t('eventLane')}>
          <select aria-label={t('eventLane')} value={laneId} onChange={(e) => setLaneId(e.target.value)} className={`${selectClass} w-full`}>
            {lanes.map((l) => (
              <option key={l.id} value={l.id}>
                {l.label}
              </option>
            ))}
            <option value={NEW_LANE}>{t('newLane')}</option>
          </select>
        </Field>
        {laneId === NEW_LANE && (
          <Field label={t('newLaneName')}>
            <input value={laneName} maxLength={80} placeholder={t('newLane')} onChange={(e) => setLaneName(e.target.value)} className={inputClass} />
          </Field>
        )}
        <Field label={t('eventCategory')}>
          <select aria-label={t('eventCategory')} value={category} onChange={(e) => setCategory(e.target.value as Category | '')} className={`${selectClass} w-full`}>
            <option value="">{t('categoryAuto', { category: categoryLabel(resolveCategory({ title: newTitle })) })}</option>
            {CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {categoryLabel(c)}
              </option>
            ))}
          </select>
        </Field>
        <Choice
          label={t('eventLevel')}
          value={level}
          onChange={setLevel}
          options={(Object.keys(LEVELS) as Level[]).map((l) => [l, t(LEVEL_LABEL[l])])}
        />
        <Field label={t('eventDescription')}>
          <textarea
            rows={2}
            value={description}
            maxLength={MAX_DESCRIPTION}
            onChange={(e) => setDescription(e.target.value)}
            className="w-full resize-none rounded-lg border border-line2 bg-surface px-3 py-2 text-base outline-none focus:border-accent"
          />
        </Field>
        <div className="flex gap-2">
          {!isNew && (
            <button type="button" onClick={remove} className="h-12 rounded-lg px-4 text-sm font-semibold text-danger hover:bg-line">
              {t('deleteEvent')}
            </button>
          )}
          <button
            type="submit"
            disabled={!result}
            className="h-12 flex-1 rounded-lg bg-accent text-sm font-semibold text-surface disabled:opacity-40"
          >
            {t('save')}
          </button>
        </div>
      </form>
    </Sheet>
  )
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="mb-3 block">
      <span className="mb-1 block text-xs text-ink-muted">{label}</span>
      {children}
    </label>
  )
}

function Choice<T extends string>({
  label,
  value,
  onChange,
  options,
}: {
  label: string
  value: T
  onChange: (v: T) => void
  options: [T, string][]
}) {
  return (
    <fieldset className="mb-3">
      <legend className="mb-1 text-xs text-ink-muted">{label}</legend>
      <div className="flex overflow-hidden rounded-lg border border-line2">
        {options.map(([v, text]) => (
          <label
            key={v}
            className="flex h-11 flex-1 cursor-pointer items-center justify-center px-2 text-center text-sm font-semibold text-ink-muted has-checked:bg-accent has-checked:text-surface has-focus-visible:ring-2 has-focus-visible:ring-inset has-focus-visible:ring-ink"
          >
            <input type="radio" name={label} checked={value === v} onChange={() => onChange(v)} className="sr-only" />
            {text}
          </label>
        ))}
      </div>
    </fieldset>
  )
}
