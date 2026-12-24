import { useRef, useState } from 'react'
import { Sheet } from './Sheet'
import { inputClass } from './fields'
import { usePlayStore } from '../store/playStore'
import { useUiStore } from '../store/uiStore'
import { useTimelineStore } from '../store/timelineStore'
import { withUndo } from '../store/undo'
import { animateFit } from '../store/viewTween'
import { demo1848 } from '../data/demo1848'
import { TEXT_SCALES, useSettings } from '../store/settingsStore'
import { newId } from '../lib/laneOps'
import { exportFile, importFile } from '../lib/persistence'
import { t } from '../i18n'
import { LOCALES } from '../i18n/locale'

export function MenuSheet() {
  const close = useUiStore((s) => s.closeSheet)
  const install = useUiStore((s) => s.install)
  const replayTips = useUiStore((s) => s.replayTips)
  const fileRef = useRef<HTMLInputElement>(null)

  return (
    <Sheet title={t('menu')} onClose={close}>
      <TimelineName />
      <MenuItem label={t('play')} hint={t('playHint')} onClick={() => usePlayStore.getState().enter()} />
      <MenuItem label={t('importLane')} hint={t('importLaneHint')} onClick={() => useUiStore.getState().openSheet('import')} />
      <Language />
      <TextSize />
      {install && (
        <MenuItem
          label={t('install')}
          hint={t('installHint')}
          onClick={() => {
            install()
            close()
          }}
        />
      )}
      <MenuItem
        label={t('exportJson')}
        hint={t('exportHint')}
        onClick={() => {
          void exportFile()
          close()
        }}
      />
      <MenuItem
        label={t('importJson')}
        hint={t('importHint')}
        onClick={() => fileRef.current?.click()}
      />
      <input
        ref={fileRef}
        type="file"
        accept="application/json,.json"
        className="hidden"
        data-testid="import-file"
        onChange={(e) => {
          const file = e.target.files?.[0]
          if (file) void importFile(file)
          close()
        }}
      />
      <MenuItem
        label={t('showTips')}
        hint={t('showTipsHint')}
        onClick={() => {
          close()
          replayTips()
        }}
      />
      <MenuItem
        label={t('startEmpty')}
        hint={t('startEmptyHint')}
        onClick={() => {
          withUndo(t('startEmptyDone'), () =>
            useTimelineStore.setState({
              doc: { id: newId('timeline'), title: t('myTimeline'), lanes: [], events: [] },
              annotations: {}, expandedLaneIds: [], selectedId: null,
            }),
            { movesView: true },
          )
          useUiStore.getState().setCompareYear(null)
          close()
        }}
      />
      <MenuItem
        label={t('resetDemo')}
        hint={t('resetDemoHint')}
        onClick={() => {
          withUndo(t('resetDone'), () =>
            // a fresh object, so resetting an unedited demo still counts as an edit
            useTimelineStore.setState({ doc: { ...demo1848 }, annotations: {}, expandedLaneIds: [], selectedId: null }),
            { movesView: true },
          )
          animateFit()
          close()
        }}
      />
      <a
        href="https://www.wikidata.org"
        target="_blank"
        rel="noreferrer"
        className="flex min-h-11 items-center px-2 text-xs text-ink-muted underline-offset-2 hover:underline"
      >
        {t('credit')}
      </a>
    </Sheet>
  )
}

/** Saved while typing, like everything else; a blank name falls back to the old one. */
function TimelineName() {
  const [before] = useState(() => useTimelineStore.getState().doc.title)
  const [name, setName] = useState(before)
  return (
    <label className="mb-2 block px-2">
      <span className="mb-1 block text-xs text-ink-muted">{t('timelineName')}</span>
      <input
        value={name}
        maxLength={80}
        autoComplete="off"
        onChange={(e) => {
          setName(e.target.value)
          const { doc, setDoc } = useTimelineStore.getState()
          setDoc({ ...doc, title: e.target.value.trim() || before })
        }}
        className={inputClass}
      />
    </label>
  )
}

const LANGUAGE_NAMES = { en: 'English', hu: 'Magyar' } as const // never translated

function Language() {
  const { locale, setLocale } = useSettings()
  return (
    <fieldset className="mb-1 flex items-center justify-between gap-3 px-2 py-1">
      <legend className="float-left text-[0.9375rem] font-medium">{t('language')}</legend>
      <div className="flex overflow-hidden rounded-lg border border-line2">
        {LOCALES.map((l) => (
          <label
            key={l}
            lang={l}
            className="flex h-11 min-w-20 cursor-pointer items-center justify-center px-3 text-sm font-semibold text-ink-muted has-checked:bg-accent has-checked:text-surface has-focus-visible:ring-2 has-focus-visible:ring-inset has-focus-visible:ring-ink"
          >
            <input type="radio" name="language" checked={locale === l} onChange={() => setLocale(l)} className="sr-only" />
            {LANGUAGE_NAMES[l]}
          </label>
        ))}
      </div>
    </fieldset>
  )
}

const SCALE_LABELS = ['textSizeNormal', 'textSizeLarge', 'textSizeLargest'] as const

function TextSize() {
  const { textScale, setTextScale } = useSettings()
  return (
    <fieldset className="mb-1 flex items-center justify-between gap-3 px-2 py-1">
      <legend className="float-left text-[0.9375rem] font-medium">{t('textSize')}</legend>
      <div className="flex overflow-hidden rounded-lg border border-line2">
        {TEXT_SCALES.map((scale, i) => (
          <label
            key={scale}
            title={t(SCALE_LABELS[i])}
            style={{ fontSize: 14 * scale }}
            className="flex h-11 w-14 cursor-pointer items-center justify-center font-semibold text-ink-muted has-checked:bg-accent has-checked:text-surface has-focus-visible:ring-2 has-focus-visible:ring-inset has-focus-visible:ring-ink"
          >
            <input
              type="radio"
              name="text-size"
              aria-label={t(SCALE_LABELS[i])}
              checked={textScale === scale}
              onChange={() => setTextScale(scale)}
              className="sr-only"
            />
            A
          </label>
        ))}
      </div>
    </fieldset>
  )
}

function MenuItem({ label, hint, onClick }: { label: string; hint: string; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex min-h-14 w-full flex-col justify-center rounded-lg px-2 py-2 text-left hover:bg-line/50"
    >
      <span className="text-[0.9375rem] font-medium">{label}</span>
      <span className="text-xs text-ink-muted">{hint}</span>
    </button>
  )
}
