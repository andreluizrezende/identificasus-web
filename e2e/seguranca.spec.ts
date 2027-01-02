import { expect, test } from '@playwright/test';
import { CASO, entrarPelaTela, naFila, simularBackend } from './apoio';
import { ORIGEM, apagar, compilar, scriptEmbutidoRoda, servir } from './producao';

test.use({ baseURL: ORIGEM });

let pasta = '';
test.beforeAll(async () => { test.setTimeout(120_000); pasta = await compilar(); });
test.afterAll(async () => { if (pasta) await apagar(pasta); });

test('(!) a versão compilada funciona sob a CSP de produção, e script embutido não roda', async ({ page }) => {
  const violacoes = await servir(page, pasta);
  await simularBackend(page);
  await entrarPelaTela(page);
  await naFila(page);
  await page.getByRole('link', { name: CASO.coCaso }).click();
  await expect(page.getByRole('heading', { name: CASO.coCaso })).toBeVisible();
  for (const tela of ['/desaparecidos', '/pericias', '/rnds']) {
    await page.goto(tela);
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  }
  expect(violacoes).toEqual([]);

  expect(await scriptEmbutidoRoda(page)).toBe(false);
  await expect.poll(() => violacoes.join()).toContain('script-src');
});

test('(!) a senha não fica guardada no navegador, e sair apaga a sessão', async ({ page }) => {
  await servir(page, pasta);
  await simularBackend(page);
  await entrarPelaTela(page);
  await naFila(page);
  const guardado = () => page.evaluate(() => JSON.stringify([{ ...localStorage }, { ...sessionStorage }, document.cookie]));
  expect(await guardado()).not.toContain('senha-de-teste-e2e');

  await page.getByRole('button', { name: 'Sair' }).click();
  await expect(page).toHaveURL(/\/entrar$/);
  expect(await guardado()).not.toMatch(/acesso-e2e|renovacao-e2e/);
});
