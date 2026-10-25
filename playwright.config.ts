import { defineConfig, devices } from '@playwright/test'
import { loadEnv } from 'vite'

// Automated tests (DECISIONS D21). They run against the separate TEST Supabase
// project (.env.test.local), never the live one — this guard refuses to start if the
// test settings are missing or point at the same project the normal app uses.
const testEnv = loadEnv('test', process.cwd(), '')
const liveEnv = loadEnv('development', process.cwd(), '')
if (!testEnv.VITE_SUPABASE_URL || testEnv.VITE_SUPABASE_URL === liveEnv.VITE_SUPABASE_URL) {
  throw new Error('Tests must point at the test Supabase project — check .env.test.local')
}

const PORT = 5174

export default defineConfig({
  testDir: 'e2e',
  // A full table (GM + 8 phones) is one long story, so tests run one at a time.
  workers: 1,
  timeout: 180_000,
  expect: { timeout: 15_000 },
  reporter: [['list'], ['html', { open: 'never' }]],
  use: {
    ...devices['Pixel 7'],
    baseURL: `http://localhost:${PORT}`,
    // A click that can't happen fails fast and names the button, instead of
    // hanging until the whole test times out.
    actionTimeout: 15_000,
    navigationTimeout: 30_000,
    screenshot: 'only-on-failure',
    trace: 'retain-on-failure',
  },
  // Its own dev server in `test` mode (loads .env.test.local), on its own port so it
  // never reuses a normal dev server that talks to the live database.
  webServer: {
    command: `npx vite --mode test --port ${PORT} --strictPort`,
    url: `http://localhost:${PORT}`,
    reuseExistingServer: false,
    timeout: 60_000,
  },
})
