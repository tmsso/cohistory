import { readFileSync } from 'node:fs'
import { boxes, expect, getDoc, laneTitles, open, openLane, poll, settledView, shot, test } from './helpers'
import type { Page } from '@playwright/test'

const rows: { e: { value: string } }[] = JSON.parse(
  readFileSync(new URL('../src/adapters/fixtures/japan.json', import.meta.url), 'utf8'),
)
const search = [
  { id: 'Q17', label: 'Japan', description: 'island country in East Asia' },
  { id: 'Q188712', label: 'Empire of Japan', description: 'empire in the Asia-Pacific region, 1868–1947' },
  { id: 'Q174933', label: 'Japan', description: 'British band' },
]

/** Stand-ins for both Wikidata services. `state` can be changed mid-test. */
async function fakeWikidata(page: Page) {
  const state = { bindings: rows as unknown[], queries: [] as string[] }
  await page.route('https://www.wikidata.org/w/api.php**', (r) => {
    const params = new URL(r.request().url()).searchParams
    if (params.get('action') === 'wbgetclaims') return r.fulfill({ json: { claims: { P625: [{}] } } })
    return r.fulfill({ json: { search: params.get('search')!.startsWith('Jap') ? search : [] } })
  })
  await page.route('https://query.wikidata.org/**', (r) => {
    state.queries.push(new URL(r.request().url()).searchParams.get('query')!)
    return r.fulfill({ json: { results: { bindings: state.bindings } } })
  })
  return state
}

async function pickJapan(page: Page) {
  await page.getByRole('button', { name: 'From Wikidata' }).click()
  await page.getByRole('searchbox').fill('Japan')
  await page.getByTestId('entity').first().click()
}
async function importJapan(page: Page) {
  await pickJapan(page)
  await page.getByRole('textbox', { name: 'From' }).fill('1600')
  await page.getByRole('textbox', { name: 'To' }).fill('1900')
  await page.getByRole('button', { name: 'Add lane with events' }).click()
  await expect(page.getByRole('dialog')).toBeHidden()
}
const japanEvents = async (page: Page) => {
  const doc = await getDoc(page)
  const lane = doc.lanes.find((l) => l.source?.id === 'Q17')
  return doc.events.filter((e) => e.laneId === lane?.id)
}

test('search, choose, set years: a filled lane appears, survives reload, and can be undone', async ({ page }) => {
  const state = await fakeWikidata(page)
  await open(page)
  await page.getByRole('button', { name: 'From Wikidata' }).click()
  await page.getByRole('searchbox').fill('xyzzy')
  await expect(page.getByText('Nothing found')).toBeVisible()
  await page.getByRole('searchbox').fill('Japan')
  await expect(page.getByTestId('entity')).toHaveCount(3)
  await expect(page.getByText('British band')).toBeVisible() // enough to tell them apart
  await shot(page, 'import-search')
  await page.getByTestId('entity').first().click()
  const from = page.getByRole('textbox', { name: 'From' })
  const go = page.getByRole('button', { name: 'Add lane with events' })
  await expect(from).toHaveValue('1840') // the demo's own years, rounded out
  await from.fill('1950')
  await expect(go).toBeDisabled() // ends before it begins
  await from.fill('1600')
  await page.getByRole('textbox', { name: 'To' }).fill('1900')
  await shot(page, 'import-range')
  await go.click()
  await expect(page.getByText(/Added “Japan” with 1\d\d events/)).toBeVisible()
  expect(state.queries[0]).toContain('"1901-01-01')
  await settledView(page)
  await expect(page.getByTestId('lane-title').getByText('Japan', { exact: true })).toBeInViewport()
  await shot(page, 'import-done')
  const count = (await japanEvents(page)).length
  expect(count).toBeGreaterThan(130)

  await page.getByRole('button', { name: 'Undo' }).click()
  expect(await laneTitles(page)).not.toContain('Japan')
  await importJapan(page)
  expect(state.queries).toHaveLength(1) // remembered answer
  await page.waitForTimeout(700) // autosave
  await page.unrouteAll()
  await page.route('https://*.wikidata.org/**', (r) => r.abort())
  await open(page) // a saved lane needs no network
  expect((await japanEvents(page)).length).toBe(count)
})

test('importing again updates the lane without duplicates and keeps notes', async ({ page }) => {
  const state = await fakeWikidata(page)
  state.bindings = rows.slice(0, 40)
  await open(page)
  await importJapan(page)
  const before = await japanEvents(page)
  await page.evaluate((id) => window.__cohistory!.store.getState().annotate(id, { note: 'mine' }), before[0].id)

  state.bindings = rows
  await pickJapan(page)
  await expect(page.getByRole('radio', { name: 'Update “Japan”' })).toBeChecked()
  await expect(page.getByRole('textbox', { name: 'From' })).toHaveValue('1600')
  await page.getByRole('button', { name: 'Update lane' }).click()
  await expect(page.getByText(/new events in “Japan”/)).toBeVisible()
  const after = await japanEvents(page)
  expect(after.length).toBeGreaterThan(before.length)
  expect(new Set(after.map((e) => e.sourceRef!.id)).size).toBe(after.length)
  expect(after.slice(0, before.length).map((e) => e.id)).toEqual(before.map((e) => e.id))
  expect((await laneTitles(page)).filter((x) => x === 'Japan')).toHaveLength(1)
  expect(await page.evaluate((id) => window.__cohistory!.store.getState().annotations[id]?.note, before[0].id)).toBe('mine')

  await pickJapan(page)
  await page.getByRole('radio', { name: 'Add as a separate lane' }).check()
  await page.getByRole('button', { name: 'Add lane with events' }).click()
  await poll(async () => (await laneTitles(page)).filter((x) => x === 'Japan').length).toBe(2)
})

test('a lane with more results can fetch the next page', async ({ page }) => {
  const state = await fakeWikidata(page)
  const many = Array.from({ length: 151 }, (_, i) => ({ ...rows[0], e: { value: `http://www.wikidata.org/entity/Q9${i}` } }))
  state.bindings = many
  await open(page)
  await importJapan(page)
  expect(await japanEvents(page)).toHaveLength(150)
  state.bindings = many.slice(150)
  await openLane(page, 'Japan')
  await page.getByRole('button', { name: 'Get more events' }).click()
  await poll(async () => (await japanEvents(page)).length).toBe(151)
  expect(state.queries.at(-1)).toContain('OFFSET 150')
  await openLane(page, 'Japan')
  await expect(page.getByRole('button', { name: 'Get more events' })).toHaveCount(0)
})

test('problems are explained and leave the timeline alone', async ({ page, errors }) => {
  const state = await fakeWikidata(page)
  await open(page)
  const before = await getDoc(page)
  await pickJapan(page)
  const go = page.getByRole('button', { name: 'Add lane with events' })
  state.bindings = []
  await go.click()
  await expect(page.getByText(/no matching events for “Japan”/)).toBeVisible()
  await page.getByRole('textbox', { name: 'From' }).fill('1700')
  await page.context().setOffline(true)
  await go.click()
  await expect(page.getByText(/No connection/)).toBeVisible()
  await shot(page, 'import-offline')
  await page.context().setOffline(false)

  // closing the sheet cancels a request that is still running
  await page.route('https://query.wikidata.org/**', () => {})
  await go.click()
  await expect(page.getByText(/up to half a minute/)).toBeVisible()
  await page.getByRole('button', { name: 'Close' }).click()
  await expect(page.getByRole('dialog')).toBeHidden()
  expect(await getDoc(page)).toEqual(before)
  errors.length = 0 // the browser logs the failed requests
})

/** Events placed within the visible stretch of time. */
const visibleEvents = async (page: Page) => {
  const { viewportWidth } = await settledView(page)
  return (await boxes(page)).filter((b) => b.x + b.w > 0 && b.x < viewportWidth).length
}
/** Look closely at the 1700s, where the demo has nothing. */
const zoomInto1700s = (page: Page) =>
  page.evaluate(() => {
    const s = window.__cohistory!.store.getState()
    s.markTouched()
    s.setView(20, (1700 - 1800) * 20)
  })

test('undoing an import, or starting over, never leaves an empty stretch of time', async ({ page }) => {
  await fakeWikidata(page)
  await open(page)
  await page.getByRole('button', { name: 'Zoom in' }).click()
  const before = await settledView(page)
  await importJapan(page)
  await zoomInto1700s(page)
  await page.getByRole('button', { name: 'Undo' }).click()
  const after = await settledView(page)
  expect(after.ppy).toBeCloseTo(before.ppy, 5) // exactly where it was before the import
  expect(after.panX).toBeCloseTo(before.panX, 5)

  await importJapan(page)
  await zoomInto1700s(page)
  await page.getByRole('button', { name: 'Menu' }).click()
  await page.getByRole('button', { name: /Start over/ }).click()
  expect(await visibleEvents(page)).toBeGreaterThan(15)
  // and undoing that returns to the close look at the 1700s
  await page.getByRole('button', { name: 'Undo' }).click()
  expect((await settledView(page)).ppy).toBeCloseTo(20, 5)
})
