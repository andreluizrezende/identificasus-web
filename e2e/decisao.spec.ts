import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import { CASO, entrarPelaTela, naFila, simularBackend } from './apoio';

/** Rotas que só estes testes usam, por cima do backend simulado. */
async function abrirCaso(page: Page, aoDecidir: (corpo: unknown) => { status?: number; json: unknown }): Promise<void> {
  await simularBackend(page);
  await page.route('**/api/regulacao/casos/*/decisao', (r) => r.fulfill(aoDecidir(r.request().postDataJSON())));
  await entrarPelaTela(page);
  await naFila(page);
  await page.getByRole('link', { name: CASO.coCaso }).click();
  await expect(page.getByRole('heading', { name: 'Decisão' })).toBeVisible();
}

test.describe('decisão do caso (US-31)', () => {
  test('(!) "não resolvido" só com motivo, e o caso sai da fila', async ({ page }) => {
    let corpo: unknown = null;
    await abrirCaso(page, (c) => { corpo = c; return { json: { coCaso: CASO.coCaso, stCaso: 'NAO_RESOLVIDO' } }; });
    const registrar = page.getByRole('button', { name: 'Registrar decisão' });
    await page.getByRole('radio', { name: /Não resolvido/ }).check();
    await page.getByLabel('Motivo').fill('curto');
    await expect(registrar).toBeDisabled();
    await page.getByLabel('Motivo').fill('Buscas esgotadas sem candidato.');
    await registrar.click();
    await expect(page.getByText('Caso decidido: Não resolvido.')).toBeVisible();
    await expect(page.locator('.titulo .etiqueta')).toHaveText('Não resolvido');
    expect(corpo).toEqual({ decisao: 'NAO_RESOLVIDO', motivo: 'Buscas esgotadas sem candidato.' });
    await page.getByRole('link', { name: 'Voltar à fila' }).click();
    await expect(page).toHaveURL(/\/fila$/);
  });

  test('encaminhar à perícia leva à guia', async ({ page }) => {
    await abrirCaso(page, () => ({ json: { coCaso: CASO.coCaso, stCaso: 'PERICIA' } }));
    await page.getByRole('radio', { name: /Encaminhar à perícia/ }).check();
    await page.getByLabel('Motivo').fill('Tatuagem rara, sem candidato.');
    await page.getByRole('button', { name: 'Registrar decisão' }).click();
    await page.getByRole('link', { name: 'Abrir o encaminhamento à perícia' }).click();
    await expect(page.getByRole('article', { name: 'Guia de encaminhamento à perícia' })).toBeVisible();
  });

  test('(!) outra estação decidiu antes: avisa e não finge que gravou', async ({ page }) => {
    await abrirCaso(page, () => ({ status: 409, json: { mensagem: 'Caso já decidido.' } }));
    await page.getByRole('radio', { name: /Não resolvido/ }).check();
    await page.getByLabel('Motivo').fill('Buscas esgotadas sem candidato.');
    await page.getByRole('button', { name: 'Registrar decisão' }).click();
    await expect(page.getByRole('alert')).toHaveText('Outra pessoa acabou de decidir este caso.');
    await expect(page.getByText(/Caso decidido/)).toHaveCount(0);
  });
});

test('(!) as fotos só são pedidas quando alguém clica, e abrem pela URL assinada', async ({ page }) => {
  await simularBackend(page);
  let pedidos = 0;
  const url = 'https://storefalso.private.blob.vercel-storage.com/casos/foto.png';
  await page.route('**/api/regulacao/casos/*/fotos', (r) => {
    pedidos += 1;
    return r.fulfill({ json: [{
      idMidia: 3, dsLegenda: 'Tatuagem de âncora', nuTamanho: 70, capturadaEm: '2026-10-01 01:25:00.000000',
      noAutor: 'Equipe de teste', url, validaAte: '2026-10-01T02:00:00Z',
    }] });
  });
  await page.route(url, (r) => r.fulfill({
    contentType: 'image/png',
    body: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64'),
  }));
  await entrarPelaTela(page);
  await naFila(page);
  await page.getByRole('link', { name: CASO.coCaso }).click();
  await expect(page.getByRole('button', { name: 'Mostrar fotos' })).toBeVisible();
  expect(pedidos).toBe(0);
  await page.getByRole('button', { name: 'Mostrar fotos' }).click();
  await expect(page.getByRole('img', { name: 'Tatuagem de âncora' })).toHaveAttribute('src', url);
  expect(pedidos).toBe(1);
});
