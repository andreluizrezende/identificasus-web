import { expect, test } from '@playwright/test';
import { entrarPelaTela, naFila, simularBackend, simularIndicadores } from './apoio';

test('os números aparecem à esquerda do formulário, sem rolar a tela', async ({ page }) => {
  await simularIndicadores(page);
  await page.goto('/entrar');
  const painel = page.getByRole('region', { name: 'A operação em números' });
  await expect(painel).toContainText('128');
  await expect(painel).toContainText('Números de teste.');
  const [p, f] = [await painel.boundingBox(), await page.locator('form').boundingBox()];
  expect(p!.x + p!.width).toBeLessThan(f!.x);
  expect(await page.evaluate(() => document.documentElement.scrollHeight <= innerHeight)).toBe(true);
});

test('no celular, o formulário vem antes e nada passa da largura', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await simularIndicadores(page);
  await page.goto('/entrar');
  const painel = page.getByRole('region', { name: 'A operação em números' });
  await expect(painel).toBeVisible();
  expect((await page.locator('form').boundingBox())!.y).toBeLessThan((await painel.boundingBox())!.y);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(360);
});

test('(!) sem os números, a entrada funciona do mesmo jeito', async ({ page }) => {
  await simularBackend(page);
  await page.route('**/api/indicadores', (r) => r.fulfill({ status: 500, json: {} }));
  await entrarPelaTela(page);
  await naFila(page);
});
