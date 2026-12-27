import { expect, test } from '@playwright/test';
import { CASO, entrarPelaTela, naFila, simularBackend } from './apoio';

test.beforeEach(async ({ page }) => {
  await simularBackend(page);
  await entrarPelaTela(page);
  await naFila(page);
});

test.describe('publicação na RNDS', () => {
  test('(!) desligada: avisa, sem enviar; o caso sem CPF/CNS volta para a fila', async ({ page }) => {
    await page.getByRole('navigation', { name: 'Regulação' }).getByRole('link', { name: 'RNDS' }).click();
    await expect(page.getByRole('heading', { name: 'Publicação na RNDS' })).toBeVisible();
    await expect(page.getByText('Publicação desligada.')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Enviar agora' })).toHaveCount(0);

    const linha = page.getByRole('row', { name: new RegExp(`${CASO.coCaso}`) });
    await expect(linha).toContainText('Sem CPF/CNS');
    await expect(linha).toContainText('não tem CPF nem CNS');

    await linha.getByRole('button', { name: `Tentar de novo ${CASO.coCaso}` }).click();
    await expect(page.getByText(`${CASO.coCaso} voltou para a fila de envio.`)).toBeVisible();
    await expect(linha).toContainText('Na fila');
    await expect(page.getByRole('list', { name: 'Resumo' })).toContainText('1 Na fila');
  });

  test('o cadastro de desaparecidos pede CPF e CNS e mostra quem não vai para a RNDS', async ({ page }) => {
    await page.goto('/desaparecidos');
    const form = page.getByRole('form', { name: 'Cadastrar desaparecido' });
    await expect(form.getByLabel('CPF (opcional)')).toBeVisible();
    await expect(form.getByLabel('CNS (opcional)')).toBeVisible();
    await expect(page.getByText('Sem CPF nem CNS: não vai para a RNDS').first()).toBeVisible();
  });
});
