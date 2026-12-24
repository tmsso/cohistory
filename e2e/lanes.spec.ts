import { boxes, expect, getDoc, laneTitles, open, poll, openLane, shot, test } from './helpers'

test('rename and duplicate from the lane sheet', async ({ page }) => {
  await open(page)
  await openLane(page, 'India')
  await expect(page.getByLabel('Lane name')).toBeVisible()
  await shot(page, 'lane-sheet')
  await page.getByLabel('Lane name').fill('South Asia')
  await page.getByRole('button', { name: 'Rename' }).click()
  await poll(() => laneTitles(page)).toContain('South Asia')
  await openLane(page, 'South Asia')
  await page.getByRole('button', { name: 'Duplicate' }).click()
  await poll(() => laneTitles(page)).toContain('South Asia (copy)')
})

test('split moves only the picked events', async ({ page }) => {
  await open(page)
  await openLane(page, 'France')
  await page.getByRole('button', { name: /Move events/ }).click()
  await expect(page.getByRole('button', { name: 'Move 0' })).toBeDisabled()
  await page.getByLabel(/Coup of 2 December/).check()
  await page.getByLabel(/June Days/).check()
  await page.getByLabel('New lane name').fill('Paris')
  await shot(page, 'split')
  await page.getByRole('button', { name: 'Move 2' }).click()
  await poll(() => laneTitles(page)).toContain('Paris')
  const doc = await getDoc(page)
  const paris = doc.lanes.find((l) => l.title === 'Paris')!
  expect(doc.events.filter((e) => e.laneId === paris.id)).toHaveLength(2)
  expect(doc.events.filter((e) => e.laneId === 'lane_france')).toHaveLength(5)
})

test('merge packs overlapping spans on separate rows; undo restores both lanes', async ({ page }) => {
  await open(page)
  const before = await getDoc(page)
  await openLane(page, 'Italian States')
  await page.getByRole('button', { name: /Merge with/ }).click()
  await page.getByRole('button', { name: 'German States', exact: true }).click()
  await expect(page.getByRole('radio', { name: 'German States' })).toBeChecked() // the higher lane by default
  await page.getByRole('button', { name: 'Merge', exact: true }).click()
  await poll(() => laneTitles(page)).not.toContain('Italian States')
  const placed = await boxes(page)
  const row = (id: string) => placed.find((b) => b.id === id)!
  expect(row('ev_it_war').rowId).toBe('lane_german')
  expect(row('ev_it_war').subRow).not.toBe(row('ev_de_frankfurt').subRow)
  await shot(page, 'merged')
  await page.getByRole('button', { name: 'Undo' }).click()
  expect(await getDoc(page)).toEqual(before)
})

test('a sub-lane can be added to any lane, whose own events stay visible', async ({ page }) => {
  await open(page)
  await openLane(page, 'France')
  await page.getByRole('button', { name: 'Add a sub-lane' }).click()
  await page.keyboard.type('Algeria')
  await page.keyboard.press('Enter')
  await poll(() => laneTitles(page)).toEqual(expect.arrayContaining(['General', 'Algeria']))
  expect((await boxes(page)).filter((b) => b.rowId === 'lane_france')).toHaveLength(7)
  await shot(page, 'own-row')
})

test('dragging a handle reorders and does not open the sheet', async ({ page }) => {
  await open(page)
  const from = (await page.locator('[data-handle]').nth(0).boundingBox())!
  const to = (await page.getByTestId('lane-header').nth(1).boundingBox())!
  await page.mouse.move(from.x + 8, from.y + from.height / 2)
  await page.mouse.down()
  await page.mouse.move(from.x + 8, to.y + to.height - 4, { steps: 6 })
  await page.mouse.up()
  await poll(async () => (await laneTitles(page))[0]).toBe('German States')
  await expect(page.getByRole('dialog')).toHaveCount(0)
})
