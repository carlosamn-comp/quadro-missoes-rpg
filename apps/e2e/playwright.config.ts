import { fileURLToPath } from 'node:url';
import { defineConfig, devices } from '@playwright/test';

export default defineConfig({
  testDir: './tests',
  globalSetup: './global-setup.ts',
  outputDir: './test-results',
  forbidOnly: !!process.env.CI,
  workers: 1,
  retries: 0,
  reporter: 'list',
  use: {
    baseURL: 'http://127.0.0.1:4100',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  webServer: [
    {
      name: 'API',
      command: 'bun --no-env-file ./src/index.ts',
      cwd: fileURLToPath(new URL('../rest-server/', import.meta.url)),
      env: { ENV_FILE: 'e2e.env' },
      url: 'http://127.0.0.1:3100/api/v1/quests',
      timeout: 60_000,
      stdout: 'pipe',
      stderr: 'pipe',
      reuseExistingServer: !process.env.CI,
    },
    {
      name: 'Web',
      command: 'bunx --bun vite --host 127.0.0.1 --port 4100 --strictPort',
      cwd: fileURLToPath(new URL('../web/', import.meta.url)),
      env: { VITE_API_URL: 'http://127.0.0.1:3100' },
      // URL probes can hold Vite's temporary port-check server open and block startup.
      wait: { stdout: /ready in/ },
      timeout: 60_000,
      stdout: 'pipe',
      stderr: 'pipe',
    },
  ],
});
