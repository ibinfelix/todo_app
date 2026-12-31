import { defineConfig, devices } from '@playwright/test';

// Locally we drive the installed Microsoft Edge (Chromium); CI uses bundled Chromium.
const channel = process.env.CI ? undefined : process.env.PW_CHANNEL ?? 'msedge';

const SUPABASE = process.env.E2E_BACKEND === 'supabase';
const PORT = SUPABASE ? 4174 : 4173;

export default defineConfig({
  testDir: 'tests/e2e',
  fullyParallel: true,
  retries: process.env.CI ? 1 : 0,
  reporter: [['list']],
  use: { baseURL: `http://localhost:${PORT}`, trace: 'retain-on-failure' },
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'], channel, viewport: { width: 1280, height: 800 } } },
    { name: 'mobile', use: { ...devices['Pixel 7'], channel } },
    // NFR-8: `npm run e2e:firefox` (needs `npx playwright install firefox`).
    ...(process.env.E2E_FIREFOX ? [{ name: 'firefox', use: { ...devices['Desktop Firefox'], viewport: { width: 1280, height: 800 } } }] : []),
  ],
  webServer: {
    // Default: device-local mode (no Supabase). E2E_BACKEND=supabase runs the same suite against
    // the local Supabase stack (VITE_SUPABASE_URL/ANON_KEY from `supabase status`), on its own port.
    command: SUPABASE
      ? `npx vite build --mode e2e-supabase --outDir dist-e2e-supabase && npx vite preview --outDir dist-e2e-supabase --port ${PORT} --strictPort`
      : `npx vite build --mode e2e && npx vite preview --port ${PORT} --strictPort`,
    url: `http://localhost:${PORT}`,
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
  },
});
