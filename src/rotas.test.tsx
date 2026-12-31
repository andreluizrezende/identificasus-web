import { cleanup, render, screen } from '@testing-library/react';
import { createMemoryRouter, RouterProvider } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type * as Sessao from '@/servicos/sessao';

let finalidade: 'ADJUDICACAO' | 'ADMINISTRACAO' | null = null;
vi.mock('@/servicos/sessao', async (original) => ({
  ...(await original<typeof Sessao>()),
  temSessaoValida: () => finalidade !== null,
  garantirTokenValido: async () => undefined,
  obterSessao: () => (finalidade === null ? null : {
    token: 't', finalidade, noUsuario: 'Pessoa', noBase: 'Base', coDispositivo: 'EST-1',
  }),
}));

const { rotas } = await import('./rotas');

/** Abre um endereço de verdade na tabela de rotas e devolve onde parou. */
async function abrir(caminho: string): Promise<string> {
  const roteador = createMemoryRouter(rotas, { initialEntries: [caminho] });
  render(<RouterProvider router={roteador} />);
  await screen.findAllByAltText('SAMU 192');
  const parou = roteador.state.location.pathname;
  cleanup();
  return parou;
}

const DA_REGULACAO = ['/fila', '/casos/NN-1', '/desaparecidos', '/pericias', '/pericias/NN-1', '/rnds'];
const DA_ADMINISTRACAO = ['/admin/profissionais', '/admin/aparelhos'];

// (!) A TABELA DE ROTAS É O ALVO: uma tela nova esquecida fora de `Protegida`,
//     ou com a finalidade errada, falha aqui. Toda rota precisa estar numa das
//     listas acima ou entre as públicas.
describe('rotas do console', () => {
  beforeEach(() => {
    // As telas consultam a API ao abrir; aqui importa só onde a navegação para.
    vi.stubGlobal('fetch', vi.fn(async () => new Response('{}', { status: 500 })));
  });
  afterEach(() => vi.unstubAllGlobals());

  it('(!) toda rota está classificada: pública, da regulação ou da administração', () => {
    const publicas = ['/entrar', '/recuperar-senha', '/admin', '*'];
    const modelo = (c: string) => c.replace('NN-1', ':coCaso');
    expect(rotas.map((r) => r.path).sort()).toEqual(
      [...publicas, ...DA_REGULACAO.map(modelo), ...DA_ADMINISTRACAO].sort(),
    );
  });

  it.each([...DA_REGULACAO, ...DA_ADMINISTRACAO])('(!) sem sessão, %s manda entrar', async (caminho) => {
    finalidade = null;
    expect(await abrir(caminho)).toBe('/entrar');
  });

  it.each(DA_REGULACAO)('regulação abre %s; administração vai para o início dela', async (caminho) => {
    finalidade = 'ADJUDICACAO';
    expect(await abrir(caminho)).toBe(caminho);
    finalidade = 'ADMINISTRACAO';
    expect(await abrir(caminho)).toBe('/admin/profissionais');
  });

  it.each(DA_ADMINISTRACAO)('administração abre %s; regulação vai para a fila', async (caminho) => {
    finalidade = 'ADMINISTRACAO';
    expect(await abrir(caminho)).toBe(caminho);
    finalidade = 'ADJUDICACAO';
    expect(await abrir(caminho)).toBe('/fila');
  });

  it('senha esquecida abre sem sessão', async () => {
    finalidade = null;
    expect(await abrir('/recuperar-senha')).toBe('/recuperar-senha');
  });
});
