// Batch 1 acceptance probe: drill-down expand/collapse on the Habsburg lane.
import { chromium } from 'playwright'

const url = process.argv[2] ?? 'http://localhost:5173'
const browser = await chromium.launch()
const page = await browser.newPage({
  viewport: { width: 390, height: 844 },
  hasTouch: true,
  deviceScaleFactor: 2,
})
const errors = []
page.on('console', (m) => m.type() === 'error' && errors.push(m.text()))
page.on('pageerror', (e) => errors.push(String(e)))

await page.goto(url, { waitUntil: 'networkidle' })
await page.waitForTimeout(400)

const headerTitles = async () =>
  page.$$eval('[data-testid="lane-header"]', (els) =>
    els.map((el) => el.querySelector('button span')?.textContent?.trim()),
  )

const fail = (msg) => {
  console.error(`  ✗ ${msg}`)
  process.exitCode = 1
}
const ok = (msg) => console.log(`  ✓ ${msg}`)

// 1. collapsed default: 6 rows, chevron only on Habsburg
let titles = await headerTitles()
titles.length === 6 ? ok(`6 lanes collapsed: ${titles.join(', ')}`) : fail(`expected 6 lanes, got ${titles.length}`)
const chevrons = await page.locator('button[aria-label^="Expand"]').allTextContents()
const chevronLabels = await page.locator('button[aria-label^="Expand"]').evaluateAll((els) => els.map((e) => e.getAttribute('aria-label')))
chevronLabels.length === 1 && chevronLabels[0] === 'Expand Habsburg Empire'
  ? ok('chevron only on Habsburg Empire')
  : fail(`chevrons: ${JSON.stringify(chevronLabels)}`)
await page.screenshot({ path: 'review/drill/1-collapsed.png' })

// axis reference strip to prove ppy/panX unchanged by expand/collapse
const axisBefore = await page.screenshot({ clip: { x: 124, y: 100, width: 266, height: 40 } })

// 2. expand
await page.click('button[aria-label="Expand Habsburg Empire"]')
await page.waitForTimeout(300)
titles = await headerTitles()
const idxV = titles.indexOf('Vienna Court')
const idxH = titles.indexOf('Hungary')
titles.length === 7 && idxV !== -1 && idxH === idxV + 1 && !titles.includes('Habsburg Empire')
  ? ok(`expanded: parent row replaced by children in order (${titles.join(', ')})`)
  : fail(`expanded titles wrong: ${titles.join(', ')}`)
;(await page.locator('button[aria-label="Collapse Habsburg Empire"]').count()) === 1
  ? ok('collapse rail present')
  : fail('no collapse rail')
await page.screenshot({ path: 'review/drill/2-expanded.png' })

// 3. add a sub-lane from the rail
await page.click('button[aria-label="Add sub-lane to Habsburg Empire"]')
await page.waitForTimeout(200)
await page.keyboard.type('Bohemia')
await page.keyboard.press('Enter')
await page.waitForTimeout(300)
titles = await headerTitles()
titles.includes('Bohemia') && titles.length === 8
  ? ok('sub-lane "Bohemia" created inside the expanded group')
  : fail(`after add: ${titles.join(', ')}`)
await page.screenshot({ path: 'review/drill/3-sublane-added.png' })

// 4. collapse restores the pooled row
await page.click('button[aria-label="Collapse Habsburg Empire"]')
await page.waitForTimeout(300)
titles = await headerTitles()
titles.length === 6 && titles.includes('Habsburg Empire')
  ? ok('collapse restores the pooled parent row')
  : fail(`after collapse: ${titles.join(', ')}`)
const axisAfter = await page.screenshot({ clip: { x: 124, y: 100, width: 266, height: 40 } })
Buffer.compare(axisBefore, axisAfter) === 0
  ? ok('event strip pixel-identical after expand→collapse (ppy/panX untouched)')
  : fail('event strip changed across expand/collapse')
await page.screenshot({ path: 'review/drill/4-recollapsed.png' })

// 5. pooled hit-test: tap the Hungarian Revolution span in the pooled row
const canvas = await page.locator('canvas').boundingBox()
const rows = await page.$$eval('[data-testid="lane-header"]', (els) =>
  els.map((el) => {
    const r = el.getBoundingClientRect()
    return { top: r.top, height: r.height, title: el.querySelector('button span')?.textContent }
  }),
)
const hb = rows.find((r) => r.title === 'Habsburg Empire')
let selected = null
for (const f of [0.75, 0.5, 0.25]) {
  await page.mouse.click(canvas.x + canvas.width * 0.45, hb.top + hb.height * f)
  await page.waitForTimeout(340)
  if ((await page.locator('h2').count()) > 0) {
    selected = await page.locator('h2').textContent()
    break
  }
}
selected ? ok(`pooled row selectable: "${selected}"`) : fail('no selection on pooled Habsburg row')
await page.screenshot({ path: 'review/drill/5-pooled-selected.png' })

errors.length === 0 ? ok('no console/page errors') : fail(`errors: ${errors.join(' | ')}`)
await browser.close()
console.log(process.exitCode ? '\nDRILL-DOWN PROBE FAILED' : '\nDRILL-DOWN PROBE PASSED')
