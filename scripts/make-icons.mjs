// Renders public/favicon.svg to the PNG sizes installers ask for.
// Run after changing the logo: node scripts/make-icons.mjs
import { chromium } from '@playwright/test'
import { readFileSync } from 'node:fs'

const svg = readFileSync('public/favicon.svg', 'utf8')
// Android and iOS cut their own shape out of the icon, so those get a full-bleed
// background; the artwork already sits inside the 80% "safe zone".
const square = svg.replace('rx="104"', 'rx="0"')

const browser = await chromium.launch()
for (const [name, size, source] of [
  ['icon-192', 192, svg],
  ['icon-512', 512, svg],
  ['icon-maskable-512', 512, square],
  ['apple-touch-icon', 180, square],
]) {
  const page = await browser.newPage({ viewport: { width: size, height: size } })
  await page.setContent(`<style>body{margin:0}svg{display:block;width:100vw}</style>${source}`)
  await page.screenshot({ path: `public/${name}.png`, omitBackground: true })
  await page.close()
}
await browser.close()
