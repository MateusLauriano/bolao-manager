import { expect, test, type Locator, type Page } from '@playwright/test';

test.use({ isMobile: true, hasTouch: true, deviceScaleFactor: 3 });

async function noOverflow(page: Page, area: Locator) {
  await expect(area).toBeVisible();
  const overflow = await area.evaluate((root) => {
    const viewport = document.documentElement.clientWidth;
    const failures = [];
    if (document.documentElement.scrollWidth > viewport + 1) failures.push('página');
    if (root.scrollWidth > root.clientWidth + 1) failures.push('container');
    for (const field of root.querySelectorAll('input, select, textarea')) {
      const rect = field.getBoundingClientRect();
      if (!rect.width) continue;
      const label = field.closest('label')?.getBoundingClientRect();
      if (
        rect.left < -1 ||
        rect.right > viewport + 1 ||
        (label && (rect.left < label.left - 1 || rect.right > label.right + 1))
      ) {
        failures.push(field.getAttribute('type') || field.tagName);
      }
    }
    return failures;
  });
  expect(overflow).toEqual([]);
}

async function go(page: Page, name: string) {
  const tabs = page.getByRole('navigation', { name: 'Navegação principal' });
  const tab = tabs.getByRole('link', { name, exact: true });
  await tab.click();
  await expect(tab).toHaveAttribute('aria-current', 'page');
}

for (const width of [320, 375, 390, 393, 430]) {
  test(`mobile sem overflow a ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 820 });
    await page.goto('/');
    await page.getByRole('button', { name: 'Entrar como administrador' }).click();
    const main = page.getByRole('main');
    await expect(page.getByRole('heading', { name: 'Início' })).toBeVisible();
    await noOverflow(page, main);

    const sections = page.getByRole('navigation', { name: 'Seções' });
    const menu = page.getByRole('button', { name: 'Mais', exact: true });
    await expect(page.getByRole('button', { name: 'Sair', exact: true })).toBeHidden();
    await menu.click();
    await expect(menu).toHaveAttribute('aria-expanded', 'true');
    await expect(sections.getByRole('button', { name: 'Sair' })).toBeVisible();
    await expect(sections.getByRole('link', { name: 'Jogos', exact: true })).toBeHidden();
    await page.keyboard.press('Escape');
    await expect(sections).toBeHidden();
    await expect(menu).toBeFocused();
    const quick = main.getByRole('region', { name: 'Ações rápidas' });
    const buttons = await quick.getByRole('button').evaluateAll((elements) =>
      elements.map((element) => {
        const { x, y, width, height } = element.getBoundingClientRect();
        return { x, y, width, height };
      }),
    );
    expect(buttons).toHaveLength(4);
    expect(buttons[0].y).toBe(buttons[1].y);
    expect(buttons[2].y).toBe(buttons[3].y);
    expect(buttons[2].y).toBeGreaterThan(buttons[0].y);
    expect(buttons[0].x).toBe(buttons[2].x);
    expect(buttons[1].x).toBe(buttons[3].x);
    for (const button of buttons) {
      expect(button.width).toBeGreaterThanOrEqual(44);
      expect(button.height).toBeGreaterThanOrEqual(44);
      expect(button.height).toBe(buttons[0].height);
      expect(button.width).toBeCloseTo(buttons[0].width, 0);
    }

    const modal = page.getByRole('dialog');
    await quick.getByRole('button', { name: 'Lançamento individual' }).click();
    await noOverflow(page, modal);
    await modal.getByRole('searchbox').fill('Bruno');
    await modal.getByRole('button', { name: /Bruno Lima/ }).click();
    const date = modal.locator('input[type=date]');
    await expect(date).toHaveCSS('font-size', '16px');
    await noOverflow(page, modal);
    await modal.getByLabel('Valor (R$)').fill('1000');
    await modal.getByLabel('Descrição').fill('Teste mobile');
    // Exercise the space available when a virtual keyboard reduces the visible height.
    await page.setViewportSize({ width, height: 350 });
    await noOverflow(page, modal);
    for (const name of ['Desistir', 'Ver prévia']) {
      const button = modal.getByRole('button', { name, exact: true });
      await expect(button).toBeInViewport({ ratio: 1 });
      expect((await button.boundingBox())?.height).toBeGreaterThanOrEqual(44);
    }
    await modal.getByRole('button', { name: 'Ver prévia' }).click();
    await expect(modal.getByRole('button', { name: 'Confirmar', exact: true })).toBeInViewport();
    await modal.getByRole('button', { name: 'Fechar', exact: true }).click();
    await page.setViewportSize({ width, height: 820 });

    for (const section of ['Financeiro', 'Jogos', 'Participantes']) {
      await go(page, section);
      if (section === 'Participantes') {
        await main.getByRole('link', { name: 'Bruno Lima' }).click();
      }
      const from = main.getByLabel('De', { exact: true });
      const to = main.getByLabel('Até', { exact: true });
      await noOverflow(page, main);
      await from.fill('2026-01-01');
      await to.fill('2026-12-31');
      await noOverflow(page, main);
      const a = (await from.boundingBox())!;
      const b = (await to.boundingBox())!;
      expect(a.x + a.width).toBeLessThanOrEqual(b.x + 1);
      expect(Math.abs(a.y - b.y)).toBeLessThanOrEqual(1);
      const reset = main.getByRole('button', { name: 'Restaurar período' });
      expect((await reset.boundingBox())?.height).toBeGreaterThanOrEqual(44);
      for (const select of await main.locator('.period-filter-fields select').all()) {
        expect((await select.boundingBox())?.height).toBeGreaterThanOrEqual(44);
      }
    }
  });
}
