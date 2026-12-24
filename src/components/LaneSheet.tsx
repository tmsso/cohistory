import { useState } from 'react'
import type { ReactNode } from 'react'
import { Sheet } from './Sheet'
import { useUiStore } from '../store/uiStore'
import { useTimelineStore } from '../store/timelineStore'
import { loadMore } from '../store/importActions'
import { withUndo } from '../store/undo'
import { canMerge, duplicateLane, mergeLanes, removeLane, splitLane, subtreeEvents } from '../lib/laneOps'
import { childrenOf } from '../lib/lanes'
import { eventStartYear, formatHDate } from '../lib/time'
import { categoryColor, resolveCategory } from '../categories'
import { localize, t } from '../i18n'
import type { Lane, Timeline } from '../types/timeline'

type Mode = 'actions' | 'split' | 'merge'

/** Everything that can be done to one lane. */
export function LaneSheet({ laneId }: { laneId: string }) {
  const doc = useTimelineStore((s) => s.doc)
  const close = useUiStore((s) => s.closeSheet)
  const [mode, setMode] = useState<Mode>('actions')
  const lane = doc.lanes.find((l) => l.id === laneId)
  if (!lane) return null

  const title = { actions: t('laneOptions'), split: t('splitTitle'), merge: t('mergeTitle') }[mode]
  return (
    <Sheet title={title} onClose={close}>
      {mode === 'actions' && <Actions lane={lane} doc={doc} setMode={setMode} close={close} />}
      {mode === 'split' && <Split lane={lane} doc={doc} close={close} />}
      {mode === 'merge' && <Merge lane={lane} doc={doc} close={close} />}
    </Sheet>
  )
}

const setDoc = useTimelineStore.getState().setDoc

function Actions({
  lane,
  doc,
  setMode,
  close,
}: {
  lane: Lane
  doc: Timeline
  setMode: (m: Mode) => void
  close: () => void
}) {
  const [name, setName] = useState(lane.title)
  const hasEvents = subtreeEvents(doc, lane.id).length > 0
  const hasMergeTarget = doc.lanes.some((l) => canMerge(doc, lane.id, l.id) || canMerge(doc, l.id, lane.id))

  return (
    <>
      <form
        className="mb-2 flex gap-2"
        onSubmit={(e) => {
          e.preventDefault()
          if (name.trim()) useTimelineStore.getState().renameLane(lane.id, name.trim())
          close()
        }}
      >
        <TextField label={t('laneName')} value={name} onChange={setName} />
        <button
          type="submit"
          disabled={!name.trim() || name.trim() === lane.title}
          className="h-12 shrink-0 rounded-lg bg-accent px-4 text-sm font-semibold text-surface disabled:opacity-40"
        >
          {t('rename')}
        </button>
      </form>
      <Item label={t('addEventHere')} onClick={() => useUiStore.getState().openNewEvent(lane.id)} />
      {lane.parentId === null && (
        <Item
          label={t('addSubLane')}
          onClick={() => {
            const s = useTimelineStore.getState()
            const id = s.addLane(lane.id)
            s.expandLane(lane.id)
            close()
            useUiStore.getState().editLaneTitle(id)
          }}
        />
      )}
      <Item
        label={t('duplicate')}
        onClick={() => {
          withUndo(t('duplicated', { title: lane.title }), () =>
            setDoc(duplicateLane(doc, lane.id, t('copyOf', { title: lane.title }))),
          )
          close()
        }}
      />
      {lane.source?.more && (
        <Item
          label={t('loadMore')}
          hint="Wikidata"
          onClick={() => {
            close()
            void loadMore(lane.id)
          }}
        />
      )}
      <Item label={t('splitAction')} disabled={!hasEvents} onClick={() => setMode('split')} />
      <Item label={t('mergeAction')} disabled={!hasMergeTarget} onClick={() => setMode('merge')} />
      <Item
        danger
        label={t('removeLane')}
        onClick={() => {
          withUndo(t('removedLane', { title: lane.title }), () => setDoc(removeLane(doc, lane.id)))
          close()
        }}
      />
    </>
  )
}

function Split({ lane, doc, close }: { lane: Lane; doc: Timeline; close: () => void }) {
  const [picked, setPicked] = useState<ReadonlySet<string>>(new Set())
  const [name, setName] = useState('')
  const events = subtreeEvents(doc, lane.id).sort((a, b) => eventStartYear(a) - eventStartYear(b))
  const toggle = (id: string) => {
    const next = new Set(picked)
    if (!next.delete(id)) next.add(id)
    setPicked(next)
  }
  const title = name.trim() || t('splitDefault', { title: lane.title })

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault()
        withUndo(t('splitDone', { n: picked.size, title }), () =>
          setDoc(splitLane(doc, lane.id, picked, title)),
        )
        close()
      }}
    >
      <p className="mb-2 text-xs text-ink-muted">{t('splitHint', { title: lane.title })}</p>
      <ul className="mb-3 max-h-[45dvh] overflow-y-auto rounded-lg border border-line">
        {events.map((e) => (
          <li key={e.id} className="border-b border-line last:border-0">
            <label className="flex min-h-11 cursor-pointer items-center gap-3 px-3 py-1.5 hover:bg-line/50">
              <input
                type="checkbox"
                checked={picked.has(e.id)}
                onChange={() => toggle(e.id)}
                className="h-5 w-5 shrink-0 accent-accent"
              />
              <span
                aria-hidden
                className="h-2 w-2 shrink-0 rounded-full"
                style={{ backgroundColor: categoryColor(resolveCategory(e)) }}
              />
              <span className="min-w-0 flex-1 text-sm">{localize(e.title)}</span>
              <span className="shrink-0 text-xs tabular-nums text-ink-muted">
                {formatHDate(e.kind === 'point' ? e.date : e.start)}
              </span>
            </label>
          </li>
        ))}
      </ul>
      <div className="flex gap-2">
        <TextField
          label={t('newLaneName')}
          placeholder={t('splitDefault', { title: lane.title })}
          value={name}
          onChange={setName}
        />
        <Submit disabled={picked.size === 0}>{t('splitGo', { n: picked.size })}</Submit>
      </div>
    </form>
  )
}

function Merge({ lane, doc, close }: { lane: Lane; doc: Timeline; close: () => void }) {
  const [otherId, setOtherId] = useState<string | null>(null)
  const [keepId, setKeepId] = useState<string | null>(null)
  const other = doc.lanes.find((l) => l.id === otherId)

  if (!other) {
    const candidates = childrenOf(doc, null)
      .flatMap((l) => [l, ...childrenOf(doc, l.id)])
      .filter((l) => canMerge(doc, lane.id, l.id) || canMerge(doc, l.id, lane.id))
    return (
      <>
        <p className="mb-2 text-xs text-ink-muted">{t('mergeHint', { title: lane.title })}</p>
        {candidates.map((l) => (
          <Item
            key={l.id}
            label={l.title}
            hint={doc.lanes.find((p) => p.id === l.parentId)?.title}
            onClick={() => setOtherId(l.id)}
          />
        ))}
      </>
    )
  }

  // Default: the lane that sits higher keeps its name, unless only one way round works.
  const options = [lane, other].sort((a, b) => a.order - b.order)
  const allowed = (keep: Lane) => canMerge(doc, keep.id === lane.id ? other.id : lane.id, keep.id)
  const keep = options.find((l) => l.id === keepId) ?? options.find(allowed)!
  const loser = keep.id === lane.id ? other : lane

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault()
        withUndo(t('mergeDone', { from: loser.title, to: keep.title }), () =>
          setDoc(mergeLanes(doc, loser.id, keep.id)),
        )
        close()
      }}
    >
      <fieldset className="mb-3">
        <legend className="mb-1 text-xs text-ink-muted">{t('mergeKeep')}</legend>
        {options.map((l) => (
          <label key={l.id} className="flex min-h-12 cursor-pointer items-center gap-3 px-2 text-[0.9375rem]">
            <input
              type="radio"
              name="keep"
              checked={keep.id === l.id}
              disabled={!allowed(l)}
              onChange={() => setKeepId(l.id)}
              className="h-5 w-5 accent-accent"
            />
            {l.title}
          </label>
        ))}
      </fieldset>
      <Submit>{t('mergeGo')}</Submit>
    </form>
  )
}

function Item({
  label,
  hint,
  onClick,
  disabled,
  danger,
}: {
  label: string
  hint?: string
  onClick: () => void
  disabled?: boolean
  danger?: boolean
}) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      className={`flex min-h-12 w-full items-center justify-between gap-3 rounded-lg px-2 text-left text-[0.9375rem] font-medium hover:bg-line/50 disabled:opacity-40 ${
        danger ? 'text-danger' : ''
      }`}
    >
      {label}
      {hint && <span className="text-xs font-normal text-ink-muted">{hint}</span>}
    </button>
  )
}

function Submit({ disabled, children }: { disabled?: boolean; children: ReactNode }) {
  return (
    <button
      type="submit"
      disabled={disabled}
      className="h-12 shrink-0 rounded-lg bg-accent px-5 text-sm font-semibold text-surface disabled:opacity-40"
    >
      {children}
    </button>
  )
}

function TextField({
  label,
  value,
  onChange,
  placeholder,
}: {
  label: string
  value: string
  onChange: (v: string) => void
  placeholder?: string
}) {
  return (
    <input
      aria-label={label}
      placeholder={placeholder}
      value={value}
      maxLength={80}
      onChange={(e) => onChange(e.target.value)}
      className="h-12 min-w-0 flex-1 rounded-lg border border-line2 bg-surface px-3 text-base outline-none focus:border-accent"
    />
  )
}
