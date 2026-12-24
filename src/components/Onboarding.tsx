import { useEffect, useState } from 'react'
import { useUiStore } from '../store/uiStore'
import { layout } from '../theme'
import { t } from '../i18n'

const SEEN_KEY = 'cohistory:onboarded'
const AUTO_DISMISS_MS = 7000

function seen(): boolean {
  try {
    return localStorage.getItem(SEEN_KEY) !== null
  } catch {
    return true // storage blocked: showing it on every visit would be worse
  }
}

/** First-run cues, each placed on the area it describes. */
export function Onboarding() {
  const replay = useUiStore((s) => s.tipsReplay)
  const [dismissed, setDismissed] = useState<number | null>(() => (seen() ? replay : null))
  const visible = dismissed !== replay

  useEffect(() => {
    if (!visible) return
    const done = () => {
      try {
        localStorage.setItem(SEEN_KEY, '1')
      } catch {
        // see seen()
      }
      setDismissed(replay)
    }
    const timer = setTimeout(done, AUTO_DISMISS_MS)
    // Listening on the window lets the first tap both close the tips and do its job.
    window.addEventListener('pointerdown', done, { capture: true })
    window.addEventListener('keydown', done)
    return () => {
      clearTimeout(timer)
      window.removeEventListener('pointerdown', done, { capture: true })
      window.removeEventListener('keydown', done)
    }
  }, [visible, replay])

  if (!visible) return null
  return (
    <div
      data-testid="onboarding"
      role="note"
      className="anim-fade pointer-events-none absolute inset-0 z-20 bg-black/45"
    >
      <div
        className="absolute inset-y-0 right-0 flex flex-col items-center justify-center gap-3 px-3"
        style={{ left: layout.headerWidth }}
      >
        <Cue icon="⤢" text={t('tipZoom')} />
        <Cue icon="↔" text={t('tipPan')} />
      </div>
      <div className="absolute left-2 top-14" style={{ width: `calc(${layout.headerWidth} + 2.25rem)` }}>
        <Cue icon="⠿" text={t('tipReorder')} />
      </div>
      <div className="absolute bottom-3 right-3 max-w-64">
        <Cue icon="┆" text={t('tipCompare')} />
      </div>
    </div>
  )
}

function Cue({ icon, text }: { icon: string; text: string }) {
  return (
    <div className="flex items-center gap-2.5 rounded-xl border border-accent/60 bg-panel px-3 py-2.5 text-[0.8125rem] font-medium leading-snug text-ink shadow-2xl">
      <span aria-hidden className="text-base leading-none text-accent">
        {icon}
      </span>
      {text}
    </div>
  )
}
