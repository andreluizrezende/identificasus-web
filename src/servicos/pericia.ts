import { z } from 'zod';
import { upload } from '@vercel/blob/client';
import { ErroApi, requisitar } from './api';
import { garantirTokenValido, obterSessao } from './sessao';
import { esquemaCaso } from './regulacao';

export { ErroApi } from './api';

/**
 * Envio à perícia e laudo (US-33). A guia de encaminhamento é montada na
 * tela, a partir destes dados; protocolo e laudo são digitados dos documentos
 * (não há integração com o IML).
 */

export const esquemaItemDaPericia = z.object({
  coCaso: z.string(),
  noBase: z.string(),
  dtOcorrencia: z.string(),
  hrOcorrencia: z.string(),
  encaminhadoEm: z.string().nullable(),
  envio: z.object({ unidade: z.string(), protocolo: z.string(), dataEnvio: z.string() }).nullable(),
  /** Os campos da conferência têm padrão: um backend anterior ao db/23 não os manda. */
  aguardandoConferencia: z.boolean().default(false),
});
export type ItemDaPericia = z.infer<typeof esquemaItemDaPericia>;

export const esquemaArquivoDoLaudo = z.object({
  tipo: z.string(), tamanho: z.number(), anexadoPor: z.string(), anexadoEm: z.string(),
});

export const esquemaLaudo = z.object({
  resultado: z.enum(['IDENTIFICADO', 'NAO_IDENTIFICADO']),
  numero: z.string(),
  data: z.string(),
  codigoDesaparecido: z.string().nullable(),
  nomeIdentificado: z.string().nullable(),
  observacao: z.string().nullable(),
  registradoPor: z.string(),
  registradoEm: z.string().default(''),
  /** Quem registrou não confere (RN-10). */
  registradoPorMim: z.boolean().default(false),
  aguardandoConferencia: z.boolean().default(false),
  conferencia: z.object({ por: z.string(), em: z.string(), justificativa: z.string() }).nullable().default(null),
  /** Laudo digitalizado anexado; null enquanto não houver. */
  /** `default(null)`: um backend anterior ao db/19 não manda o campo, e a tela tem de abrir igual. */
  arquivo: esquemaArquivoDoLaudo.nullable().default(null),
});
export type LaudoRegistrado = z.infer<typeof esquemaLaudo>;

export const esquemaLaudoRecusado = z.object({
  numero: z.string(),
  data: z.string(),
  nomeIdentificado: z.string().nullable(),
  registradoPor: z.string(),
  conferidoPor: z.string(),
  conferidoEm: z.string(),
  justificativa: z.string(),
});
export type LaudoRecusado = z.infer<typeof esquemaLaudoRecusado>;

export const esquemaPericia = z.object({
  unidade: z.string(),
  protocolo: z.string(),
  dataEnvio: z.string(),
  enviadoPor: z.string(),
  laudo: esquemaLaudo.nullable(),
  laudosRecusados: z.array(esquemaLaudoRecusado).default([]),
});
export type Pericia = z.infer<typeof esquemaPericia>;

export const esquemaCasoEmPericia = z.object({
  caso: esquemaCaso,
  encaminhamento: z.object({ motivo: z.string().nullable(), por: z.string().nullable(), em: z.string() }).nullable(),
  pericia: esquemaPericia.nullable(),
});
export type CasoEmPericia = z.infer<typeof esquemaCasoEmPericia>;

export function buscarPericias(): Promise<ItemDaPericia[]> {
  return requisitar('/regulacao/pericias', z.array(esquemaItemDaPericia));
}

/** É a leitura que monta a guia: entra na trilha. */
export function buscarPericia(coCaso: string): Promise<CasoEmPericia> {
  return requisitar(`/regulacao/pericias/${encodeURIComponent(coCaso)}`, esquemaCasoEmPericia);
}

export interface DadosDoEnvio { unidade: string; protocolo: string; dataEnvio: string }

export function registrarEnvio(coCaso: string, dados: DadosDoEnvio): Promise<unknown> {
  return requisitar(`/regulacao/pericias/${encodeURIComponent(coCaso)}/envio`, z.unknown(), {
    method: 'POST', body: JSON.stringify(dados),
  });
}

export interface DadosDoLaudo {
  resultado: 'IDENTIFICADO' | 'NAO_IDENTIFICADO';
  numeroLaudo: string;
  dataLaudo: string;
  codigoDesaparecido: string | null;
  nomeIdentificado: string | null;
  observacao: string | null;
}

export function registrarLaudo(coCaso: string, dados: DadosDoLaudo): Promise<{ coCaso: string; stCaso: string }> {
  return requisitar(
    `/regulacao/pericias/${encodeURIComponent(coCaso)}/laudo`,
    z.object({ coCaso: z.string(), stCaso: z.string() }),
    { method: 'POST', body: JSON.stringify(dados) },
  );
}

/** Segunda conferência do laudo que identifica, por outra pessoa (RN-10). */
export function conferirLaudo(
  coCaso: string, dados: { decisao: 'CONFIRMAR' | 'RECUSAR'; justificativa: string; laudoRegistradoEm: string },
): Promise<{ coCaso: string; stCaso: string }> {
  return requisitar(
    `/regulacao/pericias/${encodeURIComponent(coCaso)}/laudo/conferencia`,
    z.object({ coCaso: z.string(), stCaso: z.string() }),
    { method: 'POST', body: JSON.stringify({ ...dados, justificativa: dados.justificativa.trim() }) },
  );
}

const BASE = import.meta.env.VITE_API_URL ?? '/api';

/** Mesmos limites do servidor: o navegador recusa antes de enviar. */
export const TIPOS_DE_LAUDO: Record<string, string> = { 'application/pdf': 'pdf', 'image/jpeg': 'jpg', 'image/png': 'png' };
export const TAMANHO_MAXIMO_DO_LAUDO = 20 * 1024 * 1024;
/** Envio de até 20 MB numa rede lenta; passado isso, aborta e a pessoa tenta de novo. */
export const LIMITE_DO_ENVIO_MS = 5 * 60_000;

export type ArquivoDoLaudo = z.infer<typeof esquemaArquivoDoLaudo>;

/** Recusa local, com o motivo; null se o arquivo serve. */
export function problemaNoArquivo(arquivo: File): string | null {
  if (!TIPOS_DE_LAUDO[arquivo.type]) return 'Use um arquivo PDF, JPG ou PNG.';
  if (arquivo.size === 0) return 'O arquivo está vazio.';
  if (arquivo.size > TAMANHO_MAXIMO_DO_LAUDO) return 'O arquivo passa de 20 MB.';
  return null;
}

/**
 * Anexa o laudo digitalizado em dois passos: envia o arquivo direto ao Blob
 * privado (o servidor só emite o token) e pede o anexo, que o servidor
 * confere no Blob antes de gravar.
 */
export async function anexarLaudo(coCaso: string, arquivo: File, enviar: typeof upload = upload): Promise<ArquivoDoLaudo> {
  const ext = TIPOS_DE_LAUDO[arquivo.type];
  if (!ext) throw new Error('tipo de arquivo não permitido');
  // (!) O SDK do Blob pede o token com fetch próprio e troca qualquer recusa
  //     por um erro genérico: 409, 401 e 403 viravam "confira a conexão".
  //     Relida pela API, a perícia diz o motivo antes (sessão vencida leva à
  //     entrada, finalidade errada traz a mensagem do servidor).
  const atual = await buscarPericia(coCaso);
  if (!atual.pericia?.laudo) throw new ErroApi(409, 'Registre o laudo antes de anexar o arquivo.');
  if (atual.pericia.laudo.arquivo) {
    throw new ErroApi(409, 'O laudo digitalizado deste caso já foi anexado. Recarregue a página para vê-lo.');
  }
  // O SDK não renova o token no meio do envio: renova antes.
  await garantirTokenValido();
  const token = obterSessao()?.token;
  const caminho = `laudos/${coCaso}/${crypto.randomUUID()}.${ext}`;
  await enviar(caminho, arquivo, {
    access: 'private',
    contentType: arquivo.type,
    handleUploadUrl: `${BASE}/regulacao/laudos/upload`,
    headers: token ? { authorization: `Bearer ${token}` } : {},
    abortSignal: AbortSignal.timeout(LIMITE_DO_ENVIO_MS),
  });
  return requisitar(`/regulacao/pericias/${encodeURIComponent(coCaso)}/laudo/arquivo`, esquemaArquivoDoLaudo, {
    method: 'POST', body: JSON.stringify({ caminho }),
  });
}

/** URL assinada de 10 minutos. Abrir o laudo entra na trilha. */
export function abrirLaudo(coCaso: string): Promise<{ url: string; validaAte: string }> {
  return requisitar(
    `/regulacao/pericias/${encodeURIComponent(coCaso)}/laudo/arquivo`,
    z.object({ url: z.string().url(), validaAte: z.string() }),
  );
}
