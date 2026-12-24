import { boxes, expect, open, removeLane, shot, tapEvent, test } from './helpers'
import type { Page } from '@playwright/test'

/** Colours found in the badge corner of an event's marker. */
const badgePixels = async (page: Page, id: string) => {
  const b = (await boxes(page)).find((x) => x.id === id)!
  return page.evaluate(({ x, y }) => {
    const c = document.querySelector<HTMLCanvasElement>('[data-testid="timeline-canvas"]')!
    const k = c.width / c.clientWidth
    const d = c.getContext('2d')!.getImageData((x - 6) * k, (y - 6) * k, 13 * k, 13 * k).data
    let warm = 0
    for (let i = 0; i < d.length; i += 4) if (d[i] > 200 && d[i + 1] > 130 && d[i + 2] < 120) warm++
    return warm
  }, b)
}
const marks = (page: Page) => page.evaluate(() => window.__cohistory!.store.getState().annotations)

test('emoji and note attach, draw a badge, persist, and come off again', async ({ page }) => {
  await open(page)
  const plain = await badgePixels(page, 'ev_gb_famine')
  await tapEvent(page, 'ev_gb_famine')
  await page.getByRole('button', { name: 'Add an emoji' }).click()
  await shot(page, 'emoji-picker')
  await page.getByRole('button', { name: '⭐' }).click()
  await page.getByRole('button', { name: 'Add note' }).click()
  await page.getByLabel('Your note').fill('Compare with the Highland famine')
  await page.getByRole('button', { name: 'Save' }).click()
  await expect(page.getByTestId('note')).toHaveText('Compare with the Highland famine')
  expect(await badgePixels(page, 'ev_gb_famine')).toBeGreaterThan(plain + 15)
  await shot(page, 'annotated')

  await page.waitForTimeout(700) // autosave debounce
  await open(page)
  await tapEvent(page, 'ev_gb_famine')
  await expect(page.getByTestId('note')).toBeVisible()
  await page.getByRole('button', { name: /Your emoji/ }).click()
  await page.getByRole('button', { name: '⭐', exact: true }).click()
  await page.getByRole('button', { name: 'Edit note' }).click()
  await page.getByLabel('Your note').fill('')
  await page.getByRole('button', { name: 'Save' }).click()
  expect(await marks(page)).toEqual({})
})

test('marks come back when a removed lane is restored', async ({ page }) => {
  await open(page)
  await page.evaluate(() => window.__cohistory!.store.getState().annotate('ev_fr_coup', { emoji: '💡' }))
  await removeLane(page, 'France')
  await page.getByRole('button', { name: 'Undo' }).click()
  expect(await marks(page)).toMatchObject({ ev_fr_coup: { emoji: '💡' } })
})

test('annotating changes nothing about the event itself', async ({ page }) => {
  await open(page)
  const before = await page.evaluate(() => JSON.stringify([window.__cohistory!.store.getState().doc, window.__cohistory!.boxes()]))
  await page.evaluate(() => window.__cohistory!.store.getState().annotate('ev_fr_coup', { emoji: '💡', note: 'x' }))
  expect(await page.evaluate(() => JSON.stringify([window.__cohistory!.store.getState().doc, window.__cohistory!.boxes()]))).toBe(before)
})
