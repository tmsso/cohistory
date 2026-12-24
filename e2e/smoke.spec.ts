import { boxes, expect, open, poll, shot, tapEvent, test, view } from './helpers'

test('renders lanes and a non-blank canvas', async ({ page }) => {
  await open(page)
  await expect(page.getByTestId('lane-header')).toHaveCount(6)
  const colors = await page.evaluate(() => {
    const c = document.querySelector<HTMLCanvasElement>('[data-testid="timeline-canvas"]')!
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
    const canvas = (await page.getByTestId('timeline-canvas').boundingBox())!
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

test('the years stay visible while lanes scroll under them', async ({ page }) => {
  await open(page)
  for (let i = 0; i < 4; i++) {
    await page.getByRole('button', { name: '+ Add lane' }).click()
    await page.keyboard.press('Enter')
  }
  // Scroll until an event sits underneath the axis.
  const target = (await boxes(page)).find((b) => b.id === 'ev_fr_republic')!
  await page.evaluate((y) => {
    document.querySelector('[data-testid="timeline-canvas"]')!.closest('.overflow-y-auto')!.scrollTop = y
  }, target.y - 8)
  const main = (await page.getByRole('main').boundingBox())!
  const axis = (await page.locator('canvas[aria-hidden]').boundingBox())!
  const canvas = (await page.getByTestId('timeline-canvas').boundingBox())!
  expect(canvas.y).toBeLessThan(main.y - 50) // it did scroll
  expect(axis.y).toBeCloseTo(main.y, 0)
  await shot(page, 'axis')
  // A tap on the axis must not reach through to the event.
  await page.mouse.click(canvas.x + target.x + target.w / 2, canvas.y + target.y + target.h / 2)
  expect((await view(page)).selectedId).toBeNull()
})

test('culture shares lanes with politics, and a lifetime does not look like a war', async ({ page }) => {
  await open(page)
  await shot(page, 'culture')
  await expect(page.getByTestId('lane-title').getByText('India')).toBeInViewport() // the whole demo at a glance
  await tapEvent(page, 'ev_hu_petofi')
  const card = page.getByTestId('selection-card')
  await expect(card).toContainText('Sándor Petőfi')
  await expect(card).toContainText('Art & literature')
  await expect(card).toContainText('lifetime')
  await shot(page, 'culture-card')
})
