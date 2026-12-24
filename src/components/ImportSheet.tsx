import { useEffect, useRef, useState } from 'react'
import { Sheet } from './Sheet'
import { YearField } from './YearField'
import { readYear, yearInput } from '../lib/yearInput'
import { importLane, sourceErrorText } from '../store/importActions'
import { useTimelineStore } from '../store/timelineStore'
import { useUiStore } from '../store/uiStore'
import { searchEntities, type Entity } from '../adapters/wikidataSearch'
import { lanesFrom } from '../lib/importLane'
import { dataExtent } from '../lib/scale'
import { t } from '../i18n'

/** Wait for a pause in typing: Wikidata is a shared public service. */
const TYPING_PAUSE_MS = 350

/** "Give me a lane for Japan, 1600 to 1900." */
export function ImportSheet() {
  const close = useUiStore((s) => s.closeSheet)
  const [entity, setEntity] = useState<Entity | null>(null)
  const [text, setText] = useState('')
  return (
    <Sheet title={t('importLane')} onClose={close}>
      {entity ? (
        <Range entity={entity} back={() => setEntity(null)} close={close} />
      ) : (
        <Search text={text} setText={setText} pick={setEntity} />
      )}
      <p className="mt-3 text-xs text-ink-muted">{t('credit')}</p>
    </Sheet>
  )
}

function Search({ text, setText, pick }: { text: string; setText: (s: string) => void; pick: (e: Entity) => void }) {
  // Results remember what they answer, so an outdated list is never shown as current.
  const [found, setFound] = useState<{ query: string; entities: Entity[]; error?: string } | null>(null)
  const query = text.trim()

  useEffect(() => {
    if (query.length < 2) return
    const controller = new AbortController()
    const timer = setTimeout(() => {
      searchEntities(query, controller.signal).then(
        (entities) => setFound({ query, entities }),
        (e: unknown) => {
          if (!controller.signal.aborted) setFound({ query, entities: [], error: sourceErrorText(e) })
        },
      )
    }, TYPING_PAUSE_MS)
    return () => {
      clearTimeout(timer)
      controller.abort()
    }
  }, [query])

  const current = query.length >= 2 && found?.query === query ? found : null
  return (
    <>
      <input
        autoFocus
        type="search"
        aria-label={t('importSearch')}
        placeholder={t('importPlaceholder')}
        value={text}
        maxLength={100}
        autoComplete="off"
        onChange={(e) => setText(e.target.value)}
        className="h-12 w-full rounded-lg border border-line2 bg-surface px-3 text-base outline-none focus:border-accent"
      />
      <div role="status" className="min-h-6 px-2 pt-2 text-sm text-ink-muted">
        {current?.error ?? (current ? current.entities.length === 0 && t('importNoMatch') : query.length >= 2 && t('importSearching'))}
      </div>
      <ul>
        {current?.entities.map((e) => (
          <li key={e.id}>
            <button
              type="button"
              data-testid="entity"
              onClick={() => pick(e)}
              className="flex min-h-12 w-full flex-col justify-center rounded-lg px-2 py-1.5 text-left hover:bg-line/50"
            >
              <span className="text-[0.9375rem] font-medium">{e.label}</span>
              <span className="text-xs text-ink-muted">{e.description}</span>
            </button>
          </li>
        ))}
      </ul>
    </>
  )
}

function Range({ entity, back, close }: { entity: Entity; back: () => void; close: () => void }) {
  const doc = useTimelineStore((s) => s.doc)
  const [existing] = lanesFrom(doc, entity.id)
  const [asNew, setAsNew] = useState(false)
  // Start from the years already on the timeline, rounded out to whole decades.
  const [initial] = useState(() => {
    const extent = existing?.source ? { min: existing.source.from, max: existing.source.to } : dataExtent(doc)
    if (!extent) return { from: 1800, to: 1900 }
    return existing?.source
      ? { from: extent.min, to: extent.max }
      : { from: Math.floor(extent.min / 10) * 10, to: Math.ceil(extent.max / 10) * 10 }
  })
  const [from, setFrom] = useState(() => yearInput(initial.from))
  const [to, setTo] = useState(() => yearInput(initial.to))
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const request = useRef<AbortController | null>(null)
  useEffect(() => () => request.current?.abort(), []) // closing the sheet cancels

  const range = { from: readYear(from), to: readYear(to) }
  const valid = range.from !== null && range.to !== null && range.from <= range.to

  const submit = async () => {
    if (!valid || busy) return
    const controller = new AbortController()
    request.current = controller
    setBusy(true)
    setError('')
    try {
      const target = existing && !asNew ? existing.id : null
      const count = await importLane(entity, { from: range.from!, to: range.to! }, target, controller.signal)
      if (count > 0) close()
      else setError(t('importNothing', { title: entity.label }))
    } catch (e) {
      if (controller.signal.aborted) return
      setError(sourceErrorText(e))
    }
    setBusy(false)
  }

  const choice = (value: boolean, label: string) => (
    <label className="flex min-h-11 cursor-pointer items-center gap-3 text-[0.9375rem]">
      <input
        type="radio"
        name="target"
        checked={asNew === value}
        onChange={() => setAsNew(value)}
        className="h-5 w-5 accent-accent"
      />
      {label}
    </label>
  )

  return (
    <form
      aria-busy={busy}
      onSubmit={(e) => {
        e.preventDefault()
        void submit()
      }}
    >
      <div className="mb-3 flex items-center justify-between gap-3 rounded-lg border border-line px-3 py-2">
        <div className="min-w-0">
          <div className="text-[0.9375rem] font-semibold">{entity.label}</div>
          <div className="text-xs text-ink-muted">{entity.description}</div>
        </div>
        <button type="button" onClick={back} className="h-11 shrink-0 px-2 text-sm font-semibold text-accent">
          {t('change')}
        </button>
      </div>
      <fieldset disabled={busy} className="disabled:opacity-50">
        <div className="mb-3 grid grid-cols-[auto_1fr] items-center gap-x-4 gap-y-2 text-sm text-ink-muted">
          <span aria-hidden>{t('fromYear')}</span>
          <YearField label={t('fromYear')} value={from} onChange={setFrom} />
          <span aria-hidden>{t('toYear')}</span>
          <YearField label={t('toYear')} value={to} onChange={setTo} />
        </div>
        {existing && (
          <div className="mb-3">
            {choice(false, t('importUpdate', { title: existing.title }))}
            {choice(true, t('importAsNew'))}
          </div>
        )}
      </fieldset>
      <div role="status" className="text-sm">
        {busy && <p className="mb-3 text-ink-muted">{t('importWorking')}</p>}
        {error && <p className="mb-3 text-danger">{error}</p>}
      </div>
      <button
        type="submit"
        disabled={!valid || busy}
        className={`h-12 w-full rounded-lg bg-accent text-sm font-semibold text-surface disabled:opacity-40 ${busy ? 'animate-pulse' : ''}`}
      >
        {existing && !asNew ? t('importGoUpdate') : t('importGo')}
      </button>
    </form>
  )
}
