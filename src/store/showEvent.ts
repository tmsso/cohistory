import { subtreeIds, visibleLanes } from '../lib/lanes'
import type { TimelineEvent } from '../types/timeline'
import { useTimelineStore } from './timelineStore'
import { useUiStore } from './uiStore'
import { revealEvent } from './viewTween'

/** Select an event and bring it into view, in time and among the lanes. */
export function showEvent(event: TimelineEvent): void {
  const { doc, expandedLaneIds } = useTimelineStore.getState()
  // The row on screen may be that of a collapsed parent.
  const row = visibleLanes(doc, expandedLaneIds).find(
    (l) => l.lane.id === event.laneId || (!l.own && subtreeIds(doc, l.lane.id).includes(event.laneId)),
  )
  if (row) useUiStore.getState().revealLane(row.lane.id)
  revealEvent(event, { zoomIn: true })
}
