import { useTimelineStore } from './timelineStore'
import { useUiStore } from './uiStore'
import { t } from '../i18n'

/**
 * Run a destructive edit and offer to undo it from the toast. Undo restores the
 * whole previous document, so it covers any edit without per-action inverses;
 * the price is that the offer is withdrawn as soon as another edit happens.
 */
export function withUndo(text: string, edit: () => void): void {
  const { doc, expandedLaneIds, annotations } = useTimelineStore.getState()
  edit()
  const after = useTimelineStore.getState().doc
  if (after === doc) return

  const ui = useUiStore.getState()
  ui.showToast(text, {
    action: {
      label: t('undo'),
      run: () => useTimelineStore.setState({ doc, expandedLaneIds, annotations }),
    },
  })
  const toastId = useUiStore.getState().toast?.id
  const stop = useTimelineStore.subscribe((s) => {
    if (s.doc === after) return
    stop()
    useUiStore.getState().dismissToast(toastId)
  })
}
