import { expect, test, type Page } from '@playwright/test';
import { buildServer } from '../src/server/app.js';
import { isolatedPostgres } from '../test/postgres.js';
import { password, provisionTestPool } from '../test/fixtures.js';

let db: Awaited<ReturnType<typeof isolatedPostgres>>;
let server: ReturnType<typeof buildServer>;

test.beforeAll(async ({ baseURL }) => {
  db = await isolatedPostgres();
  await provisionTestPool(db.db, 'ficticio-browser');
  server = buildServer({ db: db.db, origin: baseURL!, secure: false });
  await server.listen({ host: '127.0.0.1', port: 43003 });
});
test.afterAll(async () => {
  await server?.close();
  await db?.close();
});

async function login(page: Page) {
  await page.goto('/');
  await page.getByLabel('Login', { exact: true }).fill('ficticio-browser');
  await page.getByLabel('Senha', { exact: true }).fill(password);
  await page.getByRole('button', { name: 'Entrar', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Dashboard' })).toBeVisible();
}

async function section(page: Page, name: string) {
  const menu = page.getByRole('button', { name: 'Menu', exact: true });
  if (await menu.isVisible()) await menu.click();
  await page.getByRole('navigation').getByRole('link', { name, exact: true }).click();
}

const dialog = (page: Page) => page.getByRole('dialog');

async function save(page: Page, preview?: RegExp) {
  await dialog(page).getByRole('button', { name: 'Ver prévia' }).click();
  if (preview) await expect(dialog(page)).toContainText(preview);
  await dialog(page).getByRole('button', { name: 'Confirmar', exact: true }).click();
  await expect(dialog(page)).toBeHidden();
}

async function participant(page: Page, name: string) {
  await section(page, 'Participantes');
  await page.getByRole('button', { name: 'Novo participante' }).click();
  await dialog(page).getByLabel('Nome').fill(name);
  await save(page);
}

test('persiste participantes e operações financeiras acionadas no dashboard', async ({ page }) => {
  await login(page);
  await participant(page, 'Ágata Fictícia');
  await participant(page, 'Beto Fictício');
  await section(page, 'Dashboard');
  await page.getByRole('button', { name: 'Lançamento individual' }).click();
  await dialog(page)
    .getByRole('button', { name: /Beto Fictício/ })
    .click();
  await dialog(page).getByRole('button', { name: 'Alterar participante' }).click();
  await dialog(page).getByRole('searchbox').fill('AGATA');
  await dialog(page)
    .getByRole('button', { name: /Ágata Fictícia/ })
    .click();
  await dialog(page).getByLabel('Valor (R$)').fill('50,01');
  await dialog(page).getByLabel('Descrição').fill('Recebimento fictício');
  await save(page, /Saldo de Ágata Fictícia/);
  await expect(page.getByRole('heading', { name: 'Dashboard' })).toBeVisible();
  await page.getByRole('button', { name: 'Lançamento bancário' }).click();
  await dialog(page).getByLabel('Valor (R$)').fill('10,00');
  await dialog(page).getByLabel('Descrição').fill('Caixa fictício');
  await save(page, /60,01/);
  await page.getByRole('button', { name: 'Crédito coletivo' }).click();
  await dialog(page).getByLabel('Valor por participante (R$)').fill('5');
  await dialog(page).getByLabel('Descrição').fill('Coletivo fictício');
  await save(page, /2 participantes.*10,00/);
  await section(page, 'Crédito coletivo');
  await page.getByRole('button', { name: 'Estornar integralmente' }).click();
  await dialog(page).getByLabel('Motivo').fill('Reversão fictícia');
  await save(page, /2 beneficiários originais/);
  await page.reload();
  await expect(page.getByText('Estornado', { exact: false })).toBeVisible();
  await section(page, 'Participantes');
  await page.getByLabel('Filtrar').selectOption('positive');
  await expect(page.getByRole('link', { name: 'Beto Fictício' })).toHaveCount(0);
  await page.getByRole('link', { name: 'Ágata Fictícia' }).click();
  const receipt = page.getByRole('listitem').filter({ hasText: 'Recebimento fictício' });
  const effective = new Intl.DateTimeFormat('sv-SE', { timeZone: 'America/Sao_Paulo' }).format(
    new Date(),
  );
  await page.getByLabel('De', { exact: true }).fill(effective);
  await page.getByLabel('Até', { exact: true }).fill(effective);
  await page.getByRole('combobox', { name: /^Tipo/ }).selectOption('Recebimento');
  await expect(receipt).toContainText('50,01');
  await page.getByLabel('Até', { exact: true }).fill('2000-01-01');
  await expect(receipt).toHaveCount(0);
  await page.getByLabel('Até', { exact: true }).fill(effective);
  await receipt.getByRole('button', { name: 'Estornar', exact: true }).click();
  await dialog(page).getByLabel('Valor (R$)').fill('20');
  await dialog(page).getByLabel('Motivo').fill('Estorno fictício parcial');
  await save(page, /30,01/);
  await section(page, 'Histórico');
  await expect(page.getByText(/Estorno de Recebimento/)).toBeVisible();
});
