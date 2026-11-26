import { expect, test } from '@playwright/test';

test('initial screen checks server health', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Bootstrap técnico concluído' })).toBeVisible();
  await expect(page.getByText('Servidor disponível.')).toBeVisible();
});
