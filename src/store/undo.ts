import { useTimelineStore } from './timelineStore'
import { useUiStore } from './uiStore'
import { cancelTween } from './viewTween'
import { t } from '../i18n'

/**
 * Run a destructive edit and offer to undo it from the toast. Undo restores the
 * whole previous document, so it covers any edit without per-action inverses;
 * the price is that the offer is withdrawn as soon as another edit happens.
 *
 * `movesView` is for edits that also change what stretch of time is shown, such
 * as an import. Undoing those puts the earlier view back; otherwise the user
 * could be left looking at centuries that are empty again.
 */
export function withUndo(text: string, edit: () => void, { movesView = false } = {}): void {
  const { doc, expandedLaneIds, annotations, ppy, panX, userTouched } = useTimelineStore.getState()
  const view = movesView ? { ppy, panX, userTouched } : {}
  edit()
  const after = useTimelineStore.getState().doc
  if (after === doc) return

  const ui = useUiStore.getState()
  ui.showToast(text, {
    action: {
      label: t('undo'),
      run: () => {
        if (movesView) cancelTween()
        useTimelineStore.setState({ doc, expandedLaneIds, annotations, ...view })
      },
    },
  })
  const toastId = useUiStore.getState().toast?.id
  const stop = useTimelineStore.subscribe((s) => {
    if (s.doc === after) return
    stop()
    useUiStore.getState().dismissToast(toastId)
  })
}
