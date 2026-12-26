import { expect, test } from '@playwright/test';
import { CASO, DESAPARECIDA, entrarPelaTela, naFila, simularBackend } from './apoio';

test.beforeEach(async ({ page }) => {
  await simularBackend(page);
  await entrarPelaTela(page);
  await naFila(page);
});

test.describe('candidatos do caso (US-29)', () => {
  test('(!) só compara quando a pessoa pede, e abre o candidato lado a lado', async ({ page }) => {
    let pedidos = 0;
    page.on('request', (r) => { if (r.url().endsWith('/candidatos')) pedidos += 1; });

    await page.goto(`/casos/${CASO.coCaso}`);
    await expect(page.getByRole('heading', { name: CASO.coCaso })).toBeVisible();
    expect(pedidos).toBe(0);

    await page.getByRole('button', { name: 'Comparar com desaparecidos' }).click();
    const candidatos = page.getByRole('region', { name: 'Candidatos' }).getByRole('listitem');
    await expect(candidatos).toHaveCount(2);
    expect(pedidos).toBe(1);

    // Ordem do servidor: maior escore primeiro.
    await expect(candidatos.nth(0)).toContainText(DESAPARECIDA.nome);
    await expect(candidatos.nth(0).getByLabel('Escore 100 de 100')).toBeVisible();
    await expect(candidatos.nth(1)).toContainText('José Santos');

    await candidatos.nth(0).getByText('Lado a lado').click();
    const tabela = candidatos.nth(0).getByRole('table');
    await expect(tabela).toBeVisible();
    await expect(tabela.getByRole('row', { name: /Sexo aparente/ })).toContainText('Compatível');
    await expect(tabela.getByRole('row', { name: /Marca identificadora/ })).toContainText('Comparar a olho');
    await expect(candidatos.nth(0)).toContainText(DESAPARECIDA.telefone);
  });

  test('o candidato abre pelo teclado', async ({ page }) => {
    await page.goto(`/casos/${CASO.coCaso}`);
    await page.getByRole('button', { name: 'Comparar com desaparecidos' }).click();
    const primeiro = page.getByRole('region', { name: 'Candidatos' }).getByRole('listitem').first();
    await primeiro.locator('summary').focus();
    await page.keyboard.press('Enter');
    await expect(primeiro.getByRole('table')).toBeVisible();
  });
});

test.describe('desaparecidos', () => {
  test('a aba da barra leva à lista, e um cadastro novo aparece nela', async ({ page }) => {
    await page.getByRole('navigation', { name: 'Regulação' }).getByRole('link', { name: 'Desaparecidos' }).click();
    await expect(page).toHaveURL(/\/desaparecidos$/);
    await expect(page.getByRole('heading', { name: 'Desaparecidos' })).toBeVisible();
    await expect(page.getByRole('row', { name: new RegExp(DESAPARECIDA.nome) })).toBeVisible();

    const form = page.getByRole('form', { name: 'Cadastrar desaparecido' });
    await form.getByLabel('Nome').fill('Carlos Lima');
    await form.getByLabel('Desapareceu em').fill('2026-10-01');
    await form.getByLabel('Sexo').selectOption('M');
    await form.getByLabel('Fonte').fill('BO 123/2026');
    await form.getByLabel('Contato', { exact: true }).fill('Irmã');
    await form.getByRole('button', { name: 'Cadastrar' }).click();

    await expect(page.getByRole('status')).toContainText('Carlos Lima cadastrado como DES-2026-NOVO1');
    await expect(page.getByRole('row', { name: /Carlos Lima/ })).toContainText('Procurado');
    await expect(page.getByText('2 procurados')).toBeVisible();
  });

  test('marcar localizado tira da conta de procurados', async ({ page }) => {
    await page.goto('/desaparecidos');
    const linha = page.getByRole('row', { name: new RegExp(DESAPARECIDA.nome) });
    await linha.getByRole('button', { name: 'Localizado' }).click();
    await expect(page.getByRole('status')).toContainText(`${DESAPARECIDA.nome}: localizado.`);
    await expect(linha).toContainText('Localizado');
    await expect(page.getByText('0 procurados')).toBeVisible();
  });
});
