// E2E testi: Playwright zažene backend, ki streže tudi zgrajeni frontend (enako kot v produkciji),
// in v brskalniku preizkusi glavne uporabniške tokove.
import { defineConfig, devices } from '@playwright/test';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const koren = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PORT = process.env.E2E_PORT || '3100';

export default defineConfig({
  testDir: './tests',
  // Testi si delijo eno bazo in seje, zato tečejo zaporedno
  fullyParallel: false,
  workers: 1,
  forbidOnly: Boolean(process.env.CI), // pozabljen test.only v CI pade
  retries: 0,
  timeout: 30_000,
  expect: { timeout: 7_000 },
  reporter: [
    ['list'],
    ['html', { open: 'never', outputFolder: 'playwright-report' }],
    ['json', { outputFile: 'e2e-rezultati.json' }], // povzetek za komentar k PR
  ],
  outputDir: 'test-results',
  use: {
    baseURL: `http://localhost:${PORT}`,
    locale: 'sl-SI',
    timezoneId: 'Europe/Ljubljana',
    video: 'retain-on-failure', // videoposnetek se ohrani samo, če test pade
    screenshot: 'only-on-failure',
    trace: 'retain-on-failure',
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  webServer: {
    command: 'node src/server.js',
    cwd: path.join(koren, 'backend'),
    url: `http://localhost:${PORT}/api/health`,
    reuseExistingServer: !process.env.CI,
    timeout: 60_000,
    env: {
      PORT,
      FRONTEND_DIR: path.join(koren, 'frontend', 'dist'),
    },
  },
});
