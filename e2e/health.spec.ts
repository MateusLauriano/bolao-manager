import { expect, test } from '@playwright/test';

test('bootstrap exposes its health endpoint', async ({ request }) => {
  const response = await request.get('/api/health');
  expect(response.ok()).toBe(true);
  expect(await response.json()).toEqual({ status: 'ok' });
});
