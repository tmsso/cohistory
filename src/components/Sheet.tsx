import { useEffect, useRef, type ReactNode } from 'react'
import { t } from '../i18n'

/**
 * Modal bottom sheet built on <dialog>: the browser supplies the focus trap,
 * Escape handling and inert background that a hand-made overlay would lack.
 */
export function Sheet({
  title,
  onClose,
  keepOpen,
  children,
}: {
  title: string
  onClose: () => void
  /** for forms: a stray tap beside the sheet must not throw away what was typed */
  keepOpen?: boolean
  children: ReactNode
}) {
  const ref = useRef<HTMLDialogElement>(null)

  useEffect(() => {
    const dialog = ref.current
    if (dialog && !dialog.open) dialog.showModal()
  }, [])

  return (
    <dialog
      ref={ref}
      aria-label={title}
      onClose={onClose}
      onClick={(e) => !keepOpen && e.target === ref.current && ref.current?.close()}
      className="mx-auto mb-0 mt-auto max-h-[85dvh] w-full max-w-lg overflow-y-auto rounded-t-2xl border border-line2 bg-panel p-0 text-ink shadow-2xl backdrop:bg-black/55"
    >
      <div className="p-4 pb-[calc(1rem+env(safe-area-inset-bottom))]">
        <div className="mb-2 flex items-center justify-between gap-3">
          <h2 className="text-base font-semibold">{title}</h2>
          <button
            type="button"
            aria-label={t('close')}
            onClick={() => ref.current?.close()}
            className="-mr-2 flex h-11 w-11 items-center justify-center rounded-lg text-ink-muted hover:bg-line hover:text-ink"
          >
            ✕
          </button>
        </div>
        {children}
      </div>
    </dialog>
  )
}
