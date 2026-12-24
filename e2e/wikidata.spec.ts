import { readFileSync } from 'node:fs'
import { expect, open, poll, settledView, shot, tapEvent, test, view } from './helpers'
import type { Page, Route } from '@playwright/test'

const rows = (name: string) =>
  JSON.parse(readFileSync(new URL(`../src/adapters/fixtures/${name}.json`, import.meta.url), 'utf8'))
const answer = (bindings: unknown[]) => ({ json: { results: { bindings } } })

/** Call the adapter in the page; failures come back as their reason. */
const fetchJapan = (page: Page, refresh = false) =>
  page.evaluate(async (refresh) => {
    const query = { entityId: 'Q17', laneId: 'lane_x', from: 1600, to: 1900, page: 0 }
    try {
      return await window.__cohistory!.wikidata.fetchEvents(query, { refresh })
    } catch (e) {
      return (e as { reason?: string }).reason ?? String(e)
    }
  }, refresh)

test('a repeated request is answered from the cache, even after a reload', async ({ page }) => {
  let requests = 0
  await page.route('https://query.wikidata.org/**', (r) => (requests++, r.fulfill(answer(rows('japan')))))
  await open(page)
  const first = await fetchJapan(page)
  expect(typeof first === 'object' && first.events.length).toBeGreaterThan(130)
  await open(page)
  const second = await fetchJapan(page)
  expect(typeof second === 'object' && second.events.length).toBe((first as { events: unknown[] }).events.length)
  expect(requests).toBe(1)
  await fetchJapan(page, true)
  expect(requests).toBe(2)
})

test('failures are named, and never cached', async ({ page, errors }) => {
  await open(page)
  const respond = async (reply: (route: Route) => Promise<void>) => {
    await page.unrouteAll()
    await page.route('https://query.wikidata.org/**', reply)
  }
  await respond((r) => r.fulfill({ status: 429, body: 'slow down' }))
  expect(await fetchJapan(page)).toBe('busy')
  await respond((r) => r.fulfill({ status: 504, body: '' }))
  expect(await fetchJapan(page)).toBe('timeout')
  await respond((r) => r.fulfill({ body: '{"results":{"bindings":[{"e":' })) // cut off by Wikidata's own limit
  expect(await fetchJapan(page)).toBe('timeout')
  await respond((r) => r.fulfill({ json: { nonsense: true } }))
  expect(await fetchJapan(page)).toBe('failed')
  await respond((r) => r.abort())
  expect(await fetchJapan(page)).toBe('failed')
  await page.context().setOffline(true)
  expect(await fetchJapan(page)).toBe('offline')
  await page.context().setOffline(false)
  await respond((r) => r.fulfill(answer(rows('japan'))))
  expect(typeof (await fetchJapan(page))).toBe('object')
  errors.length = 0 // the browser itself logs each failed request
})

test('an imported event shows its description and links to its own article', async ({ page }) => {
  await page.route('https://query.wikidata.org/**', (r) => r.fulfill(answer(rows('japan'))))
  await open(page)
  const result = await fetchJapan(page)
  if (typeof result === 'string') throw new Error(result)
  await page.evaluate((events) => {
    const store = window.__cohistory!.store
    store.getState().setDoc({
      id: 'jp', title: 'Japan', events,
      lanes: [{ id: 'lane_x', kind: 'region', title: 'Japan', order: 0, parentId: null }],
    })
  }, result.events)
  await page.getByRole('button', { name: 'Fit' }).click()
  await settledView(page)
  await shot(page, 'japan-fit')
  const id = result.events.find((e) => e.sourceRef!.id === 'Q184963')!.id
  await tapEvent(page, id)
  const card = page.getByTestId('selection-card')
  await expect(card).toContainText('Edo period')
  await expect(card).toContainText('1603 – 1868')
  await expect(page.getByTestId('description')).not.toBeEmpty()
  await expect(card.getByRole('link', { name: /Wikipedia/ })).toHaveAttribute('href', 'https://en.wikipedia.org/wiki/Edo_period')
  await shot(page, 'japan-card')
})

test('zooming out stops shortly after everything fits', async ({ page }) => {
  await open(page)
  for (let i = 0; i < 12; i++) await page.getByRole('button', { name: 'Zoom out' }).click()
  await poll(async () => (await view(page)).ppy).toBeCloseTo(6, 1)
})
