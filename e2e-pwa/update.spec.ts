import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { AddressInfo } from 'node:net';
import { expect, test } from '@playwright/test';
import { build } from 'vite';

test('installs a complete version without interrupting clients and removes the old precache', async ({
  baseURL,
  context,
  page,
}) => {
  test.setTimeout(60_000);
  const release = await mkdtemp(join(tmpdir(), 'bolao-pwa-release-'));
  let version = 'first';
  let failedInstalls = 0;
  const server = createServer(async (request, response) => {
    try {
      const path = new URL(request.url!, baseURL).pathname;
      if (version === 'incomplete' && path === '/index.html') {
        failedInstalls++;
        response.writeHead(503).end();
        return;
      }
      if (version !== 'first' && !path.startsWith('/api/')) {
        const file = path === '/' ? '/index.html' : path;
        const types: Record<string, string> = {
          html: 'text/html',
          js: 'text/javascript',
          css: 'text/css',
          webmanifest: 'application/manifest+json',
          png: 'image/png',
        };
        const contents = await readFile(join(release, file));
        response.writeHead(200, { 'Content-Type': types[file.split('.').at(-1)!] }).end(contents);
        return;
      }
      const upstream = await fetch(new URL(request.url!, baseURL));
      response
        .writeHead(upstream.status, Object.fromEntries(upstream.headers))
        .end(Buffer.from(await upstream.arrayBuffer()));
    } catch {
      response.writeHead(404).end();
    }
  });
  try {
    await build({
      build: { outDir: release },
      logLevel: 'silent',
      plugins: [
        {
          name: 'test-pwa-release',
          transformIndexHtml: {
            order: 'pre',
            handler: () => [{ tag: 'meta', attrs: { name: 'release', content: 'second' } }],
          },
        },
      ],
    });
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    const origin = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
    await page.goto(origin);
    await page.evaluate(async () => {
      await navigator.serviceWorker.ready;
    });
    await page.reload();
    const otherTab = await context.newPage();
    await otherTab.goto(origin);
    await expect(page.getByRole('button', { name: 'Entrar' })).toBeVisible();
    await expect(otherTab.getByRole('button', { name: 'Entrar' })).toBeVisible();
    await page.getByLabel('Login', { exact: true }).fill('rascunho local');

    version = 'incomplete';
    const update = () =>
      page.evaluate(async () => {
        const registration = await navigator.serviceWorker.getRegistration();
        await registration?.update();
      });
    await update();
    await expect.poll(() => failedInstalls).toBeGreaterThan(0);
    await expect
      .poll(() =>
        page.evaluate(async () => {
          const registration = await navigator.serviceWorker.getRegistration();
          return !registration?.installing && !registration?.waiting;
        }),
      )
      .toBe(true);
    await expect(page.locator('meta[name="release"]')).toHaveCount(0);

    version = 'second';
    await update();
    await expect(page.getByText(/Nova versão disponível/)).toBeVisible();
    await expect(page.getByLabel('Login', { exact: true })).toHaveValue('rascunho local');
    await expect(otherTab.locator('meta[name="release"]')).toHaveCount(0);
    await page.close();
    expect(
      await otherTab.evaluate(async () =>
        Boolean((await navigator.serviceWorker.getRegistration())?.waiting),
      ),
    ).toBe(true);

    await otherTab.close();
    await expect
      .poll(async () => {
        const reopened = await context.newPage();
        try {
          await reopened.goto(origin);
          return await reopened.locator('meta[name="release"]').count();
        } finally {
          await reopened.close();
        }
      })
      .toBe(1);
    const reopened = await context.newPage();
    await reopened.goto(origin);
    const revisions = await reopened.evaluate(async () => {
      const groups = await Promise.all(
        (await caches.keys()).map(async (name) => (await caches.open(name)).keys()),
      );
      return groups.flat().filter((entry) => new URL(entry.url).pathname === '/index.html').length;
    });
    expect(revisions).toBe(1);
  } finally {
    server.closeAllConnections();
    await new Promise<void>((resolve) => server.close(() => resolve()));
    await rm(release, { recursive: true, force: true });
  }
});
