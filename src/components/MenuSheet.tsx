import { useRef } from 'react'
import { Sheet } from './Sheet'
import { useUiStore } from '../store/uiStore'
import { exportFile, importFile } from '../lib/persistence'
import { t } from '../i18n'

export function MenuSheet() {
  const close = useUiStore((s) => s.closeSheet)
  const fileRef = useRef<HTMLInputElement>(null)

  return (
    <Sheet title={t('menu')} onClose={close}>
      <MenuItem
        label={t('exportJson')}
        hint={t('exportHint')}
        onClick={() => {
          exportFile()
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
    </Sheet>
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
