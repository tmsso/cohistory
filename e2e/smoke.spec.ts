import { boxes, expect, open, poll, shot, tapEvent, test } from './helpers'

test('renders lanes and a non-blank canvas', async ({ page }) => {
  await open(page)
  await expect(page.getByTestId('lane-header')).toHaveCount(6)
  const colors = await page.evaluate(() => {
    const c = document.querySelector('canvas')!
    const data = c.getContext('2d')!.getImageData(0, 0, c.width, c.height).data
    const seen = new Set<string>()
    for (let i = 0; i < data.length; i += 4 * 97) seen.add(`${data[i]},${data[i + 1]},${data[i + 2]}`)
    return seen.size
  })
  expect(colors).toBeGreaterThan(20)
  await shot(page, 'smoke')
})

test('tapping an event opens its card; dismiss closes it', async ({ page }) => {
  await open(page)
  await tapEvent(page, 'ev_gb_famine')
  const card = page.getByTestId('selection-card')
  await expect(card).toContainText('Great Famine')
  // the card must not cover the event it describes
  await poll(async () => {
    const canvas = (await page.locator('canvas').boundingBox())!
    const box = (await boxes(page)).find((b) => b.id === 'ev_gb_famine')!
    return canvas.y + box.y + box.h < (await card.boundingBox())!.y
  }).toBe(true)
  await card.getByRole('button', { name: 'Dismiss' }).click()
  await expect(card).toHaveCount(0)
})

test('zoom buttons change the scale and Fit restores it', async ({ page }) => {
  await open(page)
  const before = await boxes(page)
  await page.getByRole('button', { name: 'Zoom in' }).click()
  await poll(async () => (await boxes(page))[0].x).not.toBeCloseTo(before[0].x, 0)
  await page.getByTestId('fit').click()
  await poll(async () => (await boxes(page))[0].x).toBeCloseTo(before[0].x, 1)
})
