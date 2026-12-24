import { readFile } from 'node:fs/promises'
import type { Page } from '@playwright/test'
import { expect, getDoc, laneTitles, open, removeLane, shot, test } from './helpers'

const notice = (page: Page) => page.getByRole('heading', { name: 'Open in another tab' })

test('a second tab takes over with the first one\'s newest edit, and nothing is overwritten', async ({ page, context }) => {
  await open(page)
  await removeLane(page, 'India') // still inside the autosave delay when the next tab opens
  const second = await context.newPage()
  await open(second)
  expect(await laneTitles(second)).not.toContain('India')
  await expect(notice(page)).toBeVisible()
  await shot(page, 'other-tab')

  await removeLane(second, 'France')
  // whatever the first tab still does must not reach storage
  await page.evaluate(() => window.__cohistory!.store.setState({ panX: 12345 }))
  await page.waitForTimeout(700)

  await page.getByRole('button', { name: 'Continue here' }).click()
  await expect(page.getByTestId('timeline-canvas')).toBeVisible()
  const titles = await laneTitles(page)
  expect(titles).not.toContain('India')
  expect(titles).not.toContain('France')
  expect((await page.evaluate(() => window.__cohistory!.store.getState().panX))).not.toBe(12345)
  await expect(notice(second)).toBeVisible()
})

test('a tab that never answers cannot block a new one', async ({ page, context }) => {
  await page.route('**/hold', (r) => r.fulfill({ contentType: 'text/html', body: '<p>frozen' }))
  await page.goto('/hold')
  await page.evaluate(() => {
    void navigator.locks.request('cohistory:owner', () => new Promise(() => {})).catch(() => {})
  })
  const second = await context.newPage()
  await open(second)
  expect(await laneTitles(second)).toHaveLength(6)
})

test('storage is asked for only after a real edit, and once', async ({ page }) => {
  await page.addInitScript(() => {
    const w = window as unknown as { asked: number }
    w.asked = 0
    navigator.storage.persist = () => Promise.resolve(++w.asked > 0)
  })
  const asked = () => page.evaluate(() => (window as unknown as { asked: number }).asked)
  await open(page)
  await page.getByRole('button', { name: 'Zoom in' }).click()
  expect(await asked()).toBe(0)
  await removeLane(page, 'India')
  await removeLane(page, 'France')
  expect(await asked()).toBe(1)
})

test.describe('after a crash', () => {
  // A toast that is not text makes React throw while the timeline itself is fine.
  const crash = async (page: Page, errors: string[]) => {
    await page.evaluate(() =>
      window.__cohistory!.ui.setState({ toast: { id: 1, tone: 'info', text: {} as unknown as string } }),
    )
    await expect(page.getByRole('heading', { name: 'Something went wrong' })).toBeVisible()
    errors.length = 0 // React reports the crash we caused
  }

  test('the timeline can be exported, and reloading brings it back', async ({ page, errors }) => {
    await open(page)
    await removeLane(page, 'India')
    const doc = await getDoc(page)
    await crash(page, errors)
    await shot(page, 'crash')
    const download = page.waitForEvent('download')
    await page.getByRole('button', { name: 'Export timeline' }).click()
    expect(JSON.parse(await readFile(await (await download).path(), 'utf8')).doc).toEqual(doc)
    await page.getByRole('button', { name: 'Reload' }).click()
    await expect(page.getByTestId('timeline-canvas')).toBeVisible()
    expect(await getDoc(page)).toEqual(doc)
  })

  test('starting over gets rid of a timeline that keeps crashing', async ({ page, errors }) => {
    await open(page)
    await removeLane(page, 'India')
    await crash(page, errors)
    await page.getByRole('button', { name: 'Start over with the demo' }).click()
    await expect(page.getByTestId('timeline-canvas')).toBeVisible()
    expect(await laneTitles(page)).toContain('India')
  })
})
