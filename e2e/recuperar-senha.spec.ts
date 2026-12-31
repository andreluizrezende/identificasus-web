import { expect, test } from '@playwright/test';

test.describe('primeiro acesso ou senha esquecida', () => {
  test('(!) pede o código, erra, define a senha e volta para entrar', async ({ page }) => {
    const corpos: unknown[] = [];
    await page.route('**/api/sessao/recuperacao', (r) => {
      corpos.push(r.request().postDataJSON());
      return r.fulfill({ json: { sucesso: true, mensagem: 'Se o e-mail estiver cadastrado, o código foi enviado.', acao: 'Confira a caixa de entrada.' } });
    });
    await page.route('**/api/sessao/recuperacao/confirmacao', (r) => {
      const corpo = r.request().postDataJSON() as { co_codigo: string };
      corpos.push(corpo);
      return corpo.co_codigo === '123456'
        ? r.fulfill({ json: { sucesso: true, mensagem: 'Senha redefinida', acao: 'Entre com ela' } })
        : r.fulfill({ status: 401, json: { sucesso: false, mensagem: 'Código inválido ou vencido', acao: 'Confira o e-mail' } });
    });

    await page.goto('/entrar');
    await page.getByRole('link', { name: /[Pp]rimeiro acesso/ }).click();
    await expect(page.getByRole('heading', { name: 'Primeiro acesso ou senha esquecida' })).toBeVisible();
    await page.getByLabel('E-mail').fill('ana@example.org');
    await page.getByRole('button', { name: 'Enviar código' }).click();
    await expect(page.getByText('Se o e-mail estiver cadastrado, o código foi enviado.')).toBeVisible();

    const definir = page.getByRole('button', { name: 'Definir senha' });
    await page.getByLabel('Código recebido').fill('000000');
    await page.getByLabel('Senha nova').fill('curta');
    await definir.click();
    await expect(page.getByRole('alert')).toContainText('pelo menos 10 caracteres');
    // Barrada na tela: só o pedido do código foi ao servidor.
    expect(corpos).toHaveLength(1);

    await page.getByLabel('Senha nova').fill('uma frase longa 2026');
    await definir.click();
    await expect(page.getByRole('alert')).toContainText('Código inválido ou vencido');
    // A senha digitada não fica no campo depois do envio.
    await expect(page.getByLabel('Senha nova')).toHaveValue('');

    await page.getByLabel('Código recebido').fill('123456');
    await page.getByLabel('Senha nova').fill('uma frase longa 2026');
    await definir.click();
    await expect(page).toHaveURL(/\/entrar$/);
    await expect(page.getByText('Senha definida. Entre com ela.')).toBeVisible();
    expect(corpos.at(-1)).toEqual({ ds_email: 'ana@example.org', co_codigo: '123456', nova_senha: 'uma frase longa 2026' });
  });
});

test('a política de privacidade do app abre sem sessão', async ({ page }) => {
  const resposta = await page.goto('/privacidade.html');
  expect(resposta?.status()).toBe(200);
  await expect(page.getByRole('heading', { level: 1 })).toContainText(/privacidade/i);
});
