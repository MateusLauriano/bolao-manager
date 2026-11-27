import { defineConfig, devices } from '@playwright/test';

const env = { PORT: '43003', VITE_PORT: '45175', VITE_DEMO: '0' };
const baseURL = `http://127.0.0.1:${env.VITE_PORT}`;

export default defineConfig({
  testDir: './e2e-real',
  workers: 1,
  use: { baseURL, trace: 'retain-on-failure' },
  projects: [
    { name: 'chromium', use: { ...devices['Desktop Chrome'] } },
    { name: 'iphone', use: { ...devices['iPhone 13'] } },
  ],
  webServer: { command: 'npm exec vite -- --host 127.0.0.1', url: baseURL, env },
});
