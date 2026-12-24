import { test as base, expect, type Page } from '@playwright/test'
import type { TestHook } from '../src/testHook'

declare global {
  interface Window {
    __cohistory?: TestHook
  }
}

/** Every test fails on any console error or uncaught page error. */
export const test = base.extend<{ errors: string[]; firstRun: boolean }>({
  /** Set to true to see the first-run tips. */
  firstRun: [false, { option: true }],
  page: async ({ page, firstRun }, provide) => {
    if (!firstRun) await page.addInitScript(() => localStorage.setItem('cohistory:onboarded', '1'))
    await provide(page)
  },
  errors: [
    async ({ page }, provide) => {
      const errors: string[] = []
      page.on('console', (m) => m.type() === 'error' && errors.push(m.text()))
      page.on('pageerror', (e) => errors.push(e.message))
      await provide(errors)
      expect(errors, 'console/page errors').toEqual([])
    },
    { auto: true },
  ],
})
export { expect }

export async function open(page: Page, path = '/') {
  await page.goto(path)
  await expect(page.locator('canvas')).toBeVisible()
  await expect.poll(() => view(page).then((v) => v.viewportWidth)).toBeGreaterThan(50)
}

export const view = (page: Page) =>
  page.evaluate(() => {
    const s = window.__cohistory!.store.getState()
    return {
      ppy: s.ppy,
      panX: s.panX,
      viewportWidth: s.viewportWidth,
      expanded: s.expandedLaneIds,
      selectedId: s.selectedId,
    }
  })

/** Wait until view animations have stopped, then return the view. */
export async function settledView(page: Page) {
  let last = await view(page)
  await expect
    .poll(async () => {
      const now = await view(page)
      const still = now.ppy === last.ppy && now.panX === last.panX
      last = now
      return still
    }, { intervals: [60] })
    .toBe(true)
  return last
}

export const getDoc = (page: Page) => page.evaluate(() => window.__cohistory!.store.getState().doc)
export const boxes = (page: Page) => page.evaluate(() => window.__cohistory!.boxes())

export const laneTitles = (page: Page) => page.getByTestId('lane-title').allTextContents()

/** Tap an event marker on the canvas (a real pointer click at its position). */
export async function tapEvent(page: Page, id: string) {
  const b = (await boxes(page)).find((x) => x.id === id)
  if (!b) throw new Error(`event ${id} is not on screen`)
  const width = (await view(page)).viewportWidth
  const left = Math.max(b.x, 0)
  const right = Math.min(b.x + b.w, width)
  await page.locator('canvas').click({ position: { x: (left + right) / 2, y: b.y + b.h / 2 } })
}

export const shot = (page: Page, name: string) =>
  page.screenshot({ path: `review/${name}-${page.viewportSize()!.width}.png` })
