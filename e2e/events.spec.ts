import type { Page } from '@playwright/test'
import { hu } from '../src/i18n/strings'
import { expect, getDoc, laneTitles, open, openLane, settledView, shot, tapEvent, test } from './helpers'

const event = async (page: Page, id: string) => (await getDoc(page)).events.find((e) => e.id === id)
const save = (page: Page) => page.getByRole('button', { name: 'Save', exact: true }).click()

async function edit(page: Page, id: string) {
  await tapEvent(page, id)
  await page.getByRole('button', { name: 'Edit', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Edit event' })).toBeVisible()
}

test('edit an event: it changes on the card, survives a reload, and can be undone', async ({ page }) => {
  await open(page)
  const before = await event(page, 'ev_fr_republic')
  await edit(page, 'ev_fr_republic')
  await shot(page, 'event-form')
  await page.getByLabel('Title').fill('The Second Republic')
  await page.getByLabel('Lane', { exact: true }).selectOption({ label: 'India' })
  await page.getByLabel('Description (optional)').fill('Ended by a coup.')
  await page.getByRole('radio', { name: 'Major' }).check({ force: true })
  await save(page)
  const card = page.getByTestId('selection-card')
  await expect(card).toContainText('The Second Republic')
  await expect(card).toContainText('India')
  await expect(card).toContainText('Ended by a coup.')
  await page.waitForTimeout(700) // autosave
  const after = await event(page, 'ev_fr_republic')
  await open(page)
  expect(await event(page, 'ev_fr_republic')).toEqual(after)

  await edit(page, 'ev_fr_republic')
  await page.getByLabel('Title').fill('Oops')
  await save(page)
  await page.getByRole('button', { name: 'Undo' }).click()
  expect(await event(page, 'ev_fr_republic')).toEqual(after)
  expect(after).not.toEqual(before)
})

test('one date can become a period, whose end must follow its start', async ({ page }) => {
  await open(page)
  await edit(page, 'ev_gb_chartist')
  await page.getByText('From – to').click()
  await page.getByRole('textbox', { name: 'End' }).fill('1847')
  await expect(page.getByRole('alert')).toContainText('before the start')
  await expect(page.getByRole('button', { name: 'Save', exact: true })).toBeDisabled()
  await shot(page, 'event-form-error')
  await page.getByRole('textbox', { name: 'End' }).fill('1850')
  await page.getByLabel('End: Month').selectOption({ label: 'February' })
  // 1850 was no leap year
  expect(await page.getByLabel('End: Day').locator('option').last().textContent()).toBe('28')
  await save(page)
  expect(await event(page, 'ev_gb_chartist')).toMatchObject({ kind: 'span', end: { year: 1850, month: 2 } })
})

test('a stray tap beside the form keeps what was typed', async ({ page }) => {
  await open(page)
  await edit(page, 'ev_gb_chartist')
  await page.getByLabel('Title').fill('Half typed')
  await page.mouse.click(5, 5)
  await expect(page.getByLabel('Title')).toHaveValue('Half typed')
  await page.getByRole('button', { name: 'Close' }).click()
  await expect(page.getByRole('heading', { name: 'Edit event' })).toBeHidden()
})

test('delete an event, and undo', async ({ page }) => {
  await open(page)
  const doc = await getDoc(page)
  await edit(page, 'ev_gb_chartist')
  await page.getByRole('button', { name: 'Delete', exact: true }).click()
  await expect(page.getByTestId('selection-card')).toBeHidden()
  expect(await event(page, 'ev_gb_chartist')).toBeUndefined()
  await page.getByRole('button', { name: 'Undo' }).click()
  expect(await getDoc(page)).toEqual(doc)
})

test('an event made less important is still in view after saving and closing the card', async ({ page }) => {
  await open(page)
  await page.evaluate(() => window.__cohistory!.store.getState().setView(2, 0)) // centuries on screen
  await page.evaluate(() => window.__cohistory!.store.getState().select('ev_fr_republic'))
  await page.getByRole('button', { name: 'Edit', exact: true }).click()
  await page.getByRole('radio', { name: 'Normal' }).check({ force: true })
  await save(page)
  expect((await settledView(page)).ppy).toBeGreaterThan(2)
  await page.getByTestId('selection-card').getByRole('button', { name: 'Dismiss' }).click()
  await tapEvent(page, 'ev_fr_republic') // faded-out events cannot be tapped
  await expect(page.getByTestId('selection-card')).toBeVisible()
})

test('the form fits a phone at every size and language, with 44px controls', async ({ page }) => {
  await open(page)
  await page.evaluate(() => {
    localStorage.setItem('cohistory:onboarded', '1')
  })
  await page.getByRole('button', { name: 'Menu' }).click()
  await page.getByRole('radio', { name: 'Largest' }).check({ force: true })
  await page.getByRole('radio', { name: 'Magyar' }).check({ force: true })
  await page.getByRole('button', { name: 'Bezárás' }).click()
  await tapEvent(page, 'ev_fr_republic')
  await shot(page, 'hu-card-largest')
  await page.getByRole('button', { name: hu.edit, exact: true }).click()
  await shot(page, 'hu-event-form-largest')
  const problems = await page.evaluate(() => {
    const dialog = document.querySelector('dialog[open]')!
    const out = dialog.scrollWidth > dialog.clientWidth ? ['the sheet scrolls sideways'] : []
    for (const el of dialog.querySelectorAll('button, input:not(.sr-only), select, label:has(.sr-only)')) {
      const r = (el.closest('label') ?? el).getBoundingClientRect()
      if (r.width < 44 || r.height < 44) out.push(`small: ${el.textContent} ${r.width}×${r.height}`)
      if (el.tagName !== 'SELECT' && el.scrollWidth > el.clientWidth + 1) out.push(`cut off: ${el.textContent}`)
    }
    return out
  })
  expect(problems).toEqual([])
})

const add = (page: Page) => page.getByRole('button', { name: 'Add event' }).click()

/** Close the card, then tap where the event should be: a hidden event would not react. */
async function expectTappable(page: Page, title: string) {
  await settledView(page)
  await page.getByTestId('selection-card').getByRole('button', { name: 'Dismiss' }).click()
  // Both move the lanes: the closing card, and bringing a changed lane into view (0.7 s).
  await expect(page.getByTestId('selection-card')).toHaveCount(0)
  await page.waitForFunction(() => window.__cohistory!.ui.getState().revealLaneId === null)
  const added = (await getDoc(page)).events.find((e) => e.title === title)!
  await tapEvent(page, added.id)
  await expect(page.getByTestId('selection-card')).toContainText(title)
  return added
}

test('add an event: it lands in the year on screen and is visible at once', async ({ page }) => {
  await open(page)
  await page.getByRole('button', { name: 'Jump to a year' }).click()
  await page.getByRole('textbox', { name: 'Year' }).fill('1846')
  await page.getByRole('button', { name: 'Go', exact: true }).click()
  await settledView(page)
  await add(page)
  await expect(page.getByRole('textbox', { name: 'Date' })).toHaveValue('1846')
  await expect(page.getByRole('button', { name: 'Save', exact: true })).toBeDisabled()
  await shot(page, 'add-event')
  await page.getByLabel('Title').fill('Oregon Treaty signed')
  await expect(page.getByLabel('Category')).toContainText('Automatic: Treaty')
  await page.keyboard.press('Enter')
  await expect(page.getByTestId('toast')).toContainText('Added “Oregon Treaty signed”')
  expect(await expectTappable(page, 'Oregon Treaty signed')).toMatchObject({ kind: 'point', date: { year: 1846 }, laneId: 'lane_france' })
  await page.waitForTimeout(700) // autosave
  await open(page)
  expect((await getDoc(page)).events.some((e) => e.title === 'Oregon Treaty signed')).toBe(true)
})

test('a new event stays visible with centuries on screen, and far outside the view', async ({ page }) => {
  await open(page)
  await page.evaluate(() => window.__cohistory!.store.getState().setView(1, 0))
  await add(page)
  await page.getByLabel('Title').fill('Seen from afar')
  await page.keyboard.press('Enter')
  await expectTappable(page, 'Seen from afar')
  expect((await settledView(page)).ppy).toBe(1) // important enough: no need to zoom in

  await add(page)
  await page.getByLabel('Title').fill('Caesar dies')
  await page.getByRole('textbox', { name: 'Date' }).fill('44')
  await page.getByRole('button', { name: 'Date: BCE' }).click()
  await page.getByRole('radio', { name: 'Detail' }).check({ force: true })
  await page.getByRole('button', { name: 'Save', exact: true }).click()
  expect(await expectTappable(page, 'Caesar dies')).toMatchObject({ date: { year: -43 } })
})

test('add from a lane, to a sub-lane of a collapsed one, and to a new lane', async ({ page }) => {
  await open(page)
  await openLane(page, 'India')
  await page.getByRole('button', { name: 'Add an event here' }).click()
  await expect(page.getByLabel('Lane', { exact: true })).toHaveValue('lane_india')
  await page.getByLabel('Title').fill('First railway')
  await page.keyboard.press('Enter')
  await expectTappable(page, 'First railway')

  await add(page)
  await expect(page.getByLabel('Lane', { exact: true })).toHaveValue('lane_india') // that of the selected event
  await page.getByLabel('Lane', { exact: true }).selectOption({ label: 'Habsburg Empire › Hungary' })
  await page.getByLabel('Title').fill('Buda siege')
  await page.keyboard.press('Enter')
  await expectTappable(page, 'Buda siege')

  await add(page)
  await page.getByLabel('Lane', { exact: true }).selectOption({ label: 'New lane' })
  await page.getByLabel('New lane name').fill('Japan')
  await page.getByLabel('Title').fill('Perry arrives')
  await page.keyboard.press('Enter')
  await expectTappable(page, 'Perry arrives')
  expect(await laneTitles(page)).toContain('Japan')
})
