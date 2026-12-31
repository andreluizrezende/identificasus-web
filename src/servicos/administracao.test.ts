import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  ErroApi, alterarProfissional, buscarAparelhos, buscarProfissionais, buscarReferencias, cadastrarAparelho,
  criarProfissional, nomeDaFinalidade, revogarAparelho,
} from './administracao';

const json = (corpo: unknown, status = 200) =>
  new Response(JSON.stringify(corpo), { status, headers: { 'content-type': 'application/json' } });

const PROFISSIONAL = {
  id: 5, nome: 'Ana Teste', email: 'ana@exemplo.org', cpf: '***.982.247-**', cargo: null, conselho: null,
  finalidade: 'ASSISTENCIAL', perfis: ['CAMPO'], ativo: true, temSenha: false,
};

let fetchFalso: ReturnType<typeof vi.fn>;
beforeEach(() => {
  fetchFalso = vi.fn();
  vi.stubGlobal('fetch', fetchFalso);
});
afterEach(() => vi.unstubAllGlobals());

/** Método, caminho e corpo da última chamada, como o servidor os recebe. */
function enviado(): { caminho: unknown; metodo: unknown; corpo: unknown } {
  const [caminho, init] = fetchFalso.mock.calls.at(-1) as [string, RequestInit | undefined];
  return { caminho, metodo: init?.method, corpo: typeof init?.body === 'string' ? JSON.parse(init.body) : undefined };
}

describe('serviço da administração (US-34)', () => {
  it('lê profissionais, aparelhos e referências nas rotas de /admin', async () => {
    fetchFalso.mockResolvedValueOnce(json([PROFISSIONAL]));
    expect(await buscarProfissionais()).toEqual([PROFISSIONAL]);
    expect(enviado().caminho).toBe('/api/admin/profissionais');

    const aparelho = {
      codigo: 'TAB-0001', base: 'SAMU-01', nomeBase: 'Norte', modelo: null, ativo: true,
      autorizadoEm: '2026-10-02 12:00:00.000000', revogadoEm: null,
    };
    fetchFalso.mockResolvedValueOnce(json([aparelho]));
    expect(await buscarAparelhos()).toEqual([aparelho]);
    expect(enviado().caminho).toBe('/api/admin/aparelhos');

    const referencias = { bases: [{ codigo: 'SAMU-01', nome: 'Norte', ativa: true }], perfis: [] };
    fetchFalso.mockResolvedValueOnce(json(referencias));
    expect(await buscarReferencias()).toEqual(referencias);
    expect(enviado().caminho).toBe('/api/admin/referencias');
  });

  it('(!) senha ou hash que aparecerem na resposta são descartados', async () => {
    fetchFalso.mockResolvedValueOnce(json([{ ...PROFISSIONAL, ds_senha_hash: 'scrypt$x' }]));
    const [lido] = await buscarProfissionais();
    expect(lido).not.toHaveProperty('ds_senha_hash');
  });

  it('cria profissional com POST e devolve o id', async () => {
    const novo = {
      nome: 'Bruno Teste', cpf: '529.982.247-25', email: 'bruno@exemplo.org', cargo: '', conselho: '',
      finalidade: 'ADJUDICACAO' as const, perfis: ['REGULACAO'],
    };
    fetchFalso.mockResolvedValueOnce(json({ id: 77 }, 201));
    expect(await criarProfissional(novo)).toEqual({ id: 77 });
    expect(enviado()).toEqual({ caminho: '/api/admin/profissionais', metodo: 'POST', corpo: novo });
  });

  it('altera com PATCH só o que mudou, e o 204 sem corpo não quebra', async () => {
    fetchFalso.mockResolvedValueOnce(new Response(null, { status: 204 }));
    await alterarProfissional(5, { ativo: false });
    expect(enviado()).toEqual({ caminho: '/api/admin/profissionais/5', metodo: 'PATCH', corpo: { ativo: false } });
  });

  it('autoriza aparelho e revoga com motivo, com o código codificado na URL', async () => {
    fetchFalso.mockResolvedValueOnce(new Response(null, { status: 204 }));
    await cadastrarAparelho({ codigo: 'TAB-0002', base: 'SAMU-01', modelo: '' });
    expect(enviado()).toEqual({
      caminho: '/api/admin/aparelhos', metodo: 'POST', corpo: { codigo: 'TAB-0002', base: 'SAMU-01', modelo: '' },
    });

    fetchFalso.mockResolvedValueOnce(new Response(null, { status: 204 }));
    await revogarAparelho('TAB/1 ?x', 'Tablet roubado na base.');
    expect(enviado()).toEqual({
      caminho: '/api/admin/aparelhos/TAB%2F1%20%3Fx/revogar', metodo: 'POST', corpo: { motivo: 'Tablet roubado na base.' },
    });
  });

  it('conflito chega com a mensagem e o campo que o servidor apontou', async () => {
    fetchFalso.mockResolvedValueOnce(json({ mensagem: 'Já existe uma conta com este CPF.', campo: 'cpf' }, 409));
    const erro = await criarProfissional({
      nome: 'Ana', cpf: '1', email: 'a@b.c', cargo: '', conselho: '', finalidade: 'PESQUISA', perfis: [],
    }).catch((e: unknown) => e);
    expect(erro).toBeInstanceOf(ErroApi);
    expect(erro).toMatchObject({ status: 409, campo: 'cpf', message: 'Já existe uma conta com este CPF.' });
  });

  it('nome da finalidade: conhecida, desconhecida e ausente', () => {
    expect(nomeDaFinalidade('ADJUDICACAO')).toBe('Central de Regulação (console)');
    expect(nomeDaFinalidade('NOVA')).toBe('NOVA');
    expect(nomeDaFinalidade(null)).toBe('Sem finalidade');
  });
});
