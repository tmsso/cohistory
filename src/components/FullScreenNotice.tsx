import type { ReactNode } from 'react'

/** Takes the place of the whole app when it cannot or should not be used. */
export function FullScreenNotice({ title, text, children }: { title: string; text: string; children: ReactNode }) {
  return (
    <main className="flex h-dvh flex-col items-center justify-center bg-surface p-6 text-center text-ink">
      <h1 className="text-lg font-semibold">{title}</h1>
      <p className="mt-2 max-w-sm text-sm text-ink-muted">{text}</p>
      <div className="mt-6 flex w-full max-w-xs flex-col gap-2">{children}</div>
    </main>
  )
}

export function NoticeButton({ primary, onClick, children }: { primary?: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`h-12 rounded-lg px-5 text-sm font-semibold ${
        primary ? 'bg-accent text-surface' : 'border border-line2 text-ink hover:bg-line'
      }`}
    >
      {children}
    </button>
  )
}
