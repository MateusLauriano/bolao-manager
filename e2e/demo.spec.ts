import { expect, test, type Locator, type Page } from '@playwright/test';

async function enter(page: Page) {
  await page.goto('/');
  await expect(page.getByText('Modo demonstração')).toBeVisible();
  await page.getByRole('button', { name: 'Entrar como administrador' }).click();
}

async function go(page: Page, section: string) {
  const primary = page.getByRole('navigation', { name: 'Navegação principal' });
  const tab = primary.getByRole('link', { name: section, exact: true });
  if (await tab.isVisible()) {
    await tab.click();
    return;
  }
  const more = primary.getByRole('button', { name: 'Mais', exact: true });
  if (await more.isVisible()) await more.click();
  await page
    .getByRole('navigation', { name: 'Seções' })
    .getByRole('link', { name: section, exact: true })
    .click();
}

const dialog = (page: Page) => page.getByRole('dialog');
async function preview(page: Page) {
  await dialog(page).getByRole('button', { name: 'Ver prévia' }).click();
}
async function confirm(page: Page) {
  await dialog(page).getByRole('button', { name: 'Confirmar', exact: true }).click();
  await expect(dialog(page)).toBeHidden();
}

test('individual movements, inactivation block and partial reversal', async ({ page }) => {
  await enter(page);
  await go(page, 'Participantes');
  await page.getByRole('link', { name: 'Bruno Lima' }).click();
  await page.getByRole('button', { name: 'Inativar', exact: true }).click();
  await preview(page);
  await expect(dialog(page).getByRole('alert')).toContainText('há jogo em andamento');
  await dialog(page).getByRole('button', { name: 'Desistir' }).click();

  await page.getByRole('button', { name: 'Nova movimentação' }).click();
  await dialog(page).getByLabel('Valor (R$)').fill('5000');
  await dialog(page).getByLabel('Descrição').fill('Recebimento de teste');
  await preview(page);
  await expect(dialog(page).getByText('Saldo de Bruno Lima')).toBeVisible();
  await expect(dialog(page).getByRole('region', { name: 'Saldo de Bruno Lima' })).toContainText(
    /-R\$\s*10,50.*39,50/,
  );
  await confirm(page);

  await page.getByRole('button', { name: 'Nova movimentação' }).click();
  await dialog(page).getByLabel('Tipo').selectOption('Ajuste positivo');
  await dialog(page).getByLabel('Valor (R$)').fill('1000');
  await dialog(page).getByLabel('Descrição').fill('Ajuste de teste');
  await preview(page);
  await dialog(page).getByText('Impacto no caixa e nos demais saldos').click();
  await expect(dialog(page).locator('.effects')).toContainText(/470,00.*470,00/);
  await confirm(page);

  await go(page, 'Estornos');
  const original = page.getByRole('listitem').filter({
    has: page.getByRole('button', { name: 'Estornar', exact: true }),
    hasText: 'Recebimento de teste',
  });
  await original.getByRole('button', { name: 'Estornar', exact: true }).click();
  await dialog(page).getByLabel('Valor (R$)').fill('2000');
  await dialog(page).getByLabel('Motivo').fill('Estorno parcial de teste');
  await preview(page);
  await expect(dialog(page).getByRole('heading', { name: 'Confirmar estorno' })).toBeVisible();
  await expect(dialog(page).getByRole('region', { name: 'Saldo de Bruno Lima' })).toContainText(
    /49,50.*29,50/,
  );
  await expect(dialog(page).getByText('Lançamento original')).toBeVisible();
  await confirm(page);
  await expect(original).toContainText('30,00');
  await original.getByRole('button', { name: 'Estornar', exact: true }).click();
  await dialog(page).getByLabel('Valor (R$)').fill('3100');
  await dialog(page).getByLabel('Motivo').fill('Acima do limite');
  await preview(page);
  await expect(dialog(page).getByRole('alert')).toContainText('acima do limite');
});

test('game lifecycle keeps members fixed and separates bank effects', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-12-13T15:00:00Z'));
  await enter(page);
  await go(page, 'Jogos');
  await page.getByRole('button', { name: 'Novo jogo' }).click();
  await dialog(page).getByLabel('Descrição').fill('Mega-Sena de teste');
  await dialog(page).getByLabel('Prêmio estimado (R$)').fill('3400000000');
  await dialog(page).getByLabel('Contribuição individual (R$)').fill('1000');
  await preview(page);
  await expect(dialog(page)).toContainText(/5 participantes.*50,00/);
  await expect(
    dialog(page).getByRole('heading', { name: 'Confirmar cadastro do jogo' }),
  ).toBeVisible();
  await expect(dialog(page).getByRole('region', { name: 'Valores do jogo' })).toContainText(
    /Contribuição individual.*10,00.*Cobrança total.*50,00/,
  );
  await dialog(page).getByText('Impacto no caixa e nos demais saldos').click();
  await expect(dialog(page).locator('.effects')).toContainText(/420,00.*420,00/);
  await confirm(page);

  await go(page, 'Participantes');
  await page.getByRole('button', { name: 'Novo participante' }).click();
  await dialog(page).getByLabel('Nome').fill('Gabriela Teste');
  await dialog(page).getByLabel('E-mail (opcional)').fill('gabi@example.com');
  await preview(page);
  await expect(dialog(page).getByRole('region', { name: 'Dados de contato' })).toContainText(
    /Telefone.*Não informado.*gabi@example.com/,
  );
  await confirm(page);
  await page.getByRole('link', { name: 'Gabriela Teste' }).click();
  await page.getByRole('button', { name: 'Editar dados' }).click();
  await dialog(page).getByLabel('E-mail (opcional)').fill('');
  await preview(page);
  await expect(
    dialog(page).getByRole('region', { name: 'Alterações do participante' }),
  ).toContainText(/Antes: gabi@example.com.*Depois: Não informado/);
  await confirm(page);
  await expect(page.getByRole('region', { name: 'Acesso ao aplicativo' })).toContainText(
    'E-mail cadastrado: Não informado',
  );
  for (const [button, title, before, after] of [
    ['Inativar', 'Confirmar inativação', 'Ativo', 'Inativo'],
    ['Reativar', 'Confirmar reativação', 'Inativo', 'Ativo'],
  ]) {
    await page.getByRole('button', { name: button, exact: true }).click();
    await preview(page);
    const review = dialog(page).getByRole('region', { name: 'Situação do participante' });
    await expect(dialog(page).getByRole('heading', { name: title })).toBeVisible();
    await expect(review).toContainText(
      new RegExp(`Situação atual.*${before}.*Após confirmar.*${after}`),
    );
    await confirm(page);
    await expect(page.getByText(after, { exact: true })).toBeVisible();
  }
  await go(page, 'Jogos');
  await page.getByRole('link', { name: 'Mega-Sena de teste' }).click();
  await expect(page.getByRole('heading', { name: 'Participantes originais · 5' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Gabriela Teste' })).toHaveCount(0);
  await page.getByRole('button', { name: 'Cancelar jogo' }).click();
  await preview(page);
  await expect(dialog(page)).toContainText(/Devolução de .*10,00/);
  await expect(
    dialog(page).getByRole('heading', { name: 'Confirmar cancelamento do jogo' }),
  ).toBeVisible();
  await expect(
    dialog(page).locator('.movement-summary').filter({ hasText: 'Total devolvido' }),
  ).toContainText('50,00');
  await dialog(page).getByText('Participantes originais · 5', { exact: true }).click();
  await expect(dialog(page).getByRole('listitem')).toHaveCount(5);
  await expect(dialog(page).getByText('Gabriela Teste')).toHaveCount(0);
  await confirm(page);
  await expect(page.getByText('Cancelado', { exact: true })).toBeVisible();

  await go(page, 'Jogos');
  await page.getByRole('link', { name: /Concurso 3092/ }).click();
  await page.getByRole('button', { name: 'Editar jogo' }).click();
  const forecast = dialog(page).getByLabel('Valor previsto do jogo (R$)');
  await forecast.fill('3500');
  await preview(page);
  await confirm(page);
  await page.getByRole('button', { name: 'Editar jogo' }).click();
  await expect(forecast).toHaveValue('35,00');
  await expect(dialog(page).getByLabel('Contribuição individual (R$)')).toHaveCount(0);
  await dialog(page).getByLabel('Prêmio estimado (R$)').fill('3600000000');
  await preview(page);
  await expect(dialog(page).getByRole('region', { name: 'Alterações do jogo' })).toContainText(
    /34\.000\.000,00.*36\.000\.000,00/,
  );
  await expect(
    dialog(page).locator('.movement-summary').filter({ hasText: 'por pessoa' }),
  ).toContainText('9.000.000,00');
  await expect(dialog(page).getByRole('region', { name: 'Alterações do jogo' })).not.toContainText(
    'Valor previsto do jogo',
  );
  await confirm(page);
  await page.getByRole('button', { name: 'Editar jogo' }).click();
  await expect(forecast).toHaveValue('35,00');
  await forecast.fill('0');
  await preview(page);
  await expect(dialog(page)).toContainText(/Valor previsto do jogo.*35,00.*0,00/);
  await confirm(page);
  await expect(page.getByText(/R\$\s*36\.000\.000,00/)).toBeVisible();
  await page.getByRole('button', { name: 'Finalizar jogo' }).click();
  await dialog(page).getByLabel('Custo real (R$)').fill('2100');
  await preview(page);
  await expect(dialog(page).getByRole('heading', { name: 'Confirmar finalização' })).toBeVisible();
  await expect(dialog(page).getByRole('region', { name: 'Faturas em aberto' })).toContainText(
    /25,00.*46,00/,
  );
  await dialog(page).getByText('Impacto no caixa e nos demais saldos').click();
  await expect(dialog(page).locator('.effects')).toContainText(/420,00.*420,00/);
  await confirm(page);
  await expect(page.getByText('Finalizado', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Corrigir custo real' }).click();
  await dialog(page).getByLabel('Novo custo real (R$)').fill('1600');
  await dialog(page).getByLabel('Motivo').fill('Correção do custo');
  await preview(page);
  await expect(
    dialog(page).getByRole('heading', { name: 'Confirmar correção de custo' }),
  ).toBeVisible();
  await expect(dialog(page).getByRole('region', { name: 'Custo do jogo' })).toContainText(
    /21,00.*16,00/,
  );
  await expect(dialog(page).getByRole('region', { name: 'Faturas em aberto' })).toContainText(
    /46,00.*41,00/,
  );
  await confirm(page);
  await expect(page.getByText('Finalizado', { exact: true })).toBeVisible();
});

test('collective, WhatsApp, audit, responsive navigation and reset', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-11-30T15:00:00Z'));
  await enter(page);
  await go(page, 'Crédito coletivo');
  await page.getByRole('button', { name: 'Novo crédito coletivo' }).click();
  await dialog(page).getByLabel('Valor por participante (R$)').fill('500');
  await dialog(page).getByLabel('Descrição').fill('Rateio de teste');
  await preview(page);
  await expect(dialog(page)).toContainText(/5 participantes.*25,00/);
  await confirm(page);
  await page.getByRole('button', { name: 'Estornar integralmente' }).click();
  await dialog(page).getByLabel('Motivo').fill('Reverter rateio');
  await preview(page);
  await expect(
    dialog(page).getByRole('heading', { name: 'Confirmar estorno coletivo' }),
  ).toBeVisible();
  await expect(dialog(page)).toContainText(/5 beneficiários originais/);
  await expect(dialog(page).getByRole('region', { name: 'Saldo bancário' })).toContainText(
    /445,00.*420,00/,
  );
  await confirm(page);
  await expect(page.getByText(/Estornado/)).toBeVisible();
  await go(page, 'Configurações');
  await page.getByRole('button', { name: 'Alterar PIX' }).click();
  await dialog(page).getByLabel('Chave PIX fictícia').fill('teste@example.com');
  await preview(page);
  await expect(dialog(page).getByRole('region', { name: 'Chave PIX da mensagem' })).toContainText(
    'Depois: teste@example.com',
  );
  await confirm(page);
  await go(page, 'WhatsApp');
  await page.getByRole('button', { name: 'Gerar mensagem' }).click();
  const message = page.getByRole('textbox', { name: 'Texto para WhatsApp' });
  await expect(message).toHaveValue(/Concurso 3092[\s\S]*teste@example.com[\s\S]*Bruno Lima/);
  await expect(message).not.toHaveValue(/Saldo bancário|Saldo de contribuição|Diferença/);
  await page.getByRole('button', { name: 'Copiar mensagem' }).click();
  await expect(page.getByRole('status')).toHaveText(/Mensagem copiada|Texto selecionado/);
  await go(page, 'Histórico');
  await expect(page.getByText('Mensagem para WhatsApp gerada')).toBeVisible();
  const reversal = page.locator('.audit-entries details').nth(2);
  await reversal.locator('summary').click();
  const impact = reversal.getByRole('region', { name: 'Impacto financeiro' });
  await expect(impact.locator('dd')).toHaveCount(15);
  await expect(impact.locator('dl').first()).toContainText(/445,00.*420,00.*-R.*25,00/);
  await expect(impact.locator('dl').last()).toContainText(/VariaçãoR.*0,00/);
  await page.locator('.audit-entries summary').last().click();
  await expect(page.getByText(/Registro parcial/)).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
    await page.evaluate(() => window.innerWidth),
  );
  const menu = page.getByRole('button', { name: 'Mais', exact: true });
  if (await menu.isVisible()) await menu.click();
  await page.getByRole('button', { name: 'Reiniciar dados' }).click();
  await confirm(page);
  await expect(page.getByRole('heading', { name: 'Início' })).toBeVisible();
  await go(page, 'Histórico');
  await expect(page.getByText('Cenário demonstrativo carregado')).toBeVisible();
  await expect(page.getByText('Mensagem para WhatsApp gerada')).toHaveCount(0);
});

test('bank operations reject future dates and preview cash without changing contributions', async ({
  page,
}) => {
  await page.clock.setFixedTime(new Date('2026-12-16T02:59:59Z'));
  await enter(page);
  await go(page, 'Financeiro');
  await page.getByRole('button', { name: 'Novo lançamento bancário' }).click();
  await dialog(page).getByLabel('Tipo').selectOption('Saída bancária');
  await dialog(page).getByLabel('Valor (R$)').fill('3000');
  await dialog(page).getByLabel('Descrição').fill('Tarifa fictícia');
  const effectiveDate = dialog(page).getByLabel('Data efetiva');
  const today = await effectiveDate.inputValue();
  await effectiveDate.fill('2099-01-01');
  await preview(page);
  await expect(dialog(page).getByRole('alert')).toContainText('não pode ser futura');
  await effectiveDate.fill(today);
  await preview(page);
  await expect(dialog(page).getByRole('region', { name: 'Saldo bancário' })).toContainText(
    /420,00.*390,00/,
  );
  await dialog(page).getByText('Impacto nos demais saldos').click();
  await expect(dialog(page).locator('.effects')).toContainText(/202,50.*202,50/);
  await page.keyboard.press('Escape');
  await expect(page.getByText('Tarifa fictícia')).toHaveCount(0);
  await page.getByRole('button', { name: 'Novo lançamento bancário' }).click();
  await dialog(page).getByLabel('Tipo').selectOption('Saída bancária');
  await dialog(page).getByLabel('Valor (R$)').fill('3000');
  await dialog(page).getByLabel('Descrição').fill('Tarifa fictícia');
  await effectiveDate.fill('2026-12-10');
  await preview(page);
  await confirm(page);
  await expect(page.getByRole('listitem').filter({ hasText: 'Tarifa fictícia' })).toContainText(
    /-R\$\s*30,00/,
  );
  await go(page, 'Estornos');
  await page
    .getByRole('listitem')
    .filter({ hasText: 'Tarifa fictícia' })
    .getByRole('button', { name: 'Estornar' })
    .click();
  await expect(effectiveDate).toHaveAttribute('min', '2026-12-10');
  await expect(effectiveDate).toHaveAttribute('max', '2026-12-15');
  await dialog(page).getByLabel('Motivo').fill('Correção fictícia');
  for (const invalid of ['2026-12-09', '2026-12-16']) {
    await effectiveDate.fill(invalid);
    await preview(page);
    await expect(dialog(page).locator('input[name=date]:invalid')).toHaveCount(1);
  }
  await effectiveDate.fill('2026-12-10');
  await preview(page);
  await confirm(page);
});

test('dashboard participant search ignores case and accents, shows balances and supports reselection', async ({
  page,
}) => {
  await enter(page);
  await go(page, 'Participantes');
  await page.getByRole('button', { name: 'Novo participante' }).click();
  await dialog(page).getByLabel('Nome').fill('Ágata Teste');
  await preview(page);
  await confirm(page);
  await go(page, 'Início');

  const quick = page.getByRole('region', { name: 'Ações rápidas' });
  await quick.getByRole('button', { name: 'Lançamento individual' }).click();
  const search = dialog(page).getByRole('searchbox', { name: 'Buscar participante ativo' });
  const participants = dialog(page).getByRole('list', { name: 'Participantes ativos' });
  await expect(participants.getByRole('listitem')).toHaveText([
    /Ágata Teste.*0,00/,
    /Ana Ribeiro.*118,50/,
    /Bruno Lima.*10,50/,
    /Camila Nunes.*34,50/,
    /Diego Reis.*60,00/,
    /Elisa Moura.*0,00/,
  ]);
  await search.fill('fAbIo');
  await expect(dialog(page).getByText('Nenhum participante ativo encontrado.')).toBeVisible();
  await search.fill('gAtA');
  await expect(participants.getByRole('button')).toHaveCount(1);
  await participants.getByRole('button', { name: /Ágata Teste/ }).click();
  await dialog(page).getByLabel('Tipo').selectOption('Devolução');
  await dialog(page).getByLabel('Valor (R$)').fill('1000');
  await dialog(page).getByLabel('Descrição').fill('Devolução pelo dashboard');
  await preview(page);
  await expect(dialog(page).getByRole('alert')).toContainText('saldo individual negativo');
  await expect(dialog(page).getByText('Saldo de Ágata Teste')).toBeVisible();

  await dialog(page).getByRole('button', { name: 'Alterar participante' }).click();
  await search.fill('lÍsA');
  await participants.getByRole('button', { name: /Elisa Moura/ }).click();
  await expect(dialog(page).getByLabel('Valor (R$)')).toHaveValue('10,00');
  await expect(dialog(page).getByLabel('Tipo')).toHaveValue('Devolução');
  await preview(page);
  await expect(dialog(page).getByText('Saldo de Elisa Moura')).toBeVisible();
  await expect(dialog(page).getByRole('alert')).toContainText('saldo individual negativo');
  await confirm(page);
  await expect(page).toHaveURL(/#\/dashboard$/);
  await expect(page.getByRole('link', { name: 'Elisa Moura' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Ágata Teste' })).toHaveCount(0);
  await expect(page.getByText('410,00', { exact: false })).toBeVisible();
  await quick.getByRole('button', { name: 'Lançamento individual' }).click();
  await expect(
    participants.getByRole('button', { name: /Elisa Moura.*-R\$\s*10,00/ }),
  ).toBeVisible();
  await dialog(page).getByRole('button', { name: 'Desistir' }).click();
});

test('dashboard game, bank and collective actions update in place and cancel without effects', async ({
  page,
}) => {
  await enter(page);
  await go(page, 'Início');
  const quick = page.getByRole('region', { name: 'Ações rápidas' });
  const url = page.url();
  const metric = (label: string) => page.getByRole('article').filter({ hasText: label });
  const bank = metric('Saldo bancário');
  const contributions = metric('Saldo de contribuição');

  const gameName = 'Jogo pelo dashboard';
  await quick.getByRole('button', { name: 'Novo jogo' }).click();
  await dialog(page).getByLabel('Descrição').fill(gameName);
  await dialog(page).getByLabel('Prêmio estimado (R$)').fill('5000000');
  await dialog(page).getByLabel('Contribuição individual (R$)').fill('100');
  await preview(page);
  await dialog(page).getByRole('button', { name: 'Fechar' }).click();
  await expect(page.getByRole('link', { name: gameName })).toHaveCount(0);
  await expect(contributions).toContainText('202,50');

  await quick.getByRole('button', { name: 'Novo jogo' }).click();
  await dialog(page).getByLabel('Descrição').fill(gameName);
  await dialog(page).getByLabel('Prêmio estimado (R$)').fill('5000000');
  await dialog(page).getByLabel('Contribuição individual (R$)').fill('100');
  await preview(page);
  await confirm(page);
  await expect(page.getByRole('link', { name: gameName })).toBeVisible();
  await expect(contributions).toContainText('197,50');
  await expect(bank).toContainText('420,00');
  await expect(page).toHaveURL(url);

  await quick.getByRole('button', { name: 'Lançamento bancário' }).click();
  await dialog(page).getByLabel('Valor (R$)').fill('2000');
  await dialog(page).getByLabel('Descrição').fill('Entrada pelo dashboard');
  await preview(page);
  await confirm(page);
  await expect(bank).toContainText('440,00');
  await expect(contributions).toContainText('197,50');
  await expect(page).toHaveURL(url);

  await quick.getByRole('button', { name: 'Crédito coletivo' }).click();
  await dialog(page).getByLabel('Valor por participante (R$)').fill('500');
  await dialog(page).getByLabel('Descrição').fill('Crédito pelo dashboard');
  await preview(page);
  await expect(
    dialog(page).getByRole('heading', { name: 'Confirmar crédito coletivo' }),
  ).toBeVisible();
  await expect(dialog(page).getByText(/5 participantes × .*5,00 = .*25,00/)).toBeVisible();
  await expect(dialog(page).getByRole('region', { name: 'Saldo bancário' })).toContainText(
    /440,00.*465,00/,
  );
  await confirm(page);
  await expect(bank).toContainText('465,00');
  await expect(contributions).toContainText('222,50');
  await expect(page).toHaveURL(url);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
    await page.evaluate(() => window.innerWidth),
  );
});

test('financeiro exibe o contexto dos lançamentos e mantém filtros e referências', async ({
  page,
}) => {
  await page.clock.setFixedTime(new Date('2026-12-14T02:00:00Z'));
  await enter(page);
  await go(page, 'Participantes');
  await page.getByRole('link', { name: 'Ana Ribeiro' }).click();
  for (const kind of ['Recebimento', 'Devolução']) {
    await page.getByRole('button', { name: 'Nova movimentação' }).click();
    await dialog(page).getByLabel('Tipo').selectOption(kind);
    await dialog(page)
      .getByLabel('Valor (R$)')
      .fill(kind === 'Recebimento' ? '7000' : '5000');
    await dialog(page)
      .getByLabel('Descrição')
      .fill(kind + ' via Pix');
    await preview(page);
    await confirm(page);
  }
  await go(page, 'Financeiro');
  const ledger = page.locator('.ledger');
  const rows = ledger.locator('.ledger-entries > li');
  for (const kind of ['Recebimento', 'Devolução']) {
    const row = rows.filter({ hasText: kind + ' via Pix' });
    await expect(row.getByText('Ana Ribeiro', { exact: true })).toBeVisible();
    await expect(row.getByText(kind + ' via Pix', { exact: true })).toBeVisible();
    await expect(row.getByText('Identificadores técnicos')).toBeHidden();
    await row.getByText('Registro e referências', { exact: true }).click();
    await row.getByText('Identificadores técnicos', { exact: true }).click();
    await expect(row.getByText('Lançamento vinculado', { exact: true })).toBeVisible();
    expect(await row.evaluate((element) => element.scrollWidth <= element.clientWidth + 1)).toBe(
      true,
    );
  }
  const from = ledger.getByLabel('De', { exact: true });
  const to = ledger.getByLabel('Até', { exact: true });
  await expect(from).toHaveValue('2026-11-13');
  await expect(to).toHaveValue('2026-12-13');
  await expect(rows.filter({ hasText: 'Abertura fictícia do caixa' })).toHaveCount(0);
  await from.fill('2026-11-08');
  await ledger.getByLabel('Ordenar por').selectOption('value');
  await expect(rows.first()).toContainText('Abertura fictícia do caixa');
  await ledger.getByLabel('Tipo').selectOption('Devolução');
  await expect(rows).toHaveCount(1);
  await expect(rows.first()).toContainText('Devolução via Pix');
  await expect(from).toHaveValue('2026-11-08');
  await page.clock.setFixedTime(new Date('2026-12-14T03:00:00Z'));
  await ledger.getByRole('button', { name: 'Restaurar período' }).click();
  await expect(from).toHaveValue('2026-11-14');
  await expect(to).toHaveValue('2026-12-14');
  await expect(ledger.getByLabel('Tipo')).toHaveValue('Devolução');
  await expect(ledger.getByLabel('Ordenar por')).toHaveValue('value');
});

test('aplica a máscara de centavos durante a digitação e preserva o valor na prévia', async ({
  page,
}) => {
  await enter(page);
  await page.getByRole('button', { name: 'Lançamento bancário' }).click();
  const amount = dialog(page).getByLabel('Valor (R$)');
  await expect(amount).toHaveAttribute('inputmode', 'numeric');
  await amount.pressSequentially('150000');
  await expect(amount).toHaveValue('1.500,00');
  await amount.press('Backspace');
  await expect(amount).toHaveValue('150,00');
  await amount.selectText();
  await amount.press('Delete');
  await expect(amount).toHaveValue('');
  await amount.evaluate((input) => {
    const clipboardData = new DataTransfer();
    clipboardData.setData('text/plain', 'R$ 1.234,56');
    input.dispatchEvent(
      new ClipboardEvent('paste', { clipboardData, bubbles: true, cancelable: true }),
    );
  });
  await expect(amount).toHaveValue('1.234,56');
  await dialog(page).getByLabel('Descrição').fill('Entrada com máscara');
  await preview(page);
  await expect(dialog(page)).toContainText(/1\.234,56/);
});

test('DN-05 distingue cadastro, sorteio, encerramento, despesa, pagamento, estorno e registro', async ({
  page,
}) => {
  const at = (day: string, hour = '15') =>
    page.clock.setFixedTime(new Date(`2026-12-${day}T${hour}:00:00Z`));
  const onDay = async (day: string, scope: Page | Locator = page) => {
    for (const label of ['De', 'Até'])
      await scope.getByLabel(label, { exact: true }).fill('2026-12-' + day);
  };
  const submit = async () => {
    await preview(page);
    await confirm(page);
  };
  await at('02');
  await enter(page);
  await go(page, 'Jogos');
  const name = 'Concurso fictício DN-05';
  await page.getByRole('button', { name: 'Novo jogo' }).click();
  await dialog(page).getByLabel('Descrição').fill(name);
  await dialog(page).getByLabel('Data do sorteio').fill('2026-12-12');
  await dialog(page).getByLabel('Prêmio estimado (R$)').fill('50000');
  await dialog(page).getByLabel('Contribuição individual (R$)').fill('100');
  await submit();
  await at('10');
  await go(page, 'Jogos');
  const game = page.getByRole('link', { name });
  const period = page.getByLabel('Período por');
  await period.selectOption('created');
  await onDay('02');
  await game.click();
  await page.getByRole('button', { name: 'Finalizar jogo' }).click();
  await dialog(page).getByLabel('Custo real (R$)').fill('2000');
  await dialog(page).getByLabel('Data efetiva').fill('2026-12-08');
  await submit();
  await at('14');
  await go(page, 'Jogos');
  for (const [field, expected] of [
    ['created', '02'],
    ['draw', '12'],
    ['closed', '10'],
  ]) {
    await period.selectOption(field);
    for (const day of ['02', '08', '10', '12']) {
      await onDay(day);
      await expect(game).toHaveCount(day === expected ? 1 : 0);
    }
  }
  await go(page, 'Financeiro');
  const picker = dialog(page).getByRole('checkbox', { name: /Concurso fictício DN-05/ });
  const openPicker = async () => {
    await page.getByRole('button', { name: 'Baixa financeira de jogos' }).click();
    await onDay('08', dialog(page));
    await expect(picker).toHaveCount(0);
    await onDay('10', dialog(page));
    await expect(picker).toBeVisible();
  };
  await openPicker();
  await picker.check();
  await dialog(page).getByLabel('Descrição').fill('Pagamento DN-05');
  await dialog(page).getByLabel('Data efetiva do pagamento').fill('2026-12-11');
  await submit();
  await at('14', '16');
  await go(page, 'Estornos');
  await page
    .getByRole('listitem')
    .filter({ hasText: 'Pagamento DN-05' })
    .getByRole('button', { name: 'Estornar integralmente' })
    .click();
  await dialog(page).getByLabel('Motivo').fill('Restituição DN-05');
  await dialog(page).getByLabel('Data efetiva').fill('2026-12-13');
  await submit();
  await go(page, 'Financeiro');
  const entries = page
    .locator('.ledger-entries > li > div:first-child > strong')
    .filter({ hasText: /DN-05/ });
  await expect(entries).toHaveText(['Restituição DN-05', 'Pagamento DN-05']);
  await onDay('11');
  await expect(entries).toHaveText(['Pagamento DN-05']);
  await onDay('13');
  await expect(entries).toHaveText(['Restituição DN-05']);
  await onDay('14');
  await expect(entries).toHaveCount(0);
  await openPicker();
  await page.keyboard.press('Escape');
  await go(page, 'Histórico');
  const events = page.locator('.audit-entries > li');
  await expect(events.nth(0)).toContainText(/Restituição DN-05.*14\/12\/2026.*13:00:00/);
  await expect(events.nth(1)).toContainText(/Pagamento DN-05.*14\/12\/2026.*12:00:00/);
});
