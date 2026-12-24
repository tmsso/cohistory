import { expect, open, settledView, shot, test, view } from './helpers'
import type { Page } from '@playwright/test'

const centerYear = async (page: Page) => {
  const v = await settledView(page)
  return 1800 + (v.panX + v.viewportWidth / 2) / v.ppy
}
async function jump(page: Page, year: string, bce = false) {
  await page.getByRole('button', { name: 'Jump to a year' }).click()
  await page.getByLabel('Year', { exact: true }).fill(year)
  if (bce) await page.getByRole('button', { name: 'BCE', exact: true }).click()
  await page.getByRole('button', { name: 'Go' }).click()
}

test('jump centres the year and keeps the zoom', async ({ page }) => {
  await open(page)
  const { ppy } = await view(page)
  await jump(page, '1789')
  expect(await centerYear(page)).toBeCloseTo(1789.5, 3)
  expect((await view(page)).ppy).toBe(ppy)
  await jump(page, '44', true)
  expect(await centerYear(page)).toBeCloseTo(-42.5, 3)
})

test('nonsense years cannot be submitted', async ({ page }) => {
  await open(page)
  await page.getByRole('button', { name: 'Jump to a year' }).click()
  await shot(page, 'jump')
  for (const bad of ['', 'abc', '0', '12.5', '123456']) {
    await page.getByLabel('Year', { exact: true }).fill(bad)
    await expect(page.getByRole('button', { name: 'Go' })).toBeDisabled()
  }
})

test('minimap: tap jumps, drag pans live, arrow keys step', async ({ page }) => {
  await open(page)
  for (let i = 0; i < 4; i++) await page.getByRole('button', { name: 'Zoom in' }).click()
  await settledView(page)
  const box = (await page.getByTestId('minimap').boundingBox())!
  const y = box.y + box.height / 2
  await page.mouse.click(box.x + box.width * 0.1, y)
  const early = await centerYear(page)
  expect(early).toBeLessThan(1846.5)
  await shot(page, 'minimap')

  await page.mouse.move(box.x + box.width * 0.1, y)
  await page.mouse.down()
  await page.mouse.move(box.x + box.width * 0.5, y, { steps: 5 })
  const mid = await view(page) // live, before release
  expect(1800 + (mid.panX + mid.viewportWidth / 2) / mid.ppy).toBeGreaterThan(1848)
  await page.mouse.up()

  await page.getByTestId('minimap').focus()
  const before = await centerYear(page)
  await page.keyboard.press('ArrowLeft')
  expect(await centerYear(page)).toBeLessThan(before)
})

test('controls sit within thumb reach on a phone', async ({ page }) => {
  test.skip(page.viewportSize()!.width > 500)
  await open(page)
  for (const b of await page.getByTestId('dock').getByRole('button').all()) {
    const r = (await b.boundingBox())!
    expect(r.y).toBeGreaterThan(844 * 0.8)
    expect(Math.min(r.width, r.height)).toBeGreaterThanOrEqual(44)
  }
})
