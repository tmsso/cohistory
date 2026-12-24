import { expect, getDoc, laneTitles, open, shot, tapEvent, test, view } from './helpers'

test('removing a lane can be undone, back to its original place', async ({ page }) => {
  await open(page)
  const doc = await getDoc(page)
  const titles = await laneTitles(page)
  await page.getByRole('button', { name: 'Remove German States' }).click({ force: true })
  const toast = page.getByTestId('toast')
  await expect(toast).toContainText('Removed “German States”')
  await shot(page, 'undo')
  await toast.getByRole('button', { name: 'Undo' }).click()
  expect(await getDoc(page)).toEqual(doc)
  await expect.poll(() => laneTitles(page)).toEqual(titles)
  await expect(toast).toHaveCount(0)
})

test('another edit withdraws the undo offer', async ({ page }) => {
  await open(page)
  await page.getByRole('button', { name: 'Remove German States' }).click({ force: true })
  // the toast floats over the last rows; they must be scrollable into the clear
  await page.getByTestId('lane-title').first().hover()
  await page.mouse.wheel(0, 400)
  await page.getByRole('button', { name: 'Add lane' }).click()
  await expect(page.getByTestId('toast')).toHaveCount(0, { timeout: 1000 })
})

test('fit animates and lands exactly on the fitted view', async ({ page }) => {
  await open(page)
  const fitted = await view(page)
  await page.getByRole('button', { name: 'Zoom in' }).click()
  await page.getByRole('button', { name: 'Zoom in' }).click() // quick taps add up
  await expect.poll(async () => (await view(page)).ppy).toBeCloseTo(fitted.ppy * 1.6 * 1.6, 3)
  await page.evaluate(() => {
    const seen: number[] = []
    ;(window as any).seen = seen
    window.__cohistory!.store.subscribe((s) => seen.push(s.ppy))
  })
  await page.getByTestId('fit').click()
  await expect.poll(async () => (await view(page)).ppy).toBeCloseTo(fitted.ppy, 5)
  expect(await page.evaluate(() => new Set((window as any).seen).size)).toBeGreaterThan(3)
})

test('header rows stay aligned with canvas rows after a lane change', async ({ page }) => {
  await open(page)
  await page.getByRole('button', { name: 'Remove France' }).click({ force: true })
  await page.waitForTimeout(350)
  await tapEvent(page, 'ev_in_sikh') // a tap at computed geometry must hit
  await expect(page.getByTestId('selection-card')).toContainText('Second Anglo-Sikh War')
})

test('the card links out to an encoded search in a new tab', async ({ page }) => {
  await open(page)
  await tapEvent(page, 'ev_gb_famine')
  const link = page.getByRole('link', { name: 'Wikipedia' })
  await expect(link).toHaveAttribute('href', 'https://en.wikipedia.org/w/index.php?search=Great+Famine')
  await expect(link).toHaveAttribute('target', '_blank')
  await expect(page.getByRole('link', { name: 'Web search' })).toHaveAttribute('href', /Great\+Famine\+1845/)
  await page.waitForTimeout(250)
  await shot(page, 'card')
})

test('resetting to the demo is undoable', async ({ page }) => {
  await open(page)
  await page.getByRole('button', { name: 'Remove France' }).click({ force: true })
  await page.getByRole('button', { name: 'Menu' }).click()
  await page.getByRole('button', { name: /Start over/ }).click()
  await expect.poll(() => laneTitles(page)).toContain('France')
  await page.getByRole('button', { name: 'Undo' }).click()
  await expect.poll(() => laneTitles(page)).not.toContain('France')
})

test.describe('first run', () => {
  test.use({ firstRun: true })
  test('tips show once; one tap closes them and still does its job', async ({ page }) => {
    await open(page)
    const tips = page.getByTestId('onboarding')
    await expect(tips).toBeVisible()
    await page.waitForTimeout(250)
    await shot(page, 'onboarding')
    await tapEvent(page, 'ev_gb_famine')
    await expect(tips).toHaveCount(0)
    await expect(page.getByTestId('selection-card')).toBeVisible()
    await open(page)
    await expect(tips).toHaveCount(0)
    await page.getByRole('button', { name: 'Menu' }).click()
    await page.getByRole('button', { name: /Show tips/ }).click()
    await expect(tips).toBeVisible()
  })
})
