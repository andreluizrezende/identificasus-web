import { z } from 'zod';
import { requisitar } from './api';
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
});
export type ItemDaPericia = z.infer<typeof esquemaItemDaPericia>;

export const esquemaLaudo = z.object({
  resultado: z.enum(['IDENTIFICADO', 'NAO_IDENTIFICADO']),
  numero: z.string(),
  data: z.string(),
  codigoDesaparecido: z.string().nullable(),
  nomeIdentificado: z.string().nullable(),
  observacao: z.string().nullable(),
  registradoPor: z.string(),
});
export type LaudoRegistrado = z.infer<typeof esquemaLaudo>;

export const esquemaPericia = z.object({
  unidade: z.string(),
  protocolo: z.string(),
  dataEnvio: z.string(),
  enviadoPor: z.string(),
  laudo: esquemaLaudo.nullable(),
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
