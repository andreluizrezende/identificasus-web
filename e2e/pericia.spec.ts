import { expect, test } from '@playwright/test';
import { CASO, DESAPARECIDA, entrarPelaTela, naFila, simularBackend } from './apoio';

test.beforeEach(async ({ page }) => {
  await simularBackend(page);
  await entrarPelaTela(page);
  await naFila(page);
});

test.describe('envio à perícia (US-33)', () => {
  test('(!) guia, envio e laudo identificado: o caso fica resolvido e a pessoa localizada', async ({ page }) => {
    await page.getByRole('navigation', { name: 'Regulação' }).getByRole('link', { name: 'Perícia' }).click();
    await expect(page.getByRole('heading', { name: 'Em perícia' })).toBeVisible();
    await expect(page.getByText('Aguardando envio')).toBeVisible();
    await page.getByRole('link', { name: CASO.coCaso }).click();

    // A guia sai com o que a equipe registrou e a decisão da central.
    const guia = page.getByRole('article', { name: 'Guia de encaminhamento à perícia' });
    await expect(guia).toContainText(CASO.coOcorrenciaSamu);
    await expect(guia).toContainText('Tatuagem rara, sem candidato.');
    await expect(guia).toContainText('Molho de chaves com chaveiro do Bahia');
    await expect(page.getByRole('button', { name: 'Imprimir guia' })).toBeVisible();

    const envio = page.getByRole('form', { name: 'Registrar envio' });
    await envio.getByLabel('Unidade pericial').fill('IML Nina Rodrigues');
    await envio.getByLabel('Protocolo').fill('PRT-2026/0917');
    await envio.getByLabel('Data do envio').fill('2026-10-03');
    await envio.getByRole('button', { name: 'Registrar envio' }).click();
    await expect(page.getByText('Envio registrado. O caso agora aguarda o laudo.')).toBeVisible();
    await expect(guia).toContainText('PRT-2026/0917');

    const laudo = page.getByRole('form', { name: 'Registrar laudo' });
    await laudo.getByRole('radio', { name: /^Identificado/ }).check();
    await laudo.getByLabel('Número do laudo').fill('L-123/2026');
    await laudo.getByLabel('Data do laudo').fill('2026-10-10');
    await laudo.getByLabel('Pessoa no cadastro de desaparecidos').selectOption(DESAPARECIDA.codigo);
    await laudo.getByRole('button', { name: 'Registrar laudo' }).click();

    await expect(page.getByText('Laudo registrado: caso resolvido.')).toBeVisible();
    await expect(page.locator('.titulo .etiqueta')).toHaveText('Resolvido');
    await expect(page.getByText(`identificado: ${DESAPARECIDA.nome}`)).toBeVisible();

    // Sai da lista de perícia e do cadastro de procurados.
    await page.getByRole('link', { name: '← Em perícia' }).click();
    await expect(page.getByText('Nenhum caso em perícia agora.')).toBeVisible();
    await page.getByRole('link', { name: 'Desaparecidos' }).click();
    await expect(page.getByRole('row', { name: new RegExp(DESAPARECIDA.nome) })).toContainText('Localizado');
  });

  test('laudo sem identificação: caso encerrado como não resolvido', async ({ page }) => {
    await page.goto(`/pericias/${CASO.coCaso}`);
    const envio = page.getByRole('form', { name: 'Registrar envio' });
    await envio.getByLabel('Unidade pericial').fill('IML');
    await envio.getByLabel('Protocolo').fill('P-1');
    await envio.getByRole('button', { name: 'Registrar envio' }).click();

    const laudo = page.getByRole('form', { name: 'Registrar laudo' });
    await laudo.getByRole('radio', { name: /Sem identificação/ }).check();
    await laudo.getByLabel('Número do laudo').fill('L-9');
    await laudo.getByRole('button', { name: 'Registrar laudo' }).click();
    await expect(page.getByText('Laudo registrado: caso encerrado sem identificação.')).toBeVisible();
    await expect(page.locator('.titulo .etiqueta')).toHaveText('Não resolvido');
  });
});
