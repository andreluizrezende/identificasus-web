import { z } from 'zod';
import { requisitar } from './api';
import { esquemaCandidato } from './desaparecidos';

export { ErroApi } from './api';

/**
 * Vínculo entre caso e desaparecido, com dupla conferência (US-30). Uma
 * pessoa propõe, outra confere às cegas; só a confirmação resolve o caso.
 */

export const esquemaVinculoPendente = z.object({
  propostoPor: z.string(),
  propostoEm: z.string(),
  propostoPorMim: z.boolean(),
  /** Só vem para quem propôs: quem confere decide sem ler o argumento. */
  justificativa: z.string().nullable(),
  candidato: esquemaCandidato,
});
export type VinculoPendente = z.infer<typeof esquemaVinculoPendente>;

export const esquemaVinculoDecidido = z.object({
  codigoDesaparecido: z.string(),
  nomeDesaparecido: z.string(),
  // RETIRADO: quem propôs desistiu; "conferido" é ela, com a justificativa da retirada.
  situacao: z.enum(['CONFIRMADO', 'RECUSADO', 'RETIRADO']),
  propostoPor: z.string(),
  propostoEm: z.string(),
  justificativaProposta: z.string(),
  conferidoPor: z.string(),
  conferidoEm: z.string(),
  justificativaConferencia: z.string(),
});
export type VinculoDecidido = z.infer<typeof esquemaVinculoDecidido>;

export const esquemaVinculosDoCaso = z.object({
  pendente: esquemaVinculoPendente.nullable(),
  anteriores: z.array(esquemaVinculoDecidido),
});
export type VinculosDoCaso = z.infer<typeof esquemaVinculosDoCaso>;

const esquemaEstado = z.object({ coCaso: z.string(), stCaso: z.string() });
export type EstadoDoCaso = z.infer<typeof esquemaEstado>;

/** O mesmo mínimo do servidor. */
export const JUSTIFICATIVA_MINIMA = 10;
export const JUSTIFICATIVA_MAXIMA = 300;

const caminho = (coCaso: string) => `/regulacao/casos/${encodeURIComponent(coCaso)}/vinculo`;

export function buscarVinculos(coCaso: string): Promise<VinculosDoCaso> {
  return requisitar(caminho(coCaso), esquemaVinculosDoCaso);
}

/** O autor é quem está na sessão: o servidor o tira do token. */
export function proporVinculo(coCaso: string, codigoDesaparecido: string, justificativa: string): Promise<EstadoDoCaso> {
  return requisitar(caminho(coCaso), esquemaEstado, {
    method: 'POST',
    body: JSON.stringify({ codigoDesaparecido, justificativa: justificativa.trim() }),
  });
}

export type DecisaoDaConferencia = 'CONFIRMAR' | 'RECUSAR';

export function conferirVinculo(coCaso: string, decisao: DecisaoDaConferencia, justificativa: string): Promise<EstadoDoCaso> {
  return requisitar(`${caminho(coCaso)}/conferencia`, esquemaEstado, {
    method: 'POST',
    body: JSON.stringify({ decisao, justificativa: justificativa.trim() }),
  });
}

/** Só quem propôs, antes da conferência: o caso volta para a fila. */
export function retirarVinculo(coCaso: string, justificativa: string): Promise<EstadoDoCaso> {
  return requisitar(`${caminho(coCaso)}/retirada`, esquemaEstado, {
    method: 'POST',
    body: JSON.stringify({ justificativa: justificativa.trim() }),
  });
}
