import { expect, test } from '@playwright/test';

test('revalida a sessão ao trocar de conta, voltar e recuperar a conexão', async ({
  page,
  context,
}) => {
  let account: 'admin' | 'first' | 'second' | null = 'admin';
  let participantColdStart = false;
  const first = { name: 'Primeira pessoa fictícia', context: 'a'.repeat(32) };
  const second = { name: 'Segunda pessoa fictícia', context: 'b'.repeat(32) };
  await context.route('**/api/**', async (route) => {
    const json = (value: object, status = 200) =>
      route.fulfill({ json: value, status, headers: { 'cache-control': 'no-store' } });
    const unauthorized = () => json({ code: 'unauthenticated' }, 401);
    switch (new URL(route.request().url()).pathname) {
      case '/api/auth/session':
        return account === 'admin'
          ? json({ pool: { id: '26f9470f-4b9d-4e08-969b-8ac583ab50bd', name: 'Bolão fictício' } })
          : unauthorized();
      case '/api/bolao':
        return account === 'admin'
          ? json({ revision: 0, people: [], history: [], entries: [], games: [], pix: '' })
          : unauthorized();
      case '/api/participant/session':
        if (participantColdStart) {
          participantColdStart = false;
          return json({ code: 'unavailable' }, 503);
        }
        return json({
          enabled: true,
          participant: account === 'first' ? first : account === 'second' ? second : null,
        });
      case '/api/participant/home':
        return account === 'first' || account === 'second'
          ? json({ balance: account === 'first' ? 2314 : -677, pix: '', games: [] })
          : unauthorized();
      case '/api/participant/statement':
        return account === 'first' || account === 'second'
          ? json({ items: [], more: false })
          : unauthorized();
      case '/api/participant/profile':
        return account === 'first' || account === 'second'
          ? json({
              name: account === 'first' ? first.name : second.name,
              email: account + '@example.test',
            })
          : unauthorized();
      case '/api/auth/logout':
      case '/api/participant/logout':
        account = null;
        return route.fulfill({ status: 204 });
      case '/api/participant/request-code':
        return json({ code: 'accepted' }, 202);
      case '/api/participant/verify-code':
        account = route.request().postDataJSON().email.startsWith('first') ? 'first' : 'second';
        return route.fulfill({ status: 204 });
      default:
        return route.continue();
    }
  });

  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Início' })).toBeVisible();
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => true));
  expect((await page.reload())?.fromServiceWorker()).toBe(true);
  await expect(page.getByRole('heading', { name: 'Início' })).toBeVisible();
  const other = await context.newPage();
  await other.goto('/');
  await expect(other.getByRole('heading', { name: 'Início' })).toBeVisible();
  await other.getByRole('button', { name: 'Mais', exact: true }).click();
  await other.getByRole('button', { name: 'Sair', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Receber código de acesso' })).toBeVisible();

  for (const address of ['first', 'second']) {
    await other.getByRole('textbox', { name: 'E-mail' }).fill(address + '@example.test');
    await other.getByRole('button', { name: 'Receber código de acesso' }).click();
    await other.getByRole('textbox', { name: 'Código de 6 dígitos' }).fill('123456');
    await other.getByRole('button', { name: 'Confirmar acesso' }).click();
    const person = address === 'first' ? first : second;
    await expect(page.getByRole('heading', { name: 'Olá, ' + person.name + '!' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Meu extrato' })).toBeVisible();
    if (address === 'first') {
      participantColdStart = true;
      expect((await page.reload())?.fromServiceWorker()).toBe(true);
      await expect(page.getByRole('heading', { name: 'Seu saldo atual' })).toBeVisible();
      await expect(page.getByRole('heading', { name: 'Meu extrato' })).toBeVisible();
      await page.goto('/termos');
      await other.getByRole('button', { name: 'Perfil' }).click();
      await other.getByRole('button', { name: 'Sair' }).click();
      await page.goBack();
      await expect(page.getByRole('button', { name: 'Receber código de acesso' })).toBeVisible();
      await expect(page.getByText(first.name, { exact: false })).toHaveCount(0);
    }
  }

  await expect(page.getByText('Contribuição pendente.')).toBeVisible();
  const storage = await page.evaluate(async () => ({
    keys: (
      await Promise.all((await caches.keys()).map(async (name) => (await caches.open(name)).keys()))
    )
      .flat()
      .map((r) => new URL(r.url).pathname),
    local: localStorage.length,
    indexed: (await indexedDB.databases()).length,
  }));
  expect(storage.keys.length).toBeGreaterThan(0);
  expect(storage.keys.every((path) => !path.startsWith('/api/'))).toBe(true);
  expect(storage).toMatchObject({ local: 0, indexed: 0 });
  await context.setOffline(true);
  await expect(page.getByText('Contribuição pendente.')).toHaveCount(0);
  account = null;
  await context.setOffline(false);
  await expect(page.getByRole('button', { name: 'Receber código de acesso' })).toBeVisible();
  await expect(page.getByText(second.name, { exact: false })).toHaveCount(0);
});
