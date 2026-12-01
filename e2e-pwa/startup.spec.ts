import { expect, test } from '@playwright/test';

test('opens from precache, recovers from cold start and keeps the API outside Cache Storage', async ({
  context,
  page,
  request,
}, testInfo) => {
  const manifest = await request.get('/manifest.webmanifest');
  expect(await manifest.json()).toMatchObject({
    name: 'Controle de Bolão',
    short_name: 'Bolão',
    display: 'standalone',
    start_url: '/',
  });
  expect((await request.get('/sw.js')).headers()['cache-control']).toBe('no-cache');
  expect((await request.get('/icons/missing.png')).status()).toBe(404);
  expect((await request.get('/api/auth/session')).headers()['cache-control']).toBe('no-store');

  await page.goto('/');
  await expect(page.getByRole('button', { name: 'Entrar' })).toBeVisible();
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });

  let attempts = 0;
  await context.route('**/api/auth/session', async (route) => {
    attempts++;
    if (attempts <= 2) {
      await route.fulfill({
        status: attempts === 1 ? 200 : 503,
        contentType: 'text/html',
        body: '<h1>Render is starting</h1>',
      });
    } else {
      await route.continue();
    }
  });

  const navigation = await page.reload();
  expect(navigation?.fromServiceWorker()).toBe(true);
  await expect(page.getByText('Preparando seu ambiente...')).toBeVisible();
  await page.screenshot({ path: testInfo.outputPath('abertura.png'), animations: 'disabled' });
  await expect(page.getByRole('button', { name: 'Entrar' })).toBeVisible({ timeout: 15_000 });
  expect(attempts).toBeGreaterThanOrEqual(3);
  await context.unroute('**/api/auth/session');

  expect((await request.get('/api/participant/session')).headers()['cache-control']).toBe(
    'no-store',
  );
  for (const endpoint of [
    '/api/health',
    '/api/bolao',
    '/api/bolao/audit?page=1',
    '/api/participant/session',
    '/api/participant/home',
    '/api/participant/statement',
    '/api/participant/games',
    '/api/participant/profile',
  ]) {
    await page.evaluate((url) => fetch(url).then((response) => response.text()), endpoint);
  }
  const cachedPaths = await page.evaluate(async () => {
    const groups = await Promise.all(
      (await caches.keys()).map(async (name) => (await caches.open(name)).keys()),
    );
    return groups.flat().map((entry) => new URL(entry.url).pathname);
  });
  expect(cachedPaths).toContain('/index.html');
  expect(cachedPaths).toContain('/icons/bolao-180.png');
  expect(
    cachedPaths.every((path) =>
      /^\/(index\.html$|manifest\.webmanifest$|assets\/|icons\/)/.test(path),
    ),
  ).toBe(true);

  await context.setOffline(true);
  expect((await page.reload())?.fromServiceWorker()).toBe(true);
  // Service Worker navigations in Chromium emulation can report navigator.onLine as true.
  await expect(page.getByRole('status')).toHaveText(
    /Sem conexão\. Conecte-se para continuar\.|Preparando seu ambiente\.\.\./,
  );
  await expect(page.getByRole('button', { name: 'Entrar' })).toHaveCount(0);
  await expect(page.evaluate(() => fetch('/api/health'))).rejects.toThrow();
  await context.setOffline(false);
  await expect(page.getByRole('button', { name: 'Entrar' })).toBeVisible({ timeout: 15_000 });
});
