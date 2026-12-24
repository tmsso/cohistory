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

/** expect.poll with tight intervals; the defaults back off to a full second. */
export const poll = <T>(read: () => T | Promise<T>) => expect.poll(read, { intervals: [20, 40, 80] })

export async function open(page: Page, path = '/') {
  await page.goto(path)
  await expect(page.getByTestId('timeline-canvas')).toBeVisible()
  await page.waitForFunction(() => window.__cohistory!.store.getState().viewportWidth > 50)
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
  await page.waitForFunction(() => !window.__cohistory!.isAnimating())
  return view(page)
}

export const getDoc = (page: Page) => page.evaluate(() => window.__cohistory!.store.getState().doc)
export const boxes = (page: Page) => page.evaluate(() => window.__cohistory!.boxes())

export const laneTitles = (page: Page) => page.getByTestId('lane-title').allTextContents()

/** Tap an event marker on the canvas (a real pointer click at its position). */
export async function tapEvent(page: Page, id: string) {
  // A card that just closed gives back its scroll room a frame later.
  await page.evaluate(async () => {
    for (let i = 0; i < 3; i++) await new Promise(requestAnimationFrame)
  })
  const b = (await boxes(page)).find((x) => x.id === id)
  if (!b) throw new Error(`event ${id} is not on screen`)
  // Like a person would, first scroll it out from under the fixed year axis.
  await page.evaluate((y) => {
    const scroller = document.querySelector('[data-testid="timeline-canvas"]')!.closest('.overflow-y-auto')!
    scroller.scrollTop = Math.min(scroller.scrollTop, y - 48)
  }, b.y)
  const width = (await view(page)).viewportWidth
  const left = Math.max(b.x, 0)
  const right = Math.min(b.x + b.w, width)
  await page.getByTestId('timeline-canvas').click({ position: { x: (left + right) / 2, y: b.y + b.h / 2 } })
}

export const shot = (page: Page, name: string) =>
  page.screenshot({ path: `review/${name}-${page.viewportSize()!.width}.png` })

/** Open a lane's options by tapping its title. */
export const openLane = (page: Page, title: string) =>
  page.getByTestId('lane-title').getByText(title, { exact: true }).click()

export async function removeLane(page: Page, title: string) {
  await openLane(page, title)
  await page.getByRole('button', { name: 'Remove lane' }).click()
}
