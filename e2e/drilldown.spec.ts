import { expect, laneTitles, open, tapEvent, test, view } from './helpers'

const TOP = ['France', 'German States', 'Habsburg Empire', 'Italian States', 'Britain & Ireland', 'India']

test('expand, add a sub-lane, collapse without moving the view', async ({ page }) => {
  await open(page)
  expect(await laneTitles(page)).toEqual(TOP)
  await expect(page.locator('button[aria-label^="Expand"]')).toHaveCount(1)
  const before = await view(page)

  await page.getByRole('button', { name: 'Expand Habsburg Empire' }).click()
  const expanded = [...TOP.slice(0, 2), 'Vienna Court', 'Hungary', ...TOP.slice(3)]
  await expect.poll(() => laneTitles(page)).toEqual(expanded)

  await page.getByRole('button', { name: 'Add sub-lane to Habsburg Empire' }).click()
  await page.keyboard.type('Bohemia')
  await page.keyboard.press('Enter')
  await expect.poll(() => laneTitles(page)).toContain('Bohemia')

  await page.getByRole('button', { name: 'Collapse Habsburg Empire' }).click()
  await expect.poll(() => laneTitles(page)).toEqual(TOP)
  const after = await view(page)
  expect([after.ppy, after.panX]).toEqual([before.ppy, before.panX])

  await tapEvent(page, 'ev_at_hungary') // pooled child event stays selectable
  await expect(page.getByTestId('selection-card')).toContainText('Hungarian Revolution')
})
