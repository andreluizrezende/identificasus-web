import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import { conferirAcessibilidade } from './acessivel';
import { SESSAO } from './apoio';

/**
 * Área de administração (US-34) no navegador, com o servidor simulado. O
 * cadastro guarda o que a tela manda, para a lista seguinte mostrar.
 */
const ADMINISTRADORA = {
  ...SESSAO, finalidade: 'ADMINISTRACAO',
  usuario: { id: 9, no_usuario: 'Administração de teste', ds_email: 'adm@example.org', perfis: [] },
};

async function entrarNaAdministracao(page: Page): Promise<{ corpos: Array<Record<string, unknown>> }> {
  const corpos: Array<Record<string, unknown>> = [];
  const profissionais: Array<Record<string, unknown>> = [{
    id: 5, nome: 'Ana Teste', email: 'ana@example.org', cpf: '***.982.247-**', cargo: 'Enfermeira', conselho: null,
    finalidade: 'ASSISTENCIAL', perfis: ['CAMPO'], ativo: true, temSenha: false,
  }];
  const aparelhos: Array<Record<string, unknown>> = [{
    codigo: 'TAB-0001', base: 'SAMU-01', nomeBase: 'Base Centro', modelo: 'Tablet', ativo: true,
    autorizadoEm: '2026-10-02 12:00:00.000000', revogadoEm: null,
  }];
  await page.route('**/api/sessao', (r) => (r.request().method() === 'DELETE'
    ? r.fulfill({ status: 204 }) : r.fulfill({ json: ADMINISTRADORA })));
  await page.route('**/api/admin/referencias', (r) => r.fulfill({ json: {
    bases: [{ codigo: 'SAMU-01', nome: 'Base Centro', ativa: true }],
    perfis: [{ codigo: 'CAMPO', nome: 'Profissional de campo' }, { codigo: 'REGULACAO', nome: 'Regulação' }],
  } }));
  await page.route('**/api/admin/profissionais', (r) => {
    if (r.request().method() !== 'POST') return r.fulfill({ json: profissionais });
    const corpo = r.request().postDataJSON() as Record<string, unknown>;
    corpos.push(corpo);
    if (profissionais.some((p) => p.email === corpo.email)) {
      return r.fulfill({ status: 409, json: { mensagem: 'Já existe uma conta com este e-mail.', campo: 'email' } });
    }
    profissionais.push({ ...corpo, id: 77, cpf: '***.111.222-**', ativo: true, temSenha: false });
    return r.fulfill({ status: 201, json: { id: 77 } });
  });
  await page.route('**/api/admin/profissionais/*', (r) => {
    const id = Number(new URL(r.request().url()).pathname.split('/').pop());
    Object.assign(profissionais.find((p) => p.id === id) ?? {}, r.request().postDataJSON());
    return r.fulfill({ status: 204 });
  });
  await page.route('**/api/admin/aparelhos', (r) => {
    if (r.request().method() !== 'POST') return r.fulfill({ json: aparelhos });
    const c = r.request().postDataJSON() as { codigo: string; base: string; modelo: string };
    aparelhos.push({
      ...c, nomeBase: 'Base Centro', ativo: true, autorizadoEm: '2026-10-03 12:00:00.000000', revogadoEm: null,
    });
    return r.fulfill({ status: 204 });
  });
  await page.route('**/api/admin/aparelhos/*/revogar', (r) => {
    corpos.push(r.request().postDataJSON() as Record<string, unknown>);
    const codigo = decodeURIComponent(new URL(r.request().url()).pathname.split('/').at(-2) ?? '');
    Object.assign(aparelhos.find((a) => a.codigo === codigo) ?? {}, { ativo: false, revogadoEm: '2026-10-04 12:00:00.000000' });
    return r.fulfill({ status: 204 });
  });

  await page.goto('/entrar');
  await page.getByLabel('E-mail').fill('adm@example.org');
  await page.getByLabel('Senha').fill('senha-e2e');
  await page.getByLabel(/[Cc]ódigo da estação/).fill('APAR-HOM-0002');
  await page.getByRole('button', { name: 'Entrar' }).click();
  await expect(page.getByRole('heading', { name: 'Profissionais' })).toBeVisible();
  return { corpos };
}

test('(!) a administração entra na área dela, sem as abas nem as telas da regulação', async ({ page }) => {
  await entrarNaAdministracao(page);
  await expect(page.getByRole('navigation', { name: 'Cadastro' })).toBeVisible();
  await expect(page.getByRole('navigation', { name: 'Regulação' })).toHaveCount(0);
  await page.goto('/fila');
  await expect(page).toHaveURL(/\/admin\/profissionais$/);
});

test('(!) cadastra profissional sem senha, desativa e reativa', async ({ page }) => {
  const { corpos } = await entrarNaAdministracao(page);
  await page.getByRole('button', { name: 'Cadastrar profissional' }).click();
  const form = page.getByRole('form', { name: 'Cadastrar profissional' });
  await form.getByLabel('Nome completo').fill('Bruno Teste');
  await form.getByLabel('CPF').fill('529.982.247-25');
  await form.getByLabel('E-mail').fill('ana@example.org');
  await form.getByLabel('Finalidade').selectOption('ADJUDICACAO');
  await form.getByRole('checkbox', { name: 'Regulação' }).check();
  await form.getByRole('button', { name: 'Cadastrar' }).click();
  // Conflito: o motivo do servidor, e o que foi digitado continua.
  await expect(form.getByRole('alert')).toHaveText('Já existe uma conta com este e-mail.');
  await form.getByLabel('E-mail').fill('bruno@example.org');
  await form.getByRole('button', { name: 'Cadastrar' }).click();

  await expect(page.getByText(/Conta de Bruno Teste criada, sem senha/)).toBeVisible();
  expect(Object.keys(corpos.at(-1) ?? {}).join(' ')).not.toMatch(/senha/i);
  const linha = page.getByRole('row', { name: /Bruno Teste/ });
  await expect(linha).toContainText('aguardando primeiro acesso');

  await linha.getByRole('button', { name: 'Desativar' }).click();
  await expect(page.getByText('Bruno Teste foi desativado(a) e perdeu o acesso.')).toBeVisible();
  await expect(linha).toContainText('Inativo');
  await linha.getByRole('button', { name: 'Reativar' }).click();
  await expect(linha).toContainText('Ativo');
});

test('altera a finalidade de uma conta', async ({ page }) => {
  await entrarNaAdministracao(page);
  const linha = page.getByRole('row', { name: /Ana Teste/ });
  await expect(linha).toContainText('Campo (aplicativo do tablet)');
  await linha.getByRole('button', { name: 'Alterar acesso' }).click();
  await linha.getByLabel('Finalidade').selectOption('ADJUDICACAO');
  await linha.getByRole('button', { name: 'Salvar' }).click();
  await expect(page.getByText('Acesso de Ana Teste alterado.')).toBeVisible();
  await expect(linha).toContainText('Central de Regulação (console)');
});

test('(!) autoriza um aparelho e revoga outro, com motivo obrigatório', async ({ page }) => {
  const { corpos } = await entrarNaAdministracao(page);
  await page.getByRole('link', { name: 'Aparelhos e estações' }).click();
  const form = page.getByRole('form', { name: 'Autorizar aparelho' });
  await form.getByLabel('Código da etiqueta').fill('tab-0002');
  await form.getByRole('button', { name: 'Autorizar' }).click();
  await expect(page.getByText('Aparelho TAB-0002 autorizado.')).toBeVisible();

  const linha = page.getByRole('row', { name: /TAB-0001/ });
  await linha.getByRole('button', { name: 'Revogar' }).click();
  const grupo = linha.getByRole('group', { name: 'Revogar TAB-0001' });
  await expect(grupo.getByRole('button', { name: 'Revogar' })).toBeDisabled();
  await grupo.getByLabel('Motivo').fill('Tablet roubado na base.');
  await grupo.getByRole('button', { name: 'Revogar' }).click();
  await expect(page.getByText('Aparelho TAB-0001 revogado. Ele não entra mais no sistema.')).toBeVisible();
  await expect(linha).toContainText('Revogado em');
  await expect(linha.getByRole('button', { name: 'Revogar' })).toHaveCount(0);
  expect(corpos.at(-1)).toEqual({ motivo: 'Tablet roubado na base.' });
});

test('as duas telas passam na conferência de acessibilidade', async ({ page }) => {
  await entrarNaAdministracao(page);
  for (const [caminho, titulo] of [['/admin/profissionais', 'Profissionais'], ['/admin/aparelhos', 'Aparelhos e estações']] as const) {
    await page.goto(caminho);
    await expect(page.getByRole('heading', { level: 1, name: titulo })).toBeVisible();
    await page.waitForLoadState('networkidle');
    await conferirAcessibilidade(page, caminho);
  }
});
