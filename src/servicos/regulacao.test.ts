import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { buscarCaso, buscarFila, buscarFotos, decidirCaso, esquemaCaso } from './regulacao';

const ITEM = {
  coCaso: 'NN-2026-ABCDEFGH', stCaso: 'ANALISE', noBase: 'Base Centro',
  dtOcorrencia: '2026-09-30', hrOcorrencia: '22:15:00', qtCompletude: 64,
  dtPrazo: '2026-10-03', diasParaPrazo: 2,
};
const CASO = {
  ...ITEM, coOcorrenciaSamu: null, dsLocal: null, dsDestino: null, atributos: [], historico: [],
};

const json = (corpo: unknown) =>
  new Response(JSON.stringify(corpo), { status: 200, headers: { 'content-type': 'application/json' } });

let fetchFalso: ReturnType<typeof vi.fn>;
beforeEach(() => {
  fetchFalso = vi.fn();
  vi.stubGlobal('fetch', fetchFalso);
});
afterEach(() => vi.unstubAllGlobals());

describe('serviço da regulação', () => {
  it('fila vem de /regulacao/fila', async () => {
    fetchFalso.mockResolvedValueOnce(json([ITEM]));
    expect(await buscarFila()).toEqual([ITEM]);
    expect(fetchFalso.mock.calls[0]?.[0]).toBe('/api/regulacao/fila');
  });

  it('o código do caso vai codificado na URL', async () => {
    fetchFalso.mockResolvedValueOnce(json(CASO));
    await buscarCaso('NN/2026 ?x');
    expect(fetchFalso.mock.calls[0]?.[0]).toBe('/api/regulacao/casos/NN%2F2026%20%3Fx');
  });

  it('(!) escore ou candidatos que aparecerem na resposta são descartados', () => {
    // O esquema é a lista do que a tela pode receber. Um campo novo no backend
    // não chega à tela sem alguém mudar este contrato de propósito.
    const lido = esquemaCaso.parse({ ...CASO, escore: 0.93, candidatos: [{ nome: 'X' }] });
    expect(lido).not.toHaveProperty('escore');
    expect(lido).not.toHaveProperty('candidatos');
  });

  it('caso sem campo obrigatório é recusado', () => {
    expect(esquemaCaso.safeParse({ ...CASO, noBase: undefined }).success).toBe(false);
  });

  const FOTO = {
    idMidia: 3, dsLegenda: null, nuTamanho: 2048, capturadaEm: '2026-10-01 01:20:00.000000', noAutor: 'Equipe',
    url: 'https://store.private.blob.vercel-storage.com/casos/a.jpg?assinada', validaAte: '2026-10-01T02:00:00Z',
  };

  it('fotos vêm da rota própria do caso', async () => {
    fetchFalso.mockResolvedValueOnce(json([FOTO]));
    expect(await buscarFotos('NN-2026-ABCDEFGH')).toEqual([FOTO]);
    expect(fetchFalso.mock.calls[0]?.[0]).toBe('/api/regulacao/casos/NN-2026-ABCDEFGH/fotos');
  });

  it.each(['http://store.exemplo/a.jpg', 'javascript:alert(1)', 'data:image/png;base64,AA=='])(
    '(!) foto com URL que não é https é recusada: %s', async (url) => {
      fetchFalso.mockResolvedValueOnce(json([{ ...FOTO, url }]));
      await expect(buscarFotos('NN-1')).rejects.toThrow();
    });

  it('decisão vai com o motivo aparado, e sem o autor (o servidor tira do token)', async () => {
    fetchFalso.mockResolvedValueOnce(json({ coCaso: 'NN-1', stCaso: 'PERICIA' }));
    expect(await decidirCaso('NN-1', 'PERICIA', '  Tatuagem rara, sem candidato.  ')).toEqual({ coCaso: 'NN-1', stCaso: 'PERICIA' });
    const [caminho, init] = fetchFalso.mock.calls[0] as [string, RequestInit];
    expect(caminho).toBe('/api/regulacao/casos/NN-1/decisao');
    expect(init.method).toBe('POST');
    expect(JSON.parse(String(init.body))).toEqual({ decisao: 'PERICIA', motivo: 'Tatuagem rara, sem candidato.' });
  });
});
