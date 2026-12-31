import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { definirSenha, pedirCodigo } from './recuperacao';

const json = (corpo: unknown, status = 200) =>
  new Response(JSON.stringify(corpo), { status, headers: { 'content-type': 'application/json' } });
const DO_SERVIDOR = { sucesso: true, mensagem: 'Se o e-mail estiver cadastrado, o código foi enviado.', acao: 'Confira a caixa de entrada.' };

let fetchFalso: ReturnType<typeof vi.fn>;
beforeEach(() => {
  fetchFalso = vi.fn();
  vi.stubGlobal('fetch', fetchFalso);
});
afterEach(() => vi.unstubAllGlobals());

describe('serviço de primeiro acesso e senha esquecida', () => {
  it('pede o código pelo e-mail, sem cabeçalho de autorização', async () => {
    fetchFalso.mockResolvedValueOnce(json(DO_SERVIDOR));
    expect(await pedirCodigo('ana@exemplo.org')).toEqual({ ...DO_SERVIDOR, ok: true });
    const [caminho, init] = fetchFalso.mock.calls[0] as [string, RequestInit];
    expect(caminho).toBe('/api/sessao/recuperacao');
    expect(JSON.parse(String(init.body))).toEqual({ ds_email: 'ana@exemplo.org' });
    expect(new Headers(init.headers).has('authorization')).toBe(false);
  });

  it('define a senha com e-mail, código e senha nova', async () => {
    fetchFalso.mockResolvedValueOnce(json({ sucesso: true, mensagem: 'Senha redefinida', acao: 'Entre com ela' }));
    expect((await definirSenha({ dsEmail: 'ana@exemplo.org', coCodigo: '123456', novaSenha: 'frase longa 2026' })).ok).toBe(true);
    const [caminho, init] = fetchFalso.mock.calls[0] as [string, RequestInit];
    expect(caminho).toBe('/api/sessao/recuperacao/confirmacao');
    expect(JSON.parse(String(init.body))).toEqual({
      ds_email: 'ana@exemplo.org', co_codigo: '123456', nova_senha: 'frase longa 2026',
    });
  });

  it('recusa do servidor: ok falso, com o motivo dele', async () => {
    fetchFalso.mockResolvedValueOnce(json({ sucesso: false, mensagem: 'Código inválido', acao: 'Peça outro' }, 401));
    expect(await definirSenha({ dsEmail: 'a@b.c', coCodigo: '000000', novaSenha: 'x' }))
      .toEqual({ ok: false, sucesso: false, mensagem: 'Código inválido', acao: 'Peça outro' });
  });

  it('400 da validação, sem `acao`, vira orientação', async () => {
    fetchFalso.mockResolvedValueOnce(json({ mensagem: 'Requisicao invalida.' }, 400));
    const r = await pedirCodigo('a@b.c');
    expect(r).toMatchObject({ ok: false, mensagem: 'O servidor recusou os dados' });
    expect(r.acao).toContain('pelo menos 10 caracteres');
  });

  it('resposta que não é JSON não passa por sucesso', async () => {
    fetchFalso.mockResolvedValueOnce(new Response('<html>erro</html>', { status: 200 }));
    expect(await pedirCodigo('a@b.c')).toMatchObject({ ok: false, mensagem: 'Resposta inesperada do servidor' });
  });

  it('sem rede: diz que não falou com o servidor, sem estourar', async () => {
    fetchFalso.mockRejectedValueOnce(new TypeError('Failed to fetch'));
    expect(await pedirCodigo('a@b.c')).toMatchObject({ ok: false, mensagem: 'Não consegui falar com o servidor' });
  });
});
