import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { buscarPainelRnds, enviarAgora, esquemaPainelRnds, pedirReenvio } from './rnds';

const json = (corpo: unknown, status = 200) =>
  new Response(JSON.stringify(corpo), { status, headers: { 'content-type': 'application/json' } });

let fetchFalso: ReturnType<typeof vi.fn>;
beforeEach(() => {
  fetchFalso = vi.fn();
  vi.stubGlobal('fetch', fetchFalso);
});
afterEach(() => vi.unstubAllGlobals());

const PAINEL = {
  habilitada: false, ambiente: 'homologacao', erroDeConfiguracao: null,
  resumo: { PENDENTE: 1, ENVIADO: 0, SEM_IDENTIFICADOR: 0, ERRO: 0 }, eventos: [],
};

describe('serviço da RNDS', () => {
  it('painel em /regulacao/rnds; envio e reenvio com POST', async () => {
    fetchFalso.mockResolvedValueOnce(json(PAINEL));
    expect((await buscarPainelRnds()).resumo.PENDENTE).toBe(1);
    expect(fetchFalso.mock.calls[0]?.[0]).toBe('/api/regulacao/rnds');

    fetchFalso.mockResolvedValueOnce(json({ habilitada: true, erroDeConfiguracao: null, tentados: 1, enviados: 1, semIdentificador: 0, falhas: 0 }));
    expect((await enviarAgora()).enviados).toBe(1);
    expect(fetchFalso.mock.calls[1]?.[0]).toBe('/api/regulacao/rnds/envio');

    fetchFalso.mockResolvedValueOnce(new Response(null, { status: 204 }));
    await pedirReenvio('NN/1');
    expect(fetchFalso.mock.calls[2]?.[0]).toBe('/api/regulacao/rnds/NN%2F1/reenvio');
    expect(fetchFalso.mock.calls[2]?.[1]).toMatchObject({ method: 'POST' });
  });

  it('situação desconhecida não passa pelo esquema', () => {
    const evento = { coCaso: 'N', situacao: 'TALVEZ', tentativas: 0, proximaTentativa: null, ultimoErro: null, codigoRnds: null, criadoEm: 'x', enviadoEm: null };
    expect(esquemaPainelRnds.safeParse({ ...PAINEL, eventos: [evento] }).success).toBe(false);
  });
});
