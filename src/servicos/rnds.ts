import { z } from 'zod';
import { requisitar } from './api';

export { ErroApi } from './api';

/**
 * Publicação dos casos resolvidos na RNDS. O envio é do servidor (cron ou
 * "Enviar agora"); a tela acompanha e devolve à fila o que parou.
 */

export const SITUACOES_RNDS = {
  PENDENTE: 'Na fila',
  ENVIADO: 'Enviado',
  SEM_IDENTIFICADOR: 'Sem CPF/CNS',
  ERRO: 'Erro',
} as const;
export type SituacaoRnds = keyof typeof SITUACOES_RNDS;
export const ORDEM_RNDS: readonly SituacaoRnds[] = ['PENDENTE', 'ENVIADO', 'SEM_IDENTIFICADOR', 'ERRO'];
const situacao = z.enum(['PENDENTE', 'ENVIADO', 'SEM_IDENTIFICADOR', 'ERRO']);

export const esquemaEventoRnds = z.object({
  coCaso: z.string(),
  situacao,
  tentativas: z.number(),
  proximaTentativa: z.string().nullable(),
  ultimoErro: z.string().nullable(),
  codigoRnds: z.string().nullable(),
  criadoEm: z.string(),
  enviadoEm: z.string().nullable(),
});
export type EventoRnds = z.infer<typeof esquemaEventoRnds>;

export const esquemaPainelRnds = z.object({
  habilitada: z.boolean(),
  ambiente: z.enum(['homologacao', 'producao']),
  erroDeConfiguracao: z.string().nullable(),
  resumo: z.object({ PENDENTE: z.number(), ENVIADO: z.number(), SEM_IDENTIFICADOR: z.number(), ERRO: z.number() }),
  eventos: z.array(esquemaEventoRnds),
});
export type PainelRnds = z.infer<typeof esquemaPainelRnds>;

export const esquemaResultadoDoEnvio = z.object({
  habilitada: z.boolean(),
  erroDeConfiguracao: z.string().nullable(),
  tentados: z.number(),
  enviados: z.number(),
  semIdentificador: z.number(),
  falhas: z.number(),
});
export type ResultadoDoEnvio = z.infer<typeof esquemaResultadoDoEnvio>;

export function buscarPainelRnds(): Promise<PainelRnds> {
  return requisitar('/regulacao/rnds', esquemaPainelRnds);
}

export function enviarAgora(): Promise<ResultadoDoEnvio> {
  return requisitar('/regulacao/rnds/envio', esquemaResultadoDoEnvio, { method: 'POST' });
}

export function pedirReenvio(coCaso: string): Promise<unknown> {
  return requisitar(`/regulacao/rnds/${encodeURIComponent(coCaso)}/reenvio`, z.unknown(), { method: 'POST' });
}
