import { defineConfig, devices } from '@playwright/test';

const env = { PORT: '43000', VITE_PORT: '45173', VITE_DEMO: '1', HOST: '127.0.0.1' };
const baseURL = `http://127.0.0.1:${env.VITE_PORT}`;

export default defineConfig({
  testDir: './e2e',
  fullyParallel: true,
  use: { baseURL, trace: 'on-first-retry' },
  projects: [
    { name: 'chromium', use: { ...devices['Desktop Chrome'] } },
    { name: 'iphone', use: { ...devices['iPhone 13'] } },
  ],
  webServer: [
    { command: 'npm run dev:server', url: `http://127.0.0.1:${env.PORT}/api/health`, env },
    { command: 'npm exec vite -- --host 127.0.0.1', url: baseURL, env },
  ],
});
