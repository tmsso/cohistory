import type { Page } from '@playwright/test'
import { en, hu } from '../src/i18n/strings'
import { expect, getDoc, laneTitles, open, settledView, shot, tapEvent, test } from './helpers'

async function startEmpty(page: Page) {
  await page.getByRole('button', { name: 'Menu' }).click()
  await page.getByRole('button', { name: new RegExp(en.startEmpty) }).click()
  await expect(page.getByTestId('empty-hint')).toBeVisible()
}

test('from empty to a first event on a first lane, kept after a reload', async ({ page }) => {
  await open(page)
  await startEmpty(page)
  await page.getByRole('button', { name: 'Dismiss' }).click() // the toast
  await shot(page, 'empty')
  await page.getByRole('button', { name: 'Add the first event' }).click()
  await expect(page.getByRole('textbox', { name: 'Date' })).toHaveValue('') // no made-up year
  await page.getByLabel('Title').fill('Grandmother born')
  await page.getByRole('textbox', { name: 'Date' }).fill('1931')
  await page.getByLabel('New lane name').fill('Family')
  await page.getByRole('button', { name: 'Save', exact: true }).click()
  await expect(page.getByTestId('empty-hint')).toBeHidden()
  expect(await laneTitles(page)).toEqual(['Family'])
  await settledView(page)
  await page.getByTestId('selection-card').getByRole('button', { name: 'Dismiss' }).click()
  await tapEvent(page, (await getDoc(page)).events[0].id)
  await expect(page.getByTestId('selection-card')).toContainText('Grandmother born')
  await shot(page, 'first-event')
  const doc = await getDoc(page)
  await page.waitForTimeout(700) // autosave
  await open(page)
  expect(await getDoc(page)).toEqual(doc)
})

test('starting empty can be undone, and an empty timeline survives a reload', async ({ page }) => {
  await open(page)
  const [doc, view] = [await getDoc(page), await settledView(page)]
  await startEmpty(page)
  await page.getByRole('button', { name: 'Undo' }).click()
  expect(await getDoc(page)).toEqual(doc)
  expect(await settledView(page)).toEqual(view)
  await startEmpty(page)
  await page.waitForTimeout(700) // autosave
  await open(page)
  await expect(page.getByTestId('empty-hint')).toBeVisible()
  expect((await getDoc(page)).lanes).toEqual([])
})

test('nothing breaks on an empty timeline', async ({ page }) => {
  await open(page)
  await startEmpty(page)
  for (const name of ['Zoom in', 'Zoom out', 'Fit all events']) await page.getByRole('button', { name }).click()
  await page.getByRole('button', { name: /Compare one year/ }).click()
  await expect(page.getByTestId('compare-panel')).toBeVisible()
  await expect(page.getByTestId('empty-hint')).toBeHidden()
  await page.getByRole('button', { name: /Compare one year/ }).click()
  await page.getByRole('button', { name: 'Menu' }).click()
  await page.getByRole('button', { name: /^Play/ }).click()
  await page.getByRole('button', { name: 'Exit' }).click()
  await expect(page.getByTestId('empty-hint')).toBeVisible()
})

test('the timeline can be named; a blank name changes nothing', async ({ page }) => {
  await open(page)
  await page.getByRole('button', { name: 'Menu' }).click()
  const name = page.getByLabel('Timeline name')
  await name.fill('  Our family ')
  await page.getByRole('button', { name: 'Close' }).click()
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Our family')
  await page.getByRole('button', { name: 'Menu' }).click()
  await name.fill('')
  await page.getByRole('button', { name: 'Close' }).click()
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Our family')
})

test.describe('in Hungarian', () => {
  test.use({ locale: 'hu-HU' })
  test('the empty timeline is translated and fits', async ({ page }) => {
    await open(page)
    await page.getByRole('button', { name: hu.menu }).click()
    await page.getByRole('button', { name: new RegExp(hu.startEmpty) }).click()
    await expect(page.getByTestId('empty-hint')).toContainText(hu.emptyText)
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(hu.myTimeline)
    await shot(page, 'hu-empty')
  })
})
