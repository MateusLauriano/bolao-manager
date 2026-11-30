import { defineConfig, devices } from '@playwright/test';

const baseURL = 'http://127.0.0.1:45182';

export default defineConfig({
  testDir: './e2e-pwa',
  use: { ...devices['iPhone 13'], browserName: 'chromium', baseURL, trace: 'retain-on-failure' },
  webServer: {
    command: 'npm start',
    url: baseURL + '/api/health',
    env: {
      NODE_ENV: 'production',
      HOST: '127.0.0.1',
      PORT: '45182',
      APP_ORIGIN: 'https://127.0.0.1:45182',
      // Unauthenticated requests require a configured pool, but do not open a connection.
      DATABASE_URL: 'postgresql://bolao_test@127.0.0.1:1/postgres',
    },
  },
});
