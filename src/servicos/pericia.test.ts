import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  abrirLaudo, anexarLaudo, buscarPericia, buscarPericias, esquemaCasoEmPericia, problemaNoArquivo, registrarEnvio, registrarLaudo,
} from './pericia';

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

describe('laudo digitalizado', () => {
  const pdf = (bytes = 10, tipo = 'application/pdf') => new File([new Uint8Array(bytes)], 'l.pdf', { type: tipo });

  it('confere tipo e tamanho antes de enviar', () => {
    expect(problemaNoArquivo(pdf())).toBeNull();
    expect(problemaNoArquivo(pdf(10, 'image/png'))).toBeNull();
    expect(problemaNoArquivo(pdf(10, 'text/html'))).toBe('Use um arquivo PDF, JPG ou PNG.');
    expect(problemaNoArquivo(pdf(0))).toBe('O arquivo está vazio.');
    expect(problemaNoArquivo(pdf(20 * 1024 * 1024 + 1))).toBe('O arquivo passa de 20 MB.');
  });

  it('(!) envia ao Blob privado em laudos/<caso>/<uuid>.pdf pela rota de token, e depois pede o anexo', async () => {
    const enviar = vi.fn().mockResolvedValue({});
    fetchFalso.mockResolvedValueOnce(json({ tipo: 'application/pdf', tamanho: 10, anexadoPor: 'Ana', anexadoEm: 'x' }));
    const r = await anexarLaudo('NN-1', pdf(), enviar);
    const [caminho, , opcoes] = enviar.mock.calls[0] as [string, File, Record<string, unknown>];
    expect(caminho).toMatch(/^laudos\/NN-1\/[0-9a-f-]{36}\.pdf$/);
    expect(opcoes).toMatchObject({ access: 'private', contentType: 'application/pdf', handleUploadUrl: '/api/regulacao/laudos/upload' });
    expect(fetchFalso.mock.calls[0]?.[0]).toBe('/api/regulacao/pericias/NN-1/laudo/arquivo');
    expect(JSON.parse(String((fetchFalso.mock.calls[0]?.[1] as RequestInit).body))).toEqual({ caminho });
    expect(r.anexadoPor).toBe('Ana');
  });

  it('falha no envio ao Blob não pede o anexo', async () => {
    const enviar = vi.fn().mockRejectedValue(new Error('rede'));
    await expect(anexarLaudo('NN-1', pdf(), enviar)).rejects.toThrow('rede');
    expect(fetchFalso).not.toHaveBeenCalled();
  });

  it('abre pela URL assinada', async () => {
    fetchFalso.mockResolvedValueOnce(json({ url: 'https://blob.exemplo/x', validaAte: 'y' }));
    expect((await abrirLaudo('NN-1')).url).toBe('https://blob.exemplo/x');
    expect(fetchFalso.mock.calls[0]?.[0]).toBe('/api/regulacao/pericias/NN-1/laudo/arquivo');
  });
});
