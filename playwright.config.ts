import { defineConfig } from '@playwright/test'

const PORT = 4188

// Runs against a real production-style build (mode "e2e" only adds the
// window.__cohistory test hook). Few workers: the dev machine is memory-tight.
export default defineConfig({
  testDir: 'e2e',
  workers: 2,
  fullyParallel: true,
  timeout: 15_000,
  expect: { timeout: 4000 },
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: [['list']],
  use: {
    baseURL: `http://localhost:${PORT}`,
    // A blocked click should fail in seconds, not eat the whole test timeout.
    actionTimeout: 4000,
    locale: 'en-US',
    // The service worker would answer requests before page.route mocks see them.
    serviceWorkers: 'block',
    // No GPU on CI or the dev box: skipping the fallback probing speeds up launches.
    launchOptions: { args: ['--disable-gpu', '--disable-extensions'] },
    // Recording costs a lot of CPU, so only CI (where you can't just rerun) does it.
    // Tests about motion opt back in; the rest should not sit through it.
    contextOptions: { reducedMotion: 'reduce' },
    trace: process.env.CI ? 'retain-on-failure' : 'off',
  },
  projects: [
    { name: 'phone', use: { viewport: { width: 390, height: 844 }, hasTouch: true } },
    { name: 'desktop', use: { viewport: { width: 1280, height: 800 } } },
  ],
  webServer: {
    command: `npx vite build --mode e2e --outDir dist-e2e --emptyOutDir && npx vite preview --outDir dist-e2e --port ${PORT} --strictPort`,
    port: PORT,
    timeout: 120_000,
    reuseExistingServer: false,
  },
})
