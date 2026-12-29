import { createHash, randomBytes } from 'node:crypto';
import { eq } from 'drizzle-orm';
import { participantSessions, sessions } from '../src/infrastructure/persistence/schema.js';
import { expect, test, type Page } from '@playwright/test';
import { buildServer } from '../src/server/app.js';
import { isolatedPostgres } from '../test/postgres.js';
import { fictitiousPix, previewEmail, seedParticipantArea } from '../test/participant-area.js';
import { simulatedMailer } from '../test/participant-mail.js';
import { password, provisionTestPool } from '../test/fixtures.js';

let db: Awaited<ReturnType<typeof isolatedPostgres>>;
let server: ReturnType<typeof buildServer>;
let messagePool: string;
const delivery = simulatedMailer();
const participantEmail = previewEmail;

test.beforeAll(async ({ baseURL }) => {
  db = await isolatedPostgres();
  await provisionTestPool(db.db, 'ficticio-browser');
  await provisionTestPool(db.db, 'ficticio-jogos');
  await provisionTestPool(db.db, 'ficticio-acesso');
  messagePool = await provisionTestPool(db.db, 'ficticio-mensagem');
  const participantPool = await provisionTestPool(db.db, 'ficticio-login-participante');
  await seedParticipantArea(db.db, participantPool);
  server = buildServer({
    db: db.db,
    origin: baseURL!,
    secure: false,
    participantAuth: { poolId: participantPool, secret: randomBytes(32), mailer: delivery.mailer },
  });
  await server.listen({ host: '127.0.0.1', port: 43003 });
});
test.afterAll(async () => {
  await server?.close();
  await db?.close();
});

async function login(page: Page, user = 'ficticio-browser') {
  await page.goto('/administrador');
  await page.getByLabel('Login', { exact: true }).fill(user);
  await page.getByLabel('Senha', { exact: true }).fill(password);
  await page.getByRole('button', { name: 'Entrar', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Início' })).toBeVisible();
}

async function section(page: Page, name: string) {
  const primary = page.getByRole('navigation', { name: 'Navegação principal' });
  const tab = primary.getByRole('link', { name: name, exact: true });
  if (await tab.isVisible()) {
    await tab.click();
    return;
  }
  const more = primary.getByRole('button', { name: 'Mais', exact: true });
  if (await more.isVisible()) await more.click();
  await page
    .getByRole('navigation', { name: 'Seções' })
    .getByRole('link', { name: name, exact: true })
    .click();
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
  const effective = new Intl.DateTimeFormat('sv-SE', { timeZone: 'America/Sao_Paulo' }).format(
    new Date(),
  );
  await login(page);
  await participant(page, 'Ágata Fictícia');
  await participant(page, 'Beto Fictício');
  await section(page, 'Início');
  await page.getByRole('button', { name: 'Lançamento individual' }).click();
  await dialog(page)
    .getByRole('button', { name: /Beto Fictício/ })
    .click();
  await dialog(page).getByRole('button', { name: 'Alterar participante' }).click();
  await dialog(page).getByRole('searchbox').fill('AGATA');
  await dialog(page)
    .getByRole('button', { name: /Ágata Fictícia/ })
    .click();
  await dialog(page).getByLabel('Valor (R$)').fill('5001');
  await dialog(page).getByLabel('Descrição').fill('Recebimento fictício');
  await save(page, /Saldo de Ágata Fictícia/);
  await expect(page.getByRole('heading', { name: 'Início' })).toBeVisible();
  await page.getByRole('button', { name: 'Lançamento bancário' }).click();
  await dialog(page).getByLabel('Valor (R$)').fill('1000');
  await dialog(page).getByLabel('Descrição').fill('Caixa fictício');
  await save(page, /60,01/);
  await page.getByRole('button', { name: 'Crédito coletivo' }).click();
  await dialog(page).getByLabel('Valor por participante (R$)').fill('500');
  await dialog(page).getByLabel('Descrição').fill('Coletivo fictício');
  await save(page, /2 participantes.*10,00/);
  await section(page, 'Crédito coletivo');
  await page.getByRole('button', { name: 'Estornar integralmente' }).click();
  await expect(dialog(page).getByLabel('Data efetiva')).toHaveAttribute('min', effective);
  await expect(dialog(page).getByLabel('Data efetiva')).toHaveAttribute('max', effective);
  await dialog(page).getByLabel('Motivo').fill('Reversão fictícia');
  await save(page, /2 beneficiários originais/);
  await page.reload();
  await expect(page.getByText('Estornado', { exact: false })).toBeVisible();
  await section(page, 'Participantes');
  await page.getByLabel('Filtrar').selectOption('positive');
  await expect(page.getByRole('link', { name: 'Beto Fictício' })).toHaveCount(0);
  await page.getByRole('link', { name: 'Ágata Fictícia' }).click();
  const receipt = page.getByRole('listitem').filter({ hasText: 'Recebimento fictício' });
  await page.getByLabel('De', { exact: true }).fill(effective);
  await page.getByLabel('Até', { exact: true }).fill(effective);
  await page.getByRole('combobox', { name: /^Tipo/ }).selectOption('Recebimento');
  await expect(receipt).toContainText('50,01');
  await page.getByLabel('Até', { exact: true }).fill('2000-01-01');
  await expect(receipt).toHaveCount(0);
  await page.getByLabel('Até', { exact: true }).fill(effective);
  await receipt.getByRole('button', { name: 'Estornar', exact: true }).click();
  await dialog(page).getByLabel('Valor (R$)').fill('2000');
  await expect(dialog(page).getByLabel('Data efetiva')).toHaveAttribute('min', effective);
  await expect(dialog(page).getByLabel('Data efetiva')).toHaveAttribute('max', effective);
  await dialog(page).getByLabel('Motivo').fill('Estorno fictício parcial');
  await save(page, /30,01/);
  await expect(page.getByLabel('De', { exact: true })).toHaveValue(effective);
  await expect(page.getByLabel('Até', { exact: true })).toHaveValue(effective);
  await section(page, 'Financeiro');
  const bankReceipt = page
    .locator('.ledger-entries > li')
    .filter({ hasText: 'Recebimento fictício' })
    .filter({
      has: page.getByText('Recebimento fictício', { exact: true }),
    });
  await expect(bankReceipt.getByText('Ágata Fictícia', { exact: true })).toBeVisible();
  await bankReceipt.getByText('Registro e referências', { exact: true }).click();
  await bankReceipt.getByText('Identificadores técnicos', { exact: true }).click();
  await expect(bankReceipt.locator('dd').first()).toHaveText(
    /^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i,
  );
  await section(page, 'Histórico');
  await expect(page.getByText(/Estorno de Recebimento/)).toBeVisible();
  const reversal = page.locator('.audit-entries li').filter({ hasText: /Estorno de Recebimento/ });
  await reversal.locator('summary').click();
  const impact = reversal.getByRole('region', { name: 'Impacto financeiro' });
  await expect(impact).toContainText('Revisão 7');
  await expect(impact.locator('dd')).toHaveCount(15);
  await expect(impact.locator('dl').first()).toContainText(/60,01.*40,01.*-R.*20,00/);
  await expect(impact.locator('dl').last()).toContainText(/10,00.*10,00.*VariaçãoR.*0,00/);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(
    true,
  );
});

test('cria pelo dashboard, filtra e preserva o snapshot em jogos reais', async ({ page }) => {
  const effective = new Intl.DateTimeFormat('sv-SE', { timeZone: 'America/Sao_Paulo' }).format(
    new Date(),
  );
  await login(page, 'ficticio-jogos');
  await participant(page, 'Camila Fictícia');
  await section(page, 'Início');
  await page.getByRole('button', { name: 'Novo jogo' }).click();
  await dialog(page).getByLabel('Descrição').fill('Jogo fictício principal');
  await dialog(page).getByLabel('Data do sorteio').fill('2099-02-10');
  await dialog(page).getByLabel('Prêmio estimado (R$)').fill('5000');
  await dialog(page).getByLabel('Contribuição individual (R$)').fill('1000');
  const forecast = dialog(page).getByLabel('Valor previsto do jogo (R$)');
  await forecast.pressSequentially('17150');
  await expect(forecast).toHaveValue('171,50');
  await save(page, /Prêmio estimado por pessoa:.*25,00/);
  const indicator = page.getByRole('button', { name: /Jogos previstos/ });
  await expect(indicator).toContainText('171,50');
  await indicator.click();
  await expect(page.locator('.forecast-list')).toContainText('Jogo fictício principal');
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await indicator.click();
  await expect(page.getByRole('heading', { name: 'Início' })).toBeVisible();
  await participant(page, 'Daniel Fictício');
  await section(page, 'Jogos');
  await page.getByLabel('De', { exact: true }).fill('2099-02-10');
  await page.getByLabel('Até', { exact: true }).fill('2099-02-10');
  await page.getByRole('link', { name: 'Jogo fictício principal' }).click();
  await expect(page.getByRole('heading', { name: 'Participantes originais · 1' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Daniel Fictício' })).toHaveCount(0);
  await page.getByRole('button', { name: 'Editar jogo' }).click();
  await expect(dialog(page).getByLabel('Contribuição individual (R$)')).toHaveCount(0);
  await expect(dialog(page).getByLabel('Prêmio estimado (R$)')).toHaveValue('50,00');
  await dialog(page).getByLabel('Prêmio estimado (R$)').fill('6000');
  await expect(forecast).toHaveValue('171,50');
  const omitted = page.waitForRequest('**/api/bolao/preview');
  await save(page, /30,00/);
  expect((await omitted).postDataJSON()).not.toHaveProperty('forecast');
  await page.reload();
  await page.getByRole('button', { name: 'Editar jogo' }).click();
  await expect(forecast).toHaveValue('171,50');
  await forecast.clear();
  const cleared = page.waitForRequest('**/api/bolao/preview');
  await save(page, /Valor previsto do jogo.*171,50.*0,00/);
  expect((await cleared).postDataJSON()).toHaveProperty('forecast', 0);
  await page.getByRole('button', { name: 'Editar jogo' }).click();
  await expect(forecast).toHaveValue('0,00');
  await forecast.fill('20000');
  await save(page, /30,00/);
  await page.getByRole('button', { name: 'Finalizar jogo' }).click();
  await expect(dialog(page).getByLabel('Custo real (R$)')).toHaveValue('');
  await dialog(page).getByLabel('Custo real (R$)').fill('2100');
  await save(page, /21,00/);
  await expect(page.getByText('Finalizado', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Corrigir custo real' }).click();
  await dialog(page).getByLabel('Novo custo real (R$)').fill('1600');
  await dialog(page).getByLabel('Motivo').fill('Custo corrigido');
  await save(page, /16,00/);
  await page.reload();
  await expect(page.getByText(/Custo corrigido/)).toBeVisible();
  await section(page, 'Início');
  await page.getByRole('button', { name: 'Faturas em aberto' }).click();
  const settlementPeriod = dialog(page).getByRole('group', { name: 'Período de finalização' });
  const settlementStart = settlementPeriod.getByLabel('De', { exact: true });
  const defaultStart = await settlementStart.inputValue();
  const gameToSettle = dialog(page).getByRole('checkbox', { name: /Jogo fictício principal/ });
  await gameToSettle.check();
  await settlementStart.fill('2099-01-01');
  await expect(gameToSettle).toHaveCount(0);
  await settlementPeriod.getByRole('button', { name: 'Restaurar período' }).click();
  await expect(settlementStart).toHaveValue(defaultStart);
  await expect(gameToSettle).toBeChecked();
  await dialog(page).getByLabel('Descrição').fill('Pagamento da fatura');
  await save(page, /saldo bancário negativo/);
  await expect(page.locator('.summary')).toContainText('1 Baixado');
  await section(page, 'Financeiro');
  const settlement = page.getByRole('listitem').filter({ hasText: 'Pagamento da fatura' });
  await expect(settlement.getByText('Jogo fictício principal', { exact: true })).toBeVisible();
  await settlement.getByText('Registro e referências').click();
  await expect(settlement.getByRole('link', { name: 'Jogo fictício principal' })).toBeVisible();
  await expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
    true,
  );
  await section(page, 'Estornos');
  await page.getByRole('button', { name: 'Estornar integralmente' }).click();
  await expect(dialog(page).getByLabel('Data efetiva')).toHaveAttribute('min', effective);
  await expect(dialog(page).getByLabel('Data efetiva')).toHaveAttribute('max', effective);
  await dialog(page).getByLabel('Motivo').fill('Restabelecer obrigação');
  await save(page, /voltam para Finalizado/);

  await section(page, 'Jogos');
  await page.getByRole('button', { name: 'Novo jogo' }).click();
  await dialog(page).getByLabel('Descrição').fill('Jogo fictício alternativo');
  await dialog(page).getByLabel('Prêmio estimado (R$)').fill('6000');
  await dialog(page).getByLabel('Contribuição individual (R$)').fill('1000');
  await save(page, /2 participantes/);
  await page.getByRole('link', { name: 'Jogo fictício alternativo' }).click();
  await page.getByRole('button', { name: 'Cancelar jogo' }).click();
  await save(page, /Devolução de.*10,00/);
  await expect(page.getByText('Cancelado', { exact: true })).toBeVisible();
  await section(page, 'Início');
  for (const text of [
    '2 Ativos',
    '1 Com saldo negativo',
    '0 Em andamento',
    '1 Finalizado',
    '1 Cancelado',
  ]) {
    await expect(page.locator('.summary')).toContainText(text);
  }
  const metrics = page.getByRole('article');
  await expect(metrics.filter({ hasText: 'Saldo bancário' })).toContainText('0,00');
  await expect(metrics.filter({ hasText: 'Faturas em aberto' })).toContainText('16,00');
  await expect(metrics.filter({ hasText: 'Saldo de contribuição' })).toContainText(/-R\$\s*10,00/);
  await expect(metrics.filter({ hasText: 'Diferença' })).toContainText(/-R\$\s*6,00/);
  await expect(page.getByRole('link', { name: 'Camila Fictícia' })).toBeVisible();
});

test('integra PIX, WhatsApp, cópia, dashboard e recuperação de falhas', async ({ page }) => {
  await login(page, 'ficticio-mensagem');
  const metrics = page.getByRole('article');
  for (const title of ['Saldo bancário', 'Saldo de contribuição', 'Diferença']) {
    await expect(metrics.filter({ hasText: title })).toContainText('0,00');
  }
  for (const text of [
    '0 Ativos',
    '0 Com saldo negativo',
    '0 Em andamento',
    '0 Finalizado',
    '0 Cancelado',
  ]) {
    await expect(page.locator('.summary')).toContainText(text);
  }
  await expect(page.getByText('Estimativa por pessoa: Não aplicável.')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Reiniciar dados' })).toHaveCount(0);
  await section(page, 'Configurações');
  await page.getByRole('button', { name: 'Alterar PIX' }).click();
  await dialog(page).getByLabel('Chave PIX', { exact: true }).fill('validacao@example.test');
  await save(page);
  await page.reload();
  await expect(page.getByText('validacao@example.test')).toBeVisible();
  await section(page, 'WhatsApp');
  await page.getByRole('button', { name: 'Gerar mensagem' }).click();
  const output = page.getByRole('textbox', { name: 'Texto para WhatsApp' });
  await expect(output).toHaveValue(/PIX: validacao@example.test.*\n\n.*\nSem pendências\./);
  await page.evaluate(() => {
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: {
        writeText: async (text: string) => {
          window.name = text;
        },
      },
    });
  });
  await page.getByRole('button', { name: 'Copiar mensagem' }).click();
  await expect(page.getByRole('status')).toContainText('Mensagem copiada');
  expect(await page.evaluate(() => window.name)).toBe(await output.inputValue());
  await page.evaluate(() => {
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: {
        writeText: async () => {
          throw new Error('clipboard bloqueado');
        },
      },
    });
  });
  await page.getByRole('button', { name: 'Copiar mensagem' }).click();
  await expect(page.getByRole('status')).toContainText('Texto selecionado');
  await expect(output).toBeFocused();
  expect(
    await output.evaluate(
      (field: HTMLTextAreaElement) => field.selectionEnd - field.selectionStart,
    ),
  ).toBe((await output.inputValue()).length);
  await section(page, 'Histórico');
  await expect(page.getByText('Mensagem para WhatsApp gerada')).toBeVisible();

  await page.route('**/api/bolao', (route) => route.fulfill({ status: 503 }));
  await page.reload();
  await expect(page.getByRole('alert')).toContainText('Não foi possível consultar o bolão');
  await expect(page.getByText('Modo demonstração')).toHaveCount(0);
  await page.unroute('**/api/bolao');
  await page.getByRole('button', { name: 'Tentar novamente' }).click();
  await expect(page.getByText('Mensagem para WhatsApp gerada')).toBeVisible();
  await section(page, 'WhatsApp');
  await db.db
    .update(sessions)
    .set({ expiresAt: new Date(0) })
    .where(eq(sessions.poolId, messagePool));
  await page.getByRole('button', { name: 'Gerar mensagem' }).click();
  await expect(page.getByRole('button', { name: 'Entrar', exact: true })).toBeVisible();
  await expect(page.getByRole('alert')).toContainText('A sessão expirou');
  await expect(page.getByText('Modo demonstração')).toHaveCount(0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
    await page.evaluate(() => window.innerWidth),
  );
});

test('não reenvia a confirmação financeira ao reconectar', async ({ page, context }) => {
  await login(page);
  await page.getByRole('button', { name: 'Lançamento bancário' }).click();
  await dialog(page).getByLabel('Valor (R$)').fill('700');
  await dialog(page).getByLabel('Descrição').fill('Confirmação interrompida');
  await dialog(page).getByRole('button', { name: 'Ver prévia' }).click();
  const confirm = dialog(page).getByRole('button', { name: 'Confirmar', exact: true });
  let confirmations = 0;
  await page.route('**/api/bolao/confirm', async (route) => {
    confirmations++;
    await route.abort();
  });
  await confirm.click();
  await expect(dialog(page)).toContainText('Servidor indisponível. Tente novamente.');
  expect(confirmations).toBe(1);

  await context.setOffline(true);
  await confirm.click();
  await expect(dialog(page)).toContainText('Sem conexão.');
  expect(confirmations).toBe(1);

  await context.setOffline(false);
  await expect(confirm).toBeEnabled();
  await expect(dialog(page)).toContainText('Sem conexão.');
  expect(confirmations).toBe(1);
});

test('edita o acesso administrativo e filtra as três situações em tela compacta', async ({
  page,
}) => {
  await login(page, 'ficticio-acesso');
  const name = 'Participante de acesso fictício';
  const email = 'participante.ficticio+teste-longo@example.test';
  await participant(page, name);
  const record = page.getByRole('link', { name, exact: true });
  await record.click();
  const access = page.getByRole('region', { name: 'Acesso ao aplicativo' });
  await expect(access).toContainText('Não habilitado');
  await expect(access).toContainText('Não informado');
  await expect(access).toContainText(
    'A autenticação dos participantes está indisponível neste ambiente.',
  );
  await access.getByRole('button', { name: 'Cadastrar e-mail' }).click();
  await dialog(page).getByLabel('E-mail (opcional)').fill(email.toUpperCase());
  await save(page, /participante\.ficticio/);
  await expect(access.getByText('Habilitado', { exact: true })).toBeVisible();
  await expect(access).toContainText(email);
  const expectNoOverflow = async () => {
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
    ).toBe(true);
  };
  await expectNoOverflow();
  await page.getByRole('link', { name: '← Participantes' }).click();
  const filter = page.getByLabel('Situação de acesso');
  await filter.selectOption('Não habilitado');
  await expect(record).toBeHidden();
  await filter.selectOption('Habilitado');
  await expect(record).toBeVisible();
  await expectNoOverflow();
  await record.click();
  await page.getByRole('button', { name: 'Inativar', exact: true }).click();
  await save(page);
  await expect(access).toContainText('Bloqueado');
  await expect(access).toContainText(email);
  await page.getByRole('link', { name: '← Participantes' }).click();
  await filter.selectOption('Bloqueado');
  await record.click();
  await page.getByRole('button', { name: 'Reativar', exact: true }).click();
  await save(page);
  await expect(access.getByText('Habilitado', { exact: true })).toBeVisible();
  await access.getByRole('button', { name: 'Editar ou remover e-mail' }).click();
  await dialog(page).getByLabel('E-mail (opcional)').fill('');
  await save(page);
  await expect(access).toContainText('Não habilitado');
  await expect(access).toContainText('Não informado');
  await page.getByRole('link', { name: '← Participantes' }).click();
  await filter.selectOption('Não habilitado');
  await expect(record).toBeVisible();
});

test('navega na área privada no desktop e no iPhone de 320 px', async ({ page }, testInfo) => {
  if (testInfo.project.name === 'iphone') await page.setViewportSize({ width: 320, height: 740 });
  const viewportWidth = page.viewportSize()!.width;
  await page.goto('/');
  await expect(page.getByRole('link', { name: 'Política de Privacidade' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Termos de Uso' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Acesso administrativo' })).toBeVisible();
  await page
    .getByRole('textbox', { name: 'E-mail', exact: true })
    .fill(participantEmail.toUpperCase());
  await page.getByRole('button', { name: 'Receber código de acesso' }).click();
  await expect(page.getByRole('heading', { name: 'Confirme seu acesso' })).toBeVisible();
  await expect(page.getByRole('button', { name: /Reenviar código em/ })).toBeDisabled();
  await expect(page.getByRole('button', { name: 'Alterar e-mail' })).toBeVisible();
  const input = page.getByRole('textbox', { name: 'Código de 6 dígitos' });
  await expect(input).toHaveAttribute('autocomplete', 'one-time-code');
  await expect(input).toHaveAttribute('inputmode', 'numeric');
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
    viewportWidth,
  );
  await page.clock.setFixedTime(new Date('2026-01-20T15:00:00Z'));
  const code = delivery.code(participantEmail);
  await input.fill(code.slice(0, 3) + ' ' + code.slice(3));
  await expect(input).toHaveValue(code);
  await page.getByRole('button', { name: 'Confirmar acesso' }).click();
  await expect(
    page.getByRole('heading', { name: 'Olá, Pessoa fictícia do navegador!' }),
  ).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Meu extrato' })).toBeVisible();
  await page.reload();
  await expect(
    page.getByRole('heading', { name: 'Olá, Pessoa fictícia do navegador!' }),
  ).toBeVisible();
  expect((await page.request.get('/api/bolao')).status()).toBe(401);
  const workspace = page.getByRole('navigation', { name: 'Área do participante' });
  await expect(workspace).toHaveCSS(
    'position',
    testInfo.project.name === 'iphone' ? 'fixed' : 'sticky',
  );
  await expect(page.getByText('Você está em dia.')).toBeVisible();
  await expect(workspace.getByRole('button', { name: 'Extrato' })).toHaveAttribute(
    'aria-current',
    'page',
  );
  await expect(workspace.getByRole('button')).toHaveCount(3);
  await expect(page.getByLabel('Data inicial', { exact: true })).toHaveValue('2025-12-21');
  const start = page.getByLabel('Data inicial', { exact: true });
  const end = page.getByLabel('Data final', { exact: true });
  await expect(end).toHaveValue('2026-01-20');
  const firstDate = (await start.boundingBox())!;
  const lastDate = (await end.boundingBox())!;
  expect(firstDate.x + firstDate.width).toBeLessThanOrEqual(lastDate.x + 1);
  expect(Math.abs(firstDate.y - lastDate.y)).toBeLessThanOrEqual(1);
  expect(
    (await page.getByRole('button', { name: 'Restaurar período' }).boundingBox())?.height,
  ).toBeGreaterThanOrEqual(44);
  await expect(page.getByText('Movimentação fictícia de terceiro')).toHaveCount(0);
  const balance = page.getByText(/R\$\s*23,50/);
  await expect(balance).toBeVisible();
  const beforeCopy = await (await page.request.get('/api/participant/home')).json();
  await page.evaluate(() => {
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: {
        async writeText(text: string) {
          document.documentElement.dataset.copied = text;
        },
      },
    });
  });
  await page.getByRole('button', { name: 'Copiar chave PIX' }).click();
  await expect(page.getByText('Chave PIX copiada.')).toBeVisible();
  await expect(page.locator('html')).toHaveAttribute('data-copied', fictitiousPix);
  await page.evaluate(() => {
    delete document.documentElement.dataset.copied;
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: undefined });
  });
  await page.getByRole('button', { name: 'Copiar chave PIX' }).click();
  await expect(page.getByRole('textbox', { name: 'Chave PIX do bolão' })).toHaveValue(
    fictitiousPix,
  );
  await expect(
    page.getByText('Copie a chave selecionada usando o menu do dispositivo.'),
  ).toBeVisible();
  expect(await (await page.request.get('/api/participant/home')).json()).toEqual(beforeCopy);
  await expect(balance).toBeVisible();
  await expect(page.getByText('Estorno fictício parcial')).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
    viewportWidth,
  );
  await page.getByRole('button', { name: 'Próxima' }).click();
  await expect(page.getByText('Crédito fictício inicial')).toBeVisible();
  await page.getByLabel('Data inicial', { exact: true }).fill('2026-01-12');
  await page.getByLabel('Data final', { exact: true }).fill('2026-01-12');
  await page.getByRole('button', { name: 'Filtrar período' }).click();
  await expect(page.getByText('Estorno fictício parcial')).toBeVisible();
  await expect(page.getByText('Crédito fictício inicial')).toHaveCount(0);
  await page.clock.setFixedTime(new Date('2026-01-21T15:00:00Z'));
  await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
  await expect(page.getByLabel('Data inicial', { exact: true })).toHaveValue('2026-01-12');
  await expect(page.getByLabel('Data final', { exact: true })).toHaveValue('2026-01-12');
  await page.getByRole('button', { name: 'Restaurar período' }).click();
  await expect(page.getByLabel('Data inicial', { exact: true })).toHaveValue('2025-12-22');
  await expect(page.getByLabel('Data final', { exact: true })).toHaveValue('2026-01-21');
  await expect(page.getByRole('button', { name: 'Próxima' })).toBeVisible();
  await workspace.getByRole('button', { name: 'Jogos' }).click();
  await expect(page.getByText('Mega-Sena fictícia futura')).toBeVisible();
  await expect(page.getByText('Sorteio fictício de terceiro')).toHaveCount(0);
  await page.getByRole('button', { name: 'Histórico individual' }).click();
  await expect(page.getByText('Cancelado', { exact: true })).toBeVisible();
  await expect(page.getByText('Sorteio fictício anterior')).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
    viewportWidth,
  );
  await workspace.getByRole('button', { name: 'Perfil' }).click();
  await expect(page.getByText(participantEmail)).toBeVisible();
  expect(
    await page.evaluate(async () => ({
      local: localStorage.length,
      databases: (await indexedDB.databases?.())?.length ?? 0,
    })),
  ).toEqual({ local: 0, databases: 0 });
  await page.getByRole('button', { name: 'Sair', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Receber código de acesso' })).toBeVisible();
  await expect(page.getByText(participantEmail, { exact: true })).toHaveCount(0);
  const secondEmail = 'pendente@example.test';
  await page.getByRole('textbox', { name: 'E-mail', exact: true }).fill(secondEmail);
  await page.getByRole('button', { name: 'Receber código de acesso' }).click();
  await expect(input).toBeVisible();
  await input.fill(delivery.code(secondEmail));
  await page.getByRole('button', { name: 'Confirmar acesso' }).click();
  await expect(page.getByText('Contribuição pendente.')).toBeVisible();
  await expect(page.getByText('Regularizar contribuição via PIX', { exact: true })).toBeVisible();
  await expect(balance).toHaveCount(0);
  const token = (await page.context().cookies()).find(
    ({ name }) => name === 'bolao_participant',
  )!.value;
  await db.db
    .update(participantSessions)
    .set({ revokedAt: new Date() })
    .where(eq(participantSessions.tokenHash, createHash('sha256').update(token).digest('hex')));
  await workspace.getByRole('button', { name: 'Perfil' }).click();
  await expect(page.getByRole('button', { name: 'Receber código de acesso' })).toBeVisible();
  await expect(page.getByText('Contribuição pendente.')).toHaveCount(0);
  await page.getByRole('link', { name: 'Acesso administrativo' }).click();
  await expect(page.getByRole('button', { name: 'Entrar', exact: true })).toBeVisible();
  // The other scenarios already exercise the admin form and share its loopback IP budget.
  const admin = await server.inject({
    method: 'POST',
    url: '/api/auth/login',
    remoteAddress: '192.0.2.10',
    headers: { origin: new URL(page.url()).origin },
    payload: { login: 'ficticio-login-participante', password },
  });
  expect(admin.statusCode).toBe(204);
  const [name, value] = String(admin.headers['set-cookie']).split(';')[0].split('=');
  await page.context().addCookies([{ name, value, url: new URL(page.url()).origin }]);
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Início' })).toBeVisible();
  await section(page, 'Participantes');
  await page.getByRole('link', { name: 'Pessoa fictícia do navegador' }).click();
  const access = page.getByRole('region', { name: 'Acesso ao aplicativo' });
  await expect(access.getByText('Último acesso bem-sucedido')).toBeVisible();
  await expect(access.getByText('Sessões válidas')).toBeVisible();
  await access.getByRole('button', { name: 'Revogar sessões e códigos' }).click();
  await access.getByRole('button', { name: 'Confirmar revogação' }).click();
  await expect(access.getByRole('status')).toHaveText('Sessões e códigos revogados.');
});
