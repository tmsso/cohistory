import { expect, laneTitles, open, removeLane, settledView, shot, tapEvent, test } from './helpers'
import type { Page } from '@playwright/test'

/** Visible controls whose hit box is under 44×44 px. */
const smallTargets = (page: Page) =>
  page.evaluate(() => {
    const scope = document.querySelector('dialog[open]') ?? document
    return [...scope.querySelectorAll('button, a, [role=slider], input:not([type=file]):not(.sr-only)')]
      .map((el) => {
        const label = el.closest('label') // a labelled checkbox is as big as its label
        const r = (label ?? el).getBoundingClientRect()
        return { name: el.getAttribute('aria-label') ?? el.textContent, w: Math.round(r.width), h: Math.round(r.height) }
      })
      .filter((b) => b.w > 0 && (b.w < 44 || b.h < 44))
  })

test('every control is at least 44×44, on every screen', async ({ page }) => {
  await open(page)
  await page.getByRole('button', { name: 'Expand Habsburg Empire' }).click()
  expect(await smallTargets(page)).toEqual([])
  await shot(page, 'touch-expanded')
  await tapEvent(page, 'ev_fr_republic')
  expect(await smallTargets(page), 'selection card').toEqual([])
  await page.getByRole('button', { name: /Compare one year/ }).click()
  expect(await smallTargets(page), 'compare panel').toEqual([])
  await page.getByRole('button', { name: 'Menu' }).click()
  expect(await smallTargets(page), 'menu').toEqual([])
  await page.getByRole('button', { name: 'Close' }).last().click()
  await page.getByRole('button', { name: 'Find an event' }).click()
  await page.getByRole('searchbox').fill('re')
  expect(await smallTargets(page), 'search sheet').toEqual([])
  await page.getByRole('button', { name: 'Close' }).last().click()
  await page.getByRole('button', { name: 'Jump to a year' }).click()
  expect(await smallTargets(page), 'jump sheet').toEqual([])
})

test('text size scales labels and canvas, and persists', async ({ page }) => {
  await open(page)
  const height = () => page.getByTestId('lane-title').first().evaluate((el) => parseFloat(getComputedStyle(el).fontSize))
  const pixels = () => page.evaluate(() => document.querySelector<HTMLCanvasElement>('[data-testid="timeline-canvas"]')!.toDataURL())
  const [h, px] = [await height(), await pixels()]
  await page.getByRole('button', { name: 'Menu' }).click()
  await page.getByRole('radio', { name: 'Largest' }).check({ force: true })
  await page.getByRole('button', { name: 'Close' }).click()
  expect(await height()).toBeCloseTo(h * 1.3, 1)
  expect(await pixels()).not.toBe(px)
  await shot(page, 'largest-text')
  const clippedLabels = () => page.evaluate(() =>
    [...document.querySelectorAll('[data-testid=lane-title], [data-testid=dock] button')]
      .filter((el) => el.scrollWidth > el.clientWidth + 1)
      .map((el) => el.textContent),
  )
  const dockFits = () => page.getByTestId('dock').evaluate((el) => el.scrollWidth <= el.clientWidth)
  expect(await clippedLabels(), 'text wider than its box').toEqual([])
  expect(await dockFits()).toBe(true)
  await open(page)
  expect(await height()).toBeCloseTo(h * 1.3, 1)
  // Hungarian words are longer
  await page.getByRole('button', { name: 'Menu' }).click()
  await page.getByRole('radio', { name: 'Magyar' }).check({ force: true })
  await page.getByRole('button', { name: 'Bezárás' }).click()
  expect(await clippedLabels(), 'Hungarian text wider than its box').toEqual([])
  expect(await dockFits()).toBe(true)
  await shot(page, 'hu-largest-dock')
})

test('nothing sits under a notch or home indicator', async ({ page }) => {
  await open(page)
  // Chromium can emulate the insets a real phone reports.
  const cdp = await page.context().newCDPSession(page)
  await cdp.send('Emulation.setSafeAreaInsetsOverride', { insets: { top: 47, bottom: 34, left: 0, right: 0 } })
  const vh = page.viewportSize()!.height
  await expect.poll(async () => {
    const menu = (await page.getByRole('button', { name: 'Menu' }).boundingBox())!
    const fit = (await page.getByTestId('fit').boundingBox())!
    return menu.y >= 47 && fit.y + fit.height <= vh - 34
  }).toBe(true)
})

test.describe('installed app', () => {
  test.use({ serviceWorkers: 'allow' })

  test('works offline after the first load, edits included', async ({ page, context }) => {
    await open(page)
    await page.evaluate(() => navigator.serviceWorker.ready)
    await removeLane(page, 'India')
    await settledView(page)
    await page.waitForTimeout(700) // autosave debounce
    await context.setOffline(true)
    await open(page)
    expect(await laneTitles(page)).not.toContain('India')
    expect(await laneTitles(page)).toHaveLength(5)
    // the bundled font must come from the cache too
    expect(await page.evaluate(() => document.fonts.ready.then(() => document.fonts.check('600 12px "Inter Variable"')))).toBe(true)
    await tapEvent(page, 'ev_fr_republic')
    await expect(page.getByTestId('selection-card')).toBeVisible()
  })

  test('Chromium reports no installability problems', async ({ page }) => {
    await open(page)
    await page.evaluate(() => navigator.serviceWorker.ready)
    const cdp = await page.context().newCDPSession(page)
    const { installabilityErrors } = await cdp.send('Page.getInstallabilityErrors')
    // Playwright contexts are incognito-like, which Chromium reports but users don't have.
    expect(installabilityErrors.filter((e) => e.errorId !== 'in-incognito')).toEqual([])
  })
})
