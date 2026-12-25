import { readFileSync } from 'node:fs'
import { expect, open, test } from './helpers'

// Every other browser test runs under the same headers and fails on a console
// error, which is how a blocked script, style or request would show up.

test('pages carry the security headers, and other sites are out of reach', async ({ page, errors }) => {
  const response = (await page.goto('/'))!
  expect(response.headers()['content-security-policy']).toContain("default-src 'self'")
  expect(response.headers()['x-content-type-options']).toBe('nosniff')
  await open(page)
  await page.route(/^https:/, (r) => r.fulfill({ json: {}, headers: { 'access-control-allow-origin': '*' } }))
  const reach = (url: string) => page.evaluate((u) => fetch(u).then(() => true, () => false), url)
  expect(await reach('https://www.wikidata.org/w/api.php')).toBe(true)
  expect(await reach('https://query.wikidata.org/sparql')).toBe(true)
  expect(await reach('https://example.com/')).toBe(false)
  expect(errors.length).toBeGreaterThan(0)
  errors.length = 0 // the refusal we provoked
})

test('a link to the site shows a preview with a picture that exists', async ({ page }) => {
  await open(page)
  const image = await page.locator('meta[property="og:image"]').getAttribute('content')
  const file = await page.request.get(new URL(image!).pathname)
  expect(file.headers()['content-type']).toBe('image/png')
})

test('hosting neither disguises a missing file nor lets browsers keep it', () => {
  // Both rules once turned a file missing during a deployment into a lasting blank page.
  expect(readFileSync('wrangler.jsonc', 'utf8')).not.toContain('"not_found_handling"')
  expect(readFileSync('public/_headers', 'utf8')).not.toMatch(/^\s+Cache-Control/m)
})
