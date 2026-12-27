import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  alterarDesaparecido, buscarCandidatos, buscarDesaparecidos, cadastrarDesaparecido, esquemaCandidatosDoCaso, rotuloDe, SEXOS,
} from './desaparecidos';

const json = (corpo: unknown, status = 200) =>
  new Response(JSON.stringify(corpo), { status, headers: { 'content-type': 'application/json' } });

const CANDIDATOS = {
  coCaso: 'NN-2026-ABCDEFGH', avaliados: 1, comparavel: true,
  candidatos: [{
    codigo: 'DES-2026-ABCDEF', nome: 'Maria', dataDesaparecimento: '2026-09-01', localDesaparecimento: null,
    idadeNaOcorrencia: 30, fonte: 'Ligação', contato: 'Joana', telefone: null, escore: 88,
    itens: [{ coAtributo: 'SEXO_APARENTE', noAtributo: 'Sexo aparente', valorCaso: 'Feminino', coProcedenciaCaso: 'OBSERVADO', valorCandidato: 'Feminino', resultado: 'COMPATIVEL', peso: 3 }],
  }],
};

let fetchFalso: ReturnType<typeof vi.fn>;
beforeEach(() => {
  fetchFalso = vi.fn();
  vi.stubGlobal('fetch', fetchFalso);
});
afterEach(() => vi.unstubAllGlobals());

describe('serviço de desaparecidos', () => {
  it('lista e cadastra em /regulacao/desaparecidos', async () => {
    fetchFalso.mockResolvedValueOnce(json([])).mockResolvedValueOnce(json({ codigo: 'DES-2026-ABCDEF' }, 201));
    await buscarDesaparecidos();
    const r = await cadastrarDesaparecido({
      nome: 'Maria', cpf: null, cns: null, dataNascimento: null, idade: null, sexo: 'F', racaCor: null, estaturaCm: null, tipagem: null,
      marcas: null, vestuario: null, dataDesaparecimento: '2026-09-01', localDesaparecimento: null,
      fonte: 'Ligação', contato: 'Joana', telefone: null,
    });
    expect(fetchFalso.mock.calls[0]?.[0]).toBe('/api/regulacao/desaparecidos');
    expect(fetchFalso.mock.calls[1]?.[1]).toMatchObject({ method: 'POST' });
    expect(r).toEqual({ codigo: 'DES-2026-ABCDEF' });
  });

  it('altera pelo código codificado, com PATCH e 204', async () => {
    fetchFalso.mockResolvedValueOnce(new Response(null, { status: 204 }));
    await alterarDesaparecido('DES 1', { situacao: 'LOCALIZADO' });
    expect(fetchFalso.mock.calls[0]?.[0]).toBe('/api/regulacao/desaparecidos/DES%201');
    expect(fetchFalso.mock.calls[0]?.[1]).toMatchObject({ method: 'PATCH', body: '{"situacao":"LOCALIZADO"}' });
  });

  it('candidatos vêm de /regulacao/casos/:coCaso/candidatos', async () => {
    fetchFalso.mockResolvedValueOnce(json(CANDIDATOS));
    expect(await buscarCandidatos('NN/1')).toEqual(CANDIDATOS);
    expect(fetchFalso.mock.calls[0]?.[0]).toBe('/api/regulacao/casos/NN%2F1/candidatos');
  });

  it('(!) escore fora de 0 a 100 ou resultado desconhecido não passam pelo esquema', () => {
    const fora = { ...CANDIDATOS, candidatos: [{ ...CANDIDATOS.candidatos[0], escore: 130 }] };
    expect(esquemaCandidatosDoCaso.safeParse(fora).success).toBe(false);
    const item = { ...CANDIDATOS.candidatos[0]!.itens[0], resultado: 'PROVAVEL' };
    const estranho = { ...CANDIDATOS, candidatos: [{ ...CANDIDATOS.candidatos[0], itens: [item] }] };
    expect(esquemaCandidatosDoCaso.safeParse(estranho).success).toBe(false);
  });

  it('rótulo do código, com traço quando vazio', () => {
    expect(rotuloDe(SEXOS, 'F')).toBe('Feminino');
    expect(rotuloDe(SEXOS, null)).toBe('—');
  });
});
