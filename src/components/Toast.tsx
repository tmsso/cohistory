import { useEffect } from 'react'
import { useUiStore } from '../store/uiStore'
import { t } from '../i18n'

const DURATION_MS = { info: 5000, error: 9000 }

export function Toast() {
  const toast = useUiStore((s) => s.toast)
  const dismiss = useUiStore((s) => s.dismissToast)

  useEffect(() => {
    if (!toast || toast.sticky) return
    const timer = setTimeout(() => dismiss(toast.id), DURATION_MS[toast.tone])
    return () => clearTimeout(timer)
  }, [toast, dismiss])

  return (
    // The live region stays mounted so screen readers announce text put into it.
    <div role="status" aria-live="polite" className="mx-auto w-full max-w-md">
      {toast && (
        <div
          data-testid="toast"
          className={`anim-rise pointer-events-auto mb-2 flex items-center gap-2 rounded-xl border bg-panel py-1 pl-4 pr-1 text-[0.8125rem] text-ink shadow-2xl ${
            toast.tone === 'error' ? 'border-[#CC6B61]' : 'border-line2'
          }`}
        >
          <span className="min-w-0 flex-1 py-2">{toast.text}</span>
          {toast.action && (
            <button
              type="button"
              onClick={() => {
                toast.action?.run()
                dismiss(toast.id)
              }}
              className="h-11 shrink-0 rounded-lg px-3 font-semibold text-accent hover:bg-line"
            >
              {toast.action.label}
            </button>
          )}
          <button
            type="button"
            aria-label={t('dismiss')}
            onClick={() => dismiss(toast.id)}
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-ink-muted hover:text-ink"
          >
            ✕
          </button>
        </div>
      )}
    </div>
  )
}
