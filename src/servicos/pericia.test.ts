import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { buscarPericia, buscarPericias, esquemaCasoEmPericia, registrarEnvio, registrarLaudo } from './pericia';

const json = (corpo: unknown, status = 200) =>
  new Response(JSON.stringify(corpo), { status, headers: { 'content-type': 'application/json' } });

let fetchFalso: ReturnType<typeof vi.fn>;
beforeEach(() => {
  fetchFalso = vi.fn();
  vi.stubGlobal('fetch', fetchFalso);
});
afterEach(() => vi.unstubAllGlobals());

const CASO = {
  coCaso: 'NN-1', stCaso: 'PERICIA', noBase: 'Base', dtOcorrencia: '2026-09-30', hrOcorrencia: '22:15:00',
  qtCompletude: 64, dtPrazo: null, diasParaPrazo: null, coOcorrenciaSamu: null, dsLocal: null, dsDestino: null,
  atributos: [], historico: [],
};

describe('serviço da perícia', () => {
  it('lista em /regulacao/pericias', async () => {
    fetchFalso.mockResolvedValueOnce(json([]));
    expect(await buscarPericias()).toEqual([]);
    expect(fetchFalso.mock.calls[0]?.[0]).toBe('/api/regulacao/pericias');
  });

  it('abre o caso com o código codificado', async () => {
    fetchFalso.mockResolvedValueOnce(json({ caso: CASO, encaminhamento: null, pericia: null }));
    expect((await buscarPericia('NN/1')).caso.coCaso).toBe('NN-1');
    expect(fetchFalso.mock.calls[0]?.[0]).toBe('/api/regulacao/pericias/NN%2F1');
  });

  it('envio e laudo com POST; o 204 do envio não quebra', async () => {
    fetchFalso.mockResolvedValueOnce(new Response(null, { status: 204 }));
    await registrarEnvio('NN-1', { unidade: 'IML', protocolo: 'P-1', dataEnvio: '2026-10-02' });
    expect(fetchFalso.mock.calls[0]?.[0]).toBe('/api/regulacao/pericias/NN-1/envio');
    expect(fetchFalso.mock.calls[0]?.[1]).toMatchObject({ method: 'POST', body: '{"unidade":"IML","protocolo":"P-1","dataEnvio":"2026-10-02"}' });

    fetchFalso.mockResolvedValueOnce(json({ coCaso: 'NN-1', stCaso: 'NAO_RESOLVIDO' }));
    const r = await registrarLaudo('NN-1', {
      resultado: 'NAO_IDENTIFICADO', numeroLaudo: 'L-1', dataLaudo: '2026-10-10', codigoDesaparecido: null, nomeIdentificado: null, observacao: null,
    });
    expect(r.stCaso).toBe('NAO_RESOLVIDO');
    expect(fetchFalso.mock.calls[1]?.[0]).toBe('/api/regulacao/pericias/NN-1/laudo');
  });

  it('resultado de laudo desconhecido não passa pelo esquema', () => {
    const pericia = {
      unidade: 'IML', protocolo: 'P', dataEnvio: '2026-10-02', enviadoPor: 'Ana',
      laudo: { resultado: 'TALVEZ', numero: 'L', data: '2026-10-10', codigoDesaparecido: null, nomeIdentificado: null, observacao: null, registradoPor: 'B' },
    };
    expect(esquemaCasoEmPericia.safeParse({ caso: CASO, encaminhamento: null, pericia }).success).toBe(false);
  });
});
