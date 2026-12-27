import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { buscarVinculos, conferirVinculo, esquemaVinculosDoCaso, proporVinculo, retirarVinculo } from './vinculo';

const json = (corpo: unknown, status = 200) =>
  new Response(JSON.stringify(corpo), { status, headers: { 'content-type': 'application/json' } });

let fetchFalso: ReturnType<typeof vi.fn>;
beforeEach(() => {
  fetchFalso = vi.fn();
  vi.stubGlobal('fetch', fetchFalso);
});
afterEach(() => vi.unstubAllGlobals());

describe('serviço do vínculo', () => {
  it('consulta em /regulacao/casos/:coCaso/vinculo, com o código codificado', async () => {
    fetchFalso.mockResolvedValueOnce(json({ pendente: null, anteriores: [] }));
    expect(await buscarVinculos('NN/1')).toEqual({ pendente: null, anteriores: [] });
    expect(fetchFalso.mock.calls[0]?.[0]).toBe('/api/regulacao/casos/NN%2F1/vinculo');
  });

  it('propõe com POST e justificativa aparada; o autor não vai no corpo', async () => {
    fetchFalso.mockResolvedValueOnce(json({ coCaso: 'NN-1', stCaso: 'ADJUDICACAO' }, 201));
    await proporVinculo('NN-1', 'DES-2026-MARIA1', '  Tatuagem bate.  ');
    expect(fetchFalso.mock.calls[0]?.[1]).toMatchObject({
      method: 'POST', body: '{"codigoDesaparecido":"DES-2026-MARIA1","justificativa":"Tatuagem bate."}',
    });
  });

  it('confere em .../vinculo/conferencia', async () => {
    fetchFalso.mockResolvedValueOnce(json({ coCaso: 'NN-1', stCaso: 'RESOLVIDO' }));
    expect(await conferirVinculo('NN-1', 'CONFIRMAR', 'Fotos conferem.')).toEqual({ coCaso: 'NN-1', stCaso: 'RESOLVIDO' });
    expect(fetchFalso.mock.calls[0]?.[0]).toBe('/api/regulacao/casos/NN-1/vinculo/conferencia');
  });

  it('retira em .../vinculo/retirada, com a justificativa aparada', async () => {
    fetchFalso.mockResolvedValueOnce(json({ coCaso: 'NN-1', stCaso: 'ANALISE' }));
    expect(await retirarVinculo('NN-1', '  Escolhi o cadastro errado.  ')).toEqual({ coCaso: 'NN-1', stCaso: 'ANALISE' });
    expect(fetchFalso.mock.calls[0]?.[0]).toBe('/api/regulacao/casos/NN-1/vinculo/retirada');
    expect(fetchFalso.mock.calls[0]?.[1]).toMatchObject({ method: 'POST', body: '{"justificativa":"Escolhi o cadastro errado."}' });
  });

  it('situação desconhecida numa proposta conferida não passa pelo esquema', () => {
    const anterior = {
      codigoDesaparecido: 'D', nomeDesaparecido: 'N', situacao: 'TALVEZ', propostoPor: 'A', propostoEm: 'x',
      justificativaProposta: 'j', conferidoPor: 'B', conferidoEm: 'y', justificativaConferencia: 'k',
    };
    expect(esquemaVinculosDoCaso.safeParse({ pendente: null, anteriores: [anterior] }).success).toBe(false);
  });
});
