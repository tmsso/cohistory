// Extensive design audit: capture many app states as screenshots + interaction checks.
// Run from repo root: node scripts/audit-design.mjs http://localhost:5173
import { chromium } from 'playwright'
import { mkdirSync } from 'node:fs'

const url = process.argv[2] ?? 'http://localhost:5173'
const OUT = 'review/audit'
mkdirSync(OUT, { recursive: true })

const errors = []
const browser = await chromium.launch()

async function newPage(w, h) {
  const page = await browser.newPage({ viewport: { width: w, height: h }, hasTouch: true })
  page.on('console', (m) => m.type() === 'error' && errors.push(`[console] ${m.text()}`))
  page.on('pageerror', (e) => errors.push(`[pageerror] ${e.message}`))
  await page.goto(url, { waitUntil: 'networkidle' })
  await page.waitForTimeout(600)
  return page
}

const shot = (page, name) => page.screenshot({ path: `${OUT}/${name}.png` })

async function clickButton(page, label, times = 1) {
  const btn = page.locator('button', { hasText: label }).last()
  for (let i = 0; i < times; i++) {
    await btn.click()
    await page.waitForTimeout(260) // let the zoom tween settle
  }
}

// Try clicking along a lane row until the selection card appears.
async function selectEventOnLane(page, laneIndex) {
  const box = await page.getByTestId('timeline-canvas').boundingBox()
  const header = await page.locator('[data-testid="lane-header"]').nth(laneIndex).boundingBox()
  for (const f of [0.25, 0.75, 0.5]) {
    const y = header.y + header.height * f
    for (let x = box.x + 6; x < box.x + box.width - 8; x += 12) {
      await page.mouse.click(x, y)
      await page.waitForTimeout(340) // stay outside the 280ms double-tap window
      if (await page.getByTestId("selection-card").count()) return { x: Math.round(x), y: Math.round(y) }
    }
  }
  return null
}

// ---------- PHONE 390x844 ----------
{
  const page = await newPage(390, 844)
  await shot(page, 'phone-default')

  await clickButton(page, '+', 3)
  await shot(page, 'phone-zoom-mid')

  await clickButton(page, '+', 4)
  await shot(page, 'phone-zoom-deep')

  await clickButton(page, "Fit")
  await clickButton(page, '−', 2)
  await shot(page, 'phone-zoom-out')

  await clickButton(page, "Fit")
  const hit = await selectEventOnLane(page, 0)
  console.log('phone selection hit:', hit)
  await shot(page, 'phone-selected')

  // touch-target audit: every interactive element's hit box
  const small = await page.$$eval('button, [data-handle], input, a', (els) =>
    els
      .map((el) => {
        const r = el.getBoundingClientRect()
        const label =
          el.getAttribute('aria-label') || el.textContent?.trim().slice(0, 24) || el.tagName
        return { label, w: Math.round(r.width), h: Math.round(r.height) }
      })
      .filter((b) => b.w < 44 || b.h < 44),
  )
  console.log('touch targets <44px:', JSON.stringify(small, null, 1))
  await page.close()
}

// ---------- DESKTOP 1280x800 ----------
{
  const page = await newPage(1280, 800)
  await shot(page, 'desktop-default')

  await clickButton(page, '+', 3)
  await shot(page, 'desktop-zoom')

  await clickButton(page, "Fit")
  const hit = await selectEventOnLane(page, 2)
  console.log('desktop selection hit:', hit)
  await shot(page, 'desktop-selected')

  // rename editing state
  await page.mouse.click(200, 400) // dismiss card if any
  await page.waitForTimeout(150)
  const title = page.locator('[data-testid="lane-header"] button').first()
  await title.dblclick()
  await page.waitForTimeout(150)
  await shot(page, 'desktop-rename')
  await page.keyboard.press('Escape')

  // drag state (handle press + move)
  const handle = page.locator('[data-handle]').nth(1)
  const hb = await handle.boundingBox()
  if (hb) {
    await page.mouse.move(hb.x + hb.width / 2, hb.y + hb.height / 2)
    await page.mouse.down()
    await page.mouse.move(hb.x + hb.width / 2, hb.y + 90, { steps: 8 })
    await page.waitForTimeout(120)
    await shot(page, 'desktop-dragging')
    await page.mouse.up()
  }
  await page.close()
}

await browser.close()
console.log(errors.length ? `ERRORS:\n${errors.join('\n')}` : 'no console/page errors')
