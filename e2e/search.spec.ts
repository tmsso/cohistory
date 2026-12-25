import type { Page } from '@playwright/test'
import { boxes, expect, open, settledView, shot, test, view } from './helpers'

const search = async (page: Page, text: string) => {
  await page.getByRole('button', { name: 'Find an event' }).click()
  await page.getByRole('searchbox').fill(text)
}
const card = (page: Page) => page.getByTestId('selection-card')

/** The event is on screen, and neither the axis nor its own card covers it. */
async function expectInSight(page: Page, id: string) {
  await expect(card(page)).toBeVisible()
  const { viewportWidth } = await settledView(page)
  await expect.poll(async () => {
    const canvas = (await page.getByTestId('timeline-canvas').boundingBox())!
    const b = (await boxes(page)).find((x) => x.id === id)!
    const top = canvas.y + b.y
    const main = (await page.getByRole('main').boundingBox())!
    return b.x + b.w > 0 && b.x < viewportWidth && top >= main.y + 30 && top + b.h <= (await card(page).boundingBox())!.y
  }).toBe(true)
}

test('picking a result goes to the event, in time and among the lanes', async ({ page }) => {
  await open(page)
  await page.evaluate(() => window.__cohistory!.store.getState().setView(400, 999999)) // centuries away
  await search(page, 'annex')
  await shot(page, 'search')
  const first = page.getByTestId('found').first()
  const name = (await first.locator('span.block').first().textContent())!
  await first.click()
  await expect(card(page)).toContainText(name)
  await expectInSight(page, (await view(page)).selectedId!)
})

test('an event inside a collapsed lane is found; Enter takes the best match', async ({ page }) => {
  await open(page)
  await search(page, 'hungarian revolution')
  await expect(page.getByTestId('found').first()).toContainText('Hungary')
  await page.keyboard.press('Enter')
  await expect(card(page)).toContainText('Hungarian Revolution')
  await expectInSight(page, (await view(page)).selectedId!)
})

test('says so when nothing matches', async ({ page }) => {
  await open(page)
  await search(page, 'qwxz')
  await expect(page.getByText('No event on this timeline matches.')).toBeVisible()
  await expect(page.getByTestId('found')).toHaveCount(0)
  await page.keyboard.press('Enter')
  await expect(page.getByRole('searchbox')).toBeVisible()
})
