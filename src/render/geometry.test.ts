import { describe, expect, it } from 'vitest'
import { computeEventBoxes, computeLaneRows, hitTest } from './geometry'
import { demo1848 } from '../data/demo1848'

describe('lane geometry', () => {
  it('puts overlapping spans on distinct sub-rows', () => {
    const rows = computeLaneRows(demo1848, 800)
    const boxes = computeEventBoxes(demo1848, rows, 110, 0)
    const sub = (id: string) => boxes.find((b) => b.event.id === id)!.subRow
    expect(sub('ev_fr_republic')).not.toBe(sub('ev_fr_june'))
  })
  it('places every event exactly once, collapsed or expanded', () => {
    for (const expanded of [[], ['lane_habsburg']]) {
      const rows = computeLaneRows(demo1848, 800, expanded)
      const boxes = computeEventBoxes(demo1848, rows, 110, 0)
      expect(new Set(boxes.map((b) => b.event.id)).size).toBe(demo1848.events.length)
    }
  })
  it('hits the marker under the finger, not its neighbour, and nothing hidden', () => {
    const rows = computeLaneRows(demo1848, 800)
    const boxes = computeEventBoxes(demo1848, rows, 30, 1300)
    for (const id of ['ev_gb_chartist', 'ev_gb_young']) {
      const b = boxes.find((x) => x.event.id === id)!
      expect(hitTest(boxes, b.x + b.w / 2, b.centerY)?.event.id).toBe(id)
    }
    const young = boxes.find((x) => x.event.id === 'ev_gb_young')!
    expect(hitTest([young], young.x, young.centerY, 90)).toBeNull()
  })
})
