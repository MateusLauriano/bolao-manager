import { expect, test } from '@playwright/test';

for (const viewport of [
  { width: 320, height: 640 },
  { width: 1280, height: 800 },
]) {
  test(`páginas legais públicas e navegação em ${viewport.width}px`, async ({ page }) => {
    await page.setViewportSize(viewport);
    const apiRequests: string[] = [];
    page.on('request', (request) => {
      if (new URL(request.url()).pathname.startsWith('/api/')) apiRequests.push(request.url());
    });

    for (const [path, title] of [
      ['/privacidade', 'Política de Privacidade'],
      ['/termos', 'Termos de Uso'],
    ]) {
      expect((await page.goto(path))?.status()).toBe(200);
      expect((await page.reload())?.fromServiceWorker()).toBe(false);
      await expect(page.getByRole('heading', { level: 1, name: title })).toBeVisible();
      await expect(page).toHaveTitle(`${title} | Bolão Manager`);
      await expect(
        page.getByRole('link', { name: 'controle.bolao.app@gmail.com' }),
      ).toHaveAttribute('href', 'mailto:controle.bolao.app@gmail.com');
      if (path === '/privacidade') {
        await expect(page.getByText(/Gmail API/, { exact: false }).first()).toBeVisible();
        await expect(page.getByText(/sessão do participante vale 30 dias/)).toBeVisible();
      } else {
        await expect(
          page.getByText(/estimativa individual não confirma prêmio recebido/),
        ).toBeVisible();
      }
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
        viewport.width,
      );
    }
    expect(apiRequests).toEqual([]);

    const back = page.getByRole('link', { name: 'Voltar para a tela de login' });
    await back.focus();
    await page.keyboard.press('Enter');
    await expect(page.getByRole('button', { name: 'Entrar' })).toBeVisible();
    await page.getByRole('link', { name: 'Política de Privacidade' }).click();
    await expect(page).toHaveURL(/\/privacidade$/);
    await back.click();
    await page.getByRole('link', { name: 'Termos de Uso' }).click();
    await expect(page).toHaveURL(/\/termos$/);
  });
}
