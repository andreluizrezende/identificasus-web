import { expect, test } from '@playwright/test';
import { conferirAcessibilidade } from './acessivel';
import { CASO, entrarPelaTela, naFila, simularBackend } from './apoio';

for (const tela of ['/entrar', '/recuperar-senha']) {
  test(`sem sessão: ${tela}`, async ({ page }) => {
    await page.goto(tela);
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await conferirAcessibilidade(page, tela);
  });
}

for (const tela of ['/fila', `/casos/${CASO.coCaso}`, '/desaparecidos', '/pericias', `/pericias/${CASO.coCaso}`, '/rnds']) {
  test(`regulação: ${tela}`, async ({ page }) => {
    await simularBackend(page);
    await entrarPelaTela(page);
    await naFila(page);
    await page.goto(tela);
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await page.waitForLoadState('networkidle');
    await conferirAcessibilidade(page, tela);
  });
}
