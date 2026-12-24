import { readFile } from 'node:fs/promises'
import { expect, getDoc, laneTitles, open, settledView, shot, test, view } from './helpers'
import type { Page } from '@playwright/test'

const saved = (page: Page) => page.waitForTimeout(700) // debounce is 500ms

async function importJson(page: Page, content: string) {
  await page.getByRole('button', { name: 'Menu' }).click()
  await page.getByTestId('import-file').setInputFiles({
    name: 'x.json', mimeType: 'application/json', buffer: Buffer.from(content),
  })
}

test('lanes, view and expansion survive a reload', async ({ page }) => {
  await open(page)
  await page.getByRole('button', { name: 'Expand Habsburg Empire' }).click()
  await page.getByRole('button', { name: 'Remove India' }).click({ force: true })
  await page.getByRole('button', { name: 'Zoom in' }).click()
  await page.waitForTimeout(50) // let the zoom animation start
  const [doc, v] = [await getDoc(page), await settledView(page)]
  await saved(page)
  await open(page)
  expect(await getDoc(page)).toEqual(doc)
  const after = await view(page)
  expect(after).toEqual({ ...v, selectedId: null })
  expect(await laneTitles(page)).toContain('Hungary')
})

test('an edit made right before leaving is still saved', async ({ page }) => {
  await open(page)
  await page.getByRole('button', { name: 'Remove India' }).click({ force: true })
  await page.reload()
  await expect(page.locator('canvas')).toBeVisible()
  expect(await laneTitles(page)).not.toContain('India')
})

test('export then import restores the timeline', async ({ page }) => {
  await open(page)
  await page.getByRole('button', { name: 'Zoom in' }).click()
  const doc = await getDoc(page)
  await page.getByRole('button', { name: 'Menu' }).click()
  await shot(page, 'menu')
  const download = page.waitForEvent('download')
  await page.getByRole('button', { name: /Export timeline/ }).click()
  const file = await readFile(await (await download).path(), 'utf8')
  expect(JSON.parse(file).schemaVersion).toBe(1)

  await page.getByRole('button', { name: 'Remove France' }).click({ force: true })
  expect(await getDoc(page)).not.toEqual(doc)
  await importJson(page, file)
  await expect(page.getByTestId('toast')).toContainText('Imported')
  expect(await getDoc(page)).toEqual(doc)
})

test('bad imports are refused with a message and change nothing', async ({ page }) => {
  await open(page)
  const doc = await getDoc(page)
  for (const [content, message] of [
    ['{oops', 'not valid JSON'],
    ['{"schemaVersion":1,"doc":{}}', 'unchanged'],
    ['{"schemaVersion":7}', 'newer version'],
  ]) {
    await importJson(page, content)
    await expect(page.getByTestId('toast')).toContainText(message)
    expect(await getDoc(page)).toEqual(doc)
  }
  await shot(page, 'import-error')
})

test('an unreadable save is kept aside, not overwritten', async ({ page }) => {
  await open(page)
  const idb = (op: 'get' | 'put', key: string, value?: unknown) =>
    page.evaluate(
      ([op, key, value]) =>
        new Promise((resolve, reject) => {
          const req = indexedDB.open('keyval-store')
          req.onerror = () => reject(req.error)
          req.onupgradeneeded = () => req.result.createObjectStore('keyval')
          req.onsuccess = () => {
            const store = req.result.transaction('keyval', 'readwrite').objectStore('keyval')
            const r = op === 'get' ? store.get(key as string) : store.put(value, key as string)
            r.onsuccess = () => resolve(r.result)
          }
        }),
      [op, key, value] as const,
    )
  await saved(page) // otherwise the pending save would replace the garbage
  await idb('put', 'cohistory:doc', { schemaVersion: 1, doc: 'garbage' })
  await open(page)
  await expect(page.getByTestId('toast')).toContainText('could not be read')
  expect(await laneTitles(page)).toHaveLength(6)
  expect(await idb('get', 'cohistory:doc:rejected')).toEqual({ schemaVersion: 1, doc: 'garbage' })
})
