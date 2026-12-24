import { en, hu } from '../src/i18n/strings'
import { expect, open, openLane, shot, tapEvent, test } from './helpers'
import type { Page } from '@playwright/test'

/** English interface strings still visible or announced on the page. */
const leftovers = async (page: Page) => {
  const seen = await page.evaluate(() => [
    ...document.body.innerText.split('\n'),
    ...[...document.querySelectorAll('[aria-label],[title],[placeholder]')].flatMap((el) =>
      ['aria-label', 'title', 'placeholder'].map((a) => el.getAttribute(a) ?? ''),
    ),
  ].map((s) => s.trim()))
  const same = new Set<string>(Object.values(hu))
  const english = new Set<string>(Object.values(en).filter((s) => !same.has(s)))
  return seen.filter((s) => english.has(s))
}

test('switching to Hungarian translates every screen at once and persists', async ({ page }) => {
  await open(page)
  await page.getByRole('button', { name: 'Menu' }).click()
  await page.getByRole('radio', { name: 'Magyar' }).check({ force: true })
  await expect(page.getByRole('heading', { name: 'Menü' })).toBeVisible()
  expect(await leftovers(page)).toEqual([])
  await shot(page, 'hu-menu')
  await open(page)
  await expect(page.locator('html')).toHaveAttribute('lang', 'hu')
  await expect(page.getByRole('button', { name: 'Új sáv' })).toBeVisible()
  expect(await leftovers(page)).toEqual([])

  await page.getByRole('button', { name: 'Wikidatából' }).click()
  expect(await leftovers(page)).toEqual([])
  await page.getByRole('button', { name: 'Bezárás' }).click()

  await page.getByRole('button', { name: 'Esemény keresése' }).click()
  await page.getByRole('searchbox').fill('qwxz')
  expect(await leftovers(page)).toEqual([])
  await page.getByRole('button', { name: 'Bezárás' }).click()

  await tapEvent(page, 'ev_gb_chartist')
  await expect(page.getByTestId('selection-card')).toContainText('1848. ápr. 10.')
  expect(await leftovers(page)).toEqual([])
  await shot(page, 'hu-card')
  await page.getByRole('button', { name: 'Szerkesztés', exact: true }).click()
  await page.getByText('Időszak').click()
  expect(await leftovers(page)).toEqual([])
  await page.getByRole('button', { name: 'Bezárás' }).click()
  await page.getByRole('button', { name: 'Elvetés' }).click()

  await page.getByRole('button', { name: /Egy év összevetése/ }).click()
  await expect(page.getByTestId('compare-panel')).toBeVisible()
  expect(await leftovers(page)).toEqual([])
  await shot(page, 'hu-compare')
  await page.getByRole('button', { name: 'Bezárás' }).click()

  await openLane(page, 'France')
  expect(await leftovers(page)).toEqual([])
  await page.getByRole('button', { name: /Események áthelyezése/ }).click()
  expect(await leftovers(page)).toEqual([])
})

test.describe('Hungarian browser', () => {
  test.use({ locale: 'hu-HU', firstRun: true })
  test('starts in Hungarian, tips included', async ({ page }) => {
    await open(page)
    await expect(page.getByTestId('onboarding')).toBeVisible()
    expect(await leftovers(page)).toEqual([])
    await shot(page, 'hu-tips')
  })
})
