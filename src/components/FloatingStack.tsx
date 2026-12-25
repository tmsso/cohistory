import { useEffect, useRef } from 'react'
import { Toast } from './Toast'
import { SelectionCard } from './SelectionCard'
import { ComparePanel } from './ComparePanel'
import { EmptyHint } from './EmptyHint'
import { PlayPanel } from './PlayPanel'
import { usePlayStore } from '../store/playStore'
import { useUiStore } from '../store/uiStore'

/** Everything that floats above the dock, in one column so nothing overlaps. */
export function FloatingStack() {
  const ref = useRef<HTMLDivElement>(null)
  const playing = usePlayStore((s) => s.before !== null)
  const setCoveredHeight = useUiStore((s) => s.setCoveredHeight)

  // The timeline adds this much scroll room, so covered lanes can be reached.
  useEffect(() => {
    const el = ref.current
    if (!el) return
    const ro = new ResizeObserver(() => setCoveredHeight(el.offsetHeight))
    ro.observe(el)
    return () => ro.disconnect()
  }, [setCoveredHeight])

  return (
    <div ref={ref} className="pointer-events-none absolute inset-x-3 bottom-3 z-30 flex flex-col">
      <Toast />
      {playing ? (
        <PlayPanel />
      ) : (
        <>
          <SelectionCard />
          <ComparePanel />
          <EmptyHint />
        </>
      )}
    </div>
  )
}
