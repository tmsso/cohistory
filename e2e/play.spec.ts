import { en, hu } from '../src/i18n/strings'
import { expect, getDoc, open, poll, settledView, shot, test, view } from './helpers'
import type { Page } from '@playwright/test'

const enter = async (page: Page) => {
  await page.getByRole('button', { name: 'Menu' }).click()
  await page.getByRole('button', { name: /^Play/ }).click()
  await expect(page.getByTestId('play-panel')).toBeVisible()
}
/** The right answer, read from the app. */
const solution = (page: Page) =>
  page.evaluate(() => {
    const { questions, round } = window.__cohistory!.play.getState()
    const q = questions[round]
    const year = (e: Extract<typeof q, { game: 'year' }>['event']) => (e.kind === 'point' ? e.date.year : e.start.year)
    if (q.game === 'year') return { year: year(q.event), order: '' }
    const [a, b] = q.pair.map(year)
    return { year: 0, order: a === b ? 'same' : a < b ? 'first' : 'second' }
  })
/** A spot on the visible part of the timeline; the canvas itself may be scrolled. */
const board = async (page: Page) => ({
  x: (await page.getByTestId('timeline-canvas').boundingBox())!.x,
  y: (await page.getByRole('main').boundingBox())!.y + 90,
})
const tapYear = async (page: Page, year: number) => {
  const v = await settledView(page)
  await page.mouse.click((await board(page)).x + (year + 0.5 - 1800) * v.ppy - v.panX, (await board(page)).y)
}

test('guess the year: three grades of answer, a result, and a record that lasts', async ({ page }) => {
  await open(page)
  await enter(page)
  await shot(page, 'play-choose')
  await page.getByRole('button', { name: /Guess the year/ }).click()
  const panel = page.getByTestId('play-panel')

  // exact, by tapping the timeline itself
  let { year } = await solution(page)
  await tapYear(page, year)
  await expect(page.getByRole('button', { name: `Guess ${year}` })).toBeVisible()
  await shot(page, 'play-question')
  await page.getByRole('button', { name: `Guess ${year}` }).click()
  await expect(panel).toContainText('Exactly right! +15')
  await shot(page, 'play-exact')
  // the marker stays where it was guessed, whatever is tapped now
  await tapYear(page, year - 2)
  await expect(panel).toContainText('Exactly right!')
  await page.getByRole('button', { name: 'Next' }).click()

  // three years off, by the arrows
  ;({ year } = await solution(page))
  await tapYear(page, year)
  for (let i = 0; i < 3; i++) await page.getByRole('button', { name: 'Next year' }).click()
  await page.getByRole('button', { name: `Guess ${year + 3}` }).click()
  await expect(panel).toContainText('Off by 3: +8')
  await page.getByRole('button', { name: 'Next', exact: true }).click()

  // a century out: kind words, no points
  ;({ year } = await solution(page))
  await page.evaluate((y) => window.__cohistory!.setCompareYear(y), year - 40)
  await page.getByRole('button', { name: `Guess ${year - 40}` }).click()
  await expect(panel).toContainText('Right neighbourhood. Off by 40 years.')
  await expect(panel).toContainText('Score: 23')
  for (let i = 0; i < 2; i++) {
    await page.getByRole('button', { name: 'Next', exact: true }).click()
    await page.evaluate((y) => window.__cohistory!.setCompareYear(y), (await solution(page)).year - 500)
    await page.getByRole('button', { name: /^Guess \d/ }).click()
    await expect(panel).toContainText('Off by 500 years')
  }
  await page.getByRole('button', { name: 'See the result' }).click()
  await expect(panel).toContainText('23 points')
  await expect(panel).toContainText('A new personal best!')
  await shot(page, 'play-result')

  await open(page)
  await enter(page)
  await expect(page.getByRole('button', { name: /Guess the year/ })).toContainText('Best: 23')
  await expect(panel).toContainText('Exact years guessed: 1')
})

test('the event being asked about is not on the board until answered', async ({ page }) => {
  await open(page)
  await enter(page)
  await page.getByRole('button', { name: /Guess the year/ }).click()
  await settledView(page)
  // Ask about an event with a row to itself, so no neighbour covers the spot.
  const target = await page.evaluate(() => {
    const h = window.__cohistory!
    const event = h.store.getState().doc.events.find((e) => e.id === 'ev_fr_republic')!
    h.play.setState({ questions: [{ game: 'year', event }], round: 0 })
    return h.boxes().find((b) => b.id === event.id)!
  })
  const pixels = () =>
    page.evaluate(({ x, y, w, h }) => {
      const c = document.querySelector<HTMLCanvasElement>('[data-testid="timeline-canvas"]')!
      const k = c.width / c.clientWidth
      const data = c.getContext('2d')!.getImageData((x + w / 2 - 2) * k, (y + h / 2 - 2) * k, 4 * k, 4 * k).data
      return Math.max(...data.filter((_, i) => i % 4 !== 3))
    }, target)
  // Put the marker away from the event, so only the event could light up its pixels.
  await page.evaluate(() => window.__cohistory!.setCompareYear(1700))
  await poll(pixels).toBeLessThan(120)
  await page.getByRole('button', { name: /^Guess \d/ }).click()
  await poll(pixels).toBeGreaterThan(120)
})

test('quick taps across two questions are not taken for a double tap', async ({ page }) => {
  await open(page)
  await enter(page)
  await page.getByRole('button', { name: /Guess the year/ }).click()
  await settledView(page)
  await page.getByRole('button', { name: /^Guess \d/ }).click()
  await expect(page.getByRole('button', { name: 'Next', exact: true })).toBeVisible()
  const { ppy } = await view(page)
  const c = await board(page)
  const next = (await page.getByRole('button', { name: 'Next', exact: true }).boundingBox())!
  const t0 = Date.now()
  await page.mouse.click(c.x + 150, c.y)
  await page.mouse.click(next.x + next.width / 2, next.y + next.height / 2)
  await page.mouse.click(c.x + 150, c.y)
  test.skip(Date.now() - t0 > 250, 'machine too slow for this to be a double tap')
  await page.waitForTimeout(100)
  expect((await view(page)).ppy).toBeCloseTo(ppy, 5)
})

test('which came first: right and wrong answers both show the dates', async ({ page }) => {
  await open(page)
  await enter(page)
  await page.getByRole('button', { name: /Which came first/ }).click()
  const panel = page.getByTestId('play-panel')
  const options = panel.locator('button')
  const index = { first: 0, second: 1, same: 2 } as Record<string, number>
  await shot(page, 'play-order')
  await options.nth(index[(await solution(page)).order]).click()
  await expect(panel).toContainText('That’s right! +5')
  await shot(page, 'play-order-right')
  await page.getByRole('button', { name: 'Next', exact: true }).click()
  await options.nth((index[(await solution(page)).order] + 1) % 3).click()
  await expect(panel).toContainText('Not this time')
  await expect(panel.locator('[data-right="true"]')).toHaveCount(1)
  await expect(panel).toContainText('Score: 5')
})

test('leaving restores the exact view, and a reload mid-game does too', async ({ page }) => {
  await open(page)
  await page.getByRole('button', { name: 'Expand Habsburg Empire' }).click()
  await page.getByRole('button', { name: 'Zoom in' }).click()
  await settledView(page)
  const before = await view(page)
  const doc = await getDoc(page)
  await page.waitForTimeout(700) // autosave
  await enter(page)
  await page.getByRole('button', { name: /Guess the year/ }).click()
  await settledView(page)
  expect((await view(page)).ppy).not.toBeCloseTo(before.ppy, 1)
  // exploring controls are gone
  await expect(page.getByRole('button', { name: 'Menu' })).toHaveCount(0)
  await expect(page.getByRole('button', { name: /Compare one year/ })).toHaveCount(0)
  await page.getByRole('button', { name: /^Guess \d/ }).click()
  await page.getByRole('button', { name: 'Exit' }).click()
  expect(await view(page)).toEqual(before)
  expect(await getDoc(page)).toEqual(doc)
  await expect(page.getByTestId('play-panel')).toHaveCount(0)
  await expect(page.getByTestId('compare-panel')).toHaveCount(0)

  await enter(page)
  await settledView(page)
  await page.waitForTimeout(700)
  await open(page)
  expect(await view(page)).toEqual(before)
})

test.describe('in Hungarian', () => {
  test.use({ locale: 'hu-HU' })
  test('the games are translated', async ({ page }) => {
    await open(page)
    await page.getByRole('button', { name: hu.menu }).click()
    await page.getByRole('button', { name: new RegExp(`^${hu.play}`) }).click()
    await page.getByRole('button', { name: new RegExp(hu.playYear) }).click()
    await page.getByRole('button', { name: /^Tippem/ }).click()
    const text = await page.locator('body').innerText()
    for (const key of ['playNext', 'playWhen', 'playWhenBegan', 'playExit', 'play'] as const) {
      expect(text.split('\n')).not.toContain(en[key])
    }
    await shot(page, 'play-hu')
  })
})
