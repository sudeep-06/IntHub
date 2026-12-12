import { defineConfig, devices } from '@playwright/test';

/**
 * P10 browser acceptance against the deployed staging stack.
 * The web UI is served same-origin by staging HTTPS (https://localhost:8443),
 * which is the topology the API CSRF-origin guard is configured for.
 * (A local vite preview origin is correctly rejected by that guard.)
 * Run: pnpm --filter @inthub/web e2e   (staging must be up)
 */
export default defineConfig({
  testDir: './e2e',
  timeout: 60_000,
  workers: 1,
  reporter: [['list']],
  use: {
    baseURL: 'https://localhost:8443',
    ignoreHTTPSErrors: true, // staging Caddy uses a local self-signed cert
    trace: 'retain-on-failure',
  },
  projects: [
    { name: 'desktop-chromium', use: { ...devices['Desktop Chrome'], viewport: { width: 1280, height: 800 } } },
    { name: 'mobile-chromium', use: { ...devices['Pixel 7'] } },
  ],
});
