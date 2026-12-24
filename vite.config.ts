import { readFileSync } from 'node:fs'
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { VitePWA } from 'vite-plugin-pwa'

/** The headers public/_headers sets for every page, for `vite preview` to send too. */
function siteHeaders(): Record<string, string> {
  const everyPage = readFileSync('public/_headers', 'utf8').split(/^\/\*$/m)[1].split(/\n\s*\n/)[0]
  return Object.fromEntries(
    everyPage.trim().split('\n').map((line) => {
      const colon = line.indexOf(':')
      return [line.slice(0, colon).trim(), line.slice(colon + 1).trim()]
    }),
  )
}

// https://vite.dev/config/
export default defineConfig({
  preview: { headers: siteHeaders() },
  plugins: [
    react(),
    tailwindcss(),
    // Generates the manifest and a Workbox service worker that precaches the whole
    // app. "prompt": a new version waits until the user accepts it.
    VitePWA({
      registerType: 'prompt',
      injectRegister: false,
      includeAssets: ['favicon.svg', 'apple-touch-icon.png'],
      manifest: {
        id: '/',
        name: 'cohistory — parallel timelines',
        short_name: 'cohistory',
        description: 'Explore history as parallel lanes: see what was happening elsewhere at the same moment.',
        start_url: '/',
        display: 'standalone',
        theme_color: '#111722',
        background_color: '#0b0f14',
        categories: ['education', 'books'],
        icons: [
          { src: '/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: '/icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: '/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: { globPatterns: ['**/*.{js,css,html,svg,png,woff2}'], globIgnores: ['og.png'] },
    }),
  ],
})
