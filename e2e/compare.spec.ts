import { expect, open, poll, settledView, shot, tapEvent, test, view } from './helpers'
import type { Page } from '@playwright/test'

const year = (page: Page) => page.getByTestId('compare-year')
const xOf = async (page: Page, y: number) => {
  const v = await view(page)
  return (y + 0.5 - 1800) * v.ppy - v.panX
}
const start = async (page: Page) => {
  await open(page)
  await page.getByRole('button', { name: /Compare one year/ }).click()
  await expect(page.getByTestId('compare-panel')).toBeVisible()
}

test('a tap places the cursor and lists every lane, empty ones included', async ({ page }) => {
  await start(page)
  await page.getByTestId('timeline-canvas').click({ position: { x: await xOf(page, 1850), y: 90 } })
  await expect(year(page)).toHaveText('1850')
  const panel = page.getByTestId('compare-panel')
  await expect(panel.getByTestId('compare-lane')).toHaveCount(2)
  await expect(panel).toContainText('Second Republicin progress')
  await expect(page.getByTestId('compare-quiet')).toContainText('German States, Habsburg Empire, Italian States, India')
  await page.getByRole('button', { name: 'Previous year' }).click()
  await expect(year(page)).toHaveText('1849')
  await shot(page, 'compare')
})

test('dragging the axis handle scrubs live and leaves the view alone', async ({ page }) => {
  await start(page)
  const before = await view(page)
  const c = (await page.getByTestId('timeline-canvas').boundingBox())!
  await page.mouse.move(c.x + (await xOf(page, 1848)), c.y + 20)
  await page.mouse.down()
  const seen = new Set<string>()
  for (const y of [1848, 1849, 1850, 1851]) {
    await page.mouse.move(c.x + (await xOf(page, y)), c.y + 20)
    await expect(year(page)).toHaveText(String(y)) // before release
    seen.add(y.toString())
  }
  await page.mouse.up()
  expect(seen.size).toBe(4)
  expect(await view(page)).toEqual(before)
})

test('dragging elsewhere still pans', async ({ page }) => {
  await start(page)
  const before = await view(page)
  const c = (await page.getByTestId('timeline-canvas').boundingBox())!
  const x = c.x + c.width * 0.9
  await page.mouse.move(x, c.y + 120)
  await page.mouse.down()
  await page.mouse.move(x - 60, c.y + 120, { steps: 3 })
  await page.mouse.up()
  expect((await view(page)).panX).toBeCloseTo(before.panX + 60, 0)
})

test('an entry opens its event; dismissing returns to the summary; exit restores taps', async ({ page }) => {
  await start(page)
  await page.getByTestId('timeline-canvas').click({ position: { x: await xOf(page, 1850), y: 90 } })
  await page.getByTestId('compare-panel').getByRole('button', { name: /Great Famine/ }).click()
  await expect(page.getByTestId('selection-card')).toContainText('Great Famine')
  await expect(page.getByTestId('compare-panel')).toHaveCount(0)
  await page.getByRole('button', { name: 'Dismiss' }).click()
  await expect(year(page)).toHaveText('1850')
  await page.getByRole('button', { name: /Compare one year/ }).click()
  await expect(page.getByTestId('compare-panel')).toHaveCount(0)
  await tapEvent(page, 'ev_fr_republic')
  await expect(page.getByTestId('selection-card')).toContainText('Second Republic')
})

test('a quick tap right after leaving the mode is not taken for a double tap', async ({ page }) => {
  await start(page)
  const c = (await page.getByTestId('timeline-canvas').boundingBox())!
  const b = (await page.getByRole('button', { name: /Compare one year/ }).boundingBox())!
  const { ppy } = await view(page)
  const t0 = Date.now()
  await page.mouse.click(c.x + 150, c.y + 90)
  await page.mouse.click(b.x + b.width / 2, b.y + b.height / 2)
  await page.mouse.click(c.x + 150, c.y + 90)
  test.skip(Date.now() - t0 > 250, 'machine too slow for this to be a double tap')
  expect((await view(page)).ppy).toBe(ppy)
})

test('an entry outside the current view is brought on screen', async ({ page }) => {
  await start(page)
  await page.getByRole('button', { name: 'Expand Habsburg Empire' }).click()
  await page.getByTestId('timeline-canvas').click({ position: { x: await xOf(page, 1849), y: 90 } })
  await page.evaluate(() => {
    const s = window.__cohistory!.store.getState()
    s.markTouched()
    s.setPanX(s.panX - 5000)
  })
  await page.getByTestId('compare-panel').getByRole('button', { name: /Surrender at Világos/ }).click()
  await settledView(page)
  const x = await page.evaluate(() => window.__cohistory!.boxes().find((b) => b.id === 'ev_hu_vilagos')!.x)
  const { viewportWidth } = await view(page)
  await poll(() => x > 0 && x < viewportWidth).toBe(true)
})
