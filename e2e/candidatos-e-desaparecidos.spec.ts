import { expect, test } from '@playwright/test';
import {
  CASO, DESAPARECIDA, PROPOSTA_DE_OUTRA_PESSOA, entrarPelaTela, naFila, simularBackend,
} from './apoio';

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

test.describe('vínculo com dupla conferência (US-30)', () => {
  test('propor manda para a conferência: o caso espera outra pessoa, sem candidatos nem decisão', async ({ page }) => {
    await page.goto(`/casos/${CASO.coCaso}`);
    await page.getByRole('button', { name: 'Comparar com desaparecidos' }).click();
    const primeiro = page.getByRole('region', { name: 'Candidatos' }).getByRole('listitem').first();
    await primeiro.getByText('Lado a lado').click();
    await primeiro.getByRole('button', { name: `Propor vínculo com ${DESAPARECIDA.nome}` }).click();
    await primeiro.getByLabel('Justificativa').fill('Sexo, estatura e idade batem com o cadastro.');
    await primeiro.getByRole('button', { name: 'Enviar para conferência' }).click();

    const vinculo = page.getByRole('region', { name: 'Vínculo' });
    await expect(vinculo.getByRole('status')).toContainText('Falta a segunda conferência');
    await expect(vinculo).toContainText('Sexo, estatura e idade batem com o cadastro.');
    await expect(page.locator('.titulo .etiqueta')).toHaveText('Em adjudicação');
    await expect(page.getByRole('region', { name: 'Candidatos' })).toHaveCount(0);
    await expect(page.getByRole('region', { name: 'Decisão' })).toHaveCount(0);
    await expect(vinculo.getByRole('form', { name: 'Segunda conferência' })).toHaveCount(0);
  });

  test('(!) segunda conferência às cegas: confirmar resolve o caso', async ({ page }) => {
    await page.unrouteAll({ behavior: 'ignoreErrors' });
    await simularBackend(page, { vinculoPendente: PROPOSTA_DE_OUTRA_PESSOA });
    await page.goto(`/casos/${CASO.coCaso}`);

    const vinculo = page.getByRole('region', { name: 'Vínculo' });
    await expect(vinculo).toContainText(`${PROPOSTA_DE_OUTRA_PESSOA.propostoPor} propôs vincular este caso a`);
    await expect(vinculo).toContainText('a justificativa de quem propôs fica oculta');
    await expect(vinculo.getByRole('table')).toContainText('Compatível');

    const form = vinculo.getByRole('form', { name: 'Segunda conferência' });
    await form.getByRole('radio', { name: /Confirmar o vínculo/ }).check();
    await form.getByLabel('Sua justificativa').fill('Conferi item a item: tudo bate.');
    await form.getByRole('button', { name: 'Registrar conferência' }).click();

    await expect(vinculo.getByRole('status')).toContainText('Vínculo confirmado: caso resolvido.');
    await expect(page.locator('.titulo .etiqueta')).toHaveText('Resolvido');
    await expect(page.getByRole('region', { name: 'Decisão' })).toHaveCount(0);
  });

  test('(!) quem propôs retira a proposta: o caso volta à fila, e a retirada fica entre as anteriores', async ({ page }) => {
    await page.goto(`/casos/${CASO.coCaso}`);
    await page.getByRole('button', { name: 'Comparar com desaparecidos' }).click();
    const primeiro = page.getByRole('region', { name: 'Candidatos' }).getByRole('listitem').first();
    await primeiro.getByText('Lado a lado').click();
    await primeiro.getByRole('button', { name: `Propor vínculo com ${DESAPARECIDA.nome}` }).click();
    await primeiro.getByLabel('Justificativa').fill('Sexo, estatura e idade batem com o cadastro.');
    await primeiro.getByRole('button', { name: 'Enviar para conferência' }).click();

    const vinculo = page.getByRole('region', { name: 'Vínculo' });
    await vinculo.getByRole('button', { name: 'Retirar proposta' }).click();
    const retirada = vinculo.getByRole('form', { name: 'Retirar proposta' });
    await retirada.getByLabel('Por que retirar').fill('Escolhi o cadastro errado na comparação.');
    await retirada.getByRole('button', { name: 'Confirmar retirada' }).click();

    await expect(page.locator('.titulo .etiqueta')).toHaveText('Em análise');
    await expect(page.getByRole('region', { name: 'Candidatos' })).toBeVisible();
    await expect(page.getByRole('region', { name: 'Decisão' })).toBeVisible();
    const anterior = page.getByRole('region', { name: 'Vínculo' }).getByRole('listitem');
    await expect(anterior).toContainText('retirado por quem propôs');
    await expect(anterior).toContainText('Escolhi o cadastro errado na comparação.');
  });

  test('recusar devolve o caso à fila, com candidatos e decisão de novo', async ({ page }) => {
    await page.unrouteAll({ behavior: 'ignoreErrors' });
    await simularBackend(page, { vinculoPendente: PROPOSTA_DE_OUTRA_PESSOA });
    await page.goto(`/casos/${CASO.coCaso}`);

    const form = page.getByRole('form', { name: 'Segunda conferência' });
    await form.getByRole('radio', { name: /Recusar/ }).check();
    await form.getByLabel('Sua justificativa').fill('A tatuagem do cadastro não aparece no caso.');
    await form.getByRole('button', { name: 'Registrar conferência' }).click();

    await expect(page.getByRole('region', { name: 'Candidatos' })).toBeVisible();
    await expect(page.getByRole('region', { name: 'Decisão' })).toBeVisible();
    await expect(page.locator('.titulo .etiqueta')).toHaveText('Em análise');
  });
});
