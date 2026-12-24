import { layout } from '../theme'
import { t } from '../i18n'

const BARS = [
  { left: '18%', width: '46%' },
  { left: '34%', width: '22%' },
  { left: '30%', width: '34%' },
  { left: '8%', width: '70%' },
]

/** Stand-in for the lanes while the saved timeline is read. */
export function LoadingSkeleton() {
  return (
    <div role="status" aria-label={t('loading')} className="anim-late flex h-full">
      <div className="border-r border-line bg-headercol" style={{ width: layout.headerWidth }} />
      <div className="flex flex-1 flex-col" style={{ paddingTop: layout.axisHeight }}>
        {BARS.map((bar, i) => (
          <div key={i} className="flex h-24 items-center border-b border-line">
            <div className="h-5 animate-pulse rounded-full bg-line2" style={{ marginLeft: bar.left, width: bar.width }} />
          </div>
        ))}
      </div>
    </div>
  )
}
