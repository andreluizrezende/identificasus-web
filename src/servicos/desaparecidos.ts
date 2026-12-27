import { z } from 'zod';
import { requisitar } from './api';

export { ErroApi } from './api';

/**
 * Desaparecidos cadastrados pela central e comparação de candidatos (US-29).
 * Os códigos são os do vocabulário do protocolo, os mesmos do campo.
 */

export const SEXOS = [
  { valor: 'F', rotulo: 'Feminino' },
  { valor: 'M', rotulo: 'Masculino' },
] as const;

export const RACAS_CORES = [
  { valor: 'BRANCA', rotulo: 'Branca' },
  { valor: 'PRETA', rotulo: 'Preta' },
  { valor: 'PARDA', rotulo: 'Parda' },
  { valor: 'AMARELA', rotulo: 'Amarela' },
  { valor: 'INDIGENA', rotulo: 'Indígena' },
] as const;

export const TIPAGENS = ['A', 'B', 'AB', 'O'] as const;

export const SITUACOES = [
  { valor: 'PROCURADO', rotulo: 'Procurado' },
  { valor: 'LOCALIZADO', rotulo: 'Localizado' },
  { valor: 'ENCERRADO', rotulo: 'Encerrado' },
] as const;
export type Situacao = (typeof SITUACOES)[number]['valor'];

export function rotuloDe(lista: readonly { valor: string; rotulo: string }[], valor: string | null): string {
  if (valor === null) return '—';
  return lista.find((i) => i.valor === valor)?.rotulo ?? valor;
}

export const esquemaDesaparecido = z.object({
  codigo: z.string(),
  nome: z.string(),
  // CPF e CNS (RNDS): ausentes em servidor anterior ao db/17, então opcionais.
  cpf: z.string().nullish().transform((v) => v ?? null),
  cns: z.string().nullish().transform((v) => v ?? null),
  dataNascimento: z.string().nullable(),
  idade: z.number().nullable(),
  sexo: z.string().nullable(),
  racaCor: z.string().nullable(),
  estaturaCm: z.number().nullable(),
  tipagem: z.string().nullable(),
  marcas: z.string().nullable(),
  vestuario: z.string().nullable(),
  dataDesaparecimento: z.string(),
  localDesaparecimento: z.string().nullable(),
  fonte: z.string(),
  contato: z.string(),
  telefone: z.string().nullable(),
  situacao: z.string(),
  cadastradoPor: z.string(),
  cadastradoEm: z.string(),
});
export type Desaparecido = z.infer<typeof esquemaDesaparecido>;

/** O que o formulário manda. Campo vazio vai como null. */
export interface DadosDoDesaparecido {
  nome: string;
  /** Só dígitos. É o que deixa o caso resolvido ir para a RNDS. */
  cpf: string | null;
  cns: string | null;
  dataNascimento: string | null;
  idade: number | null;
  sexo: string | null;
  racaCor: string | null;
  estaturaCm: number | null;
  tipagem: string | null;
  marcas: string | null;
  vestuario: string | null;
  dataDesaparecimento: string;
  localDesaparecimento: string | null;
  fonte: string;
  contato: string;
  telefone: string | null;
}

const vazio = z.unknown();

export function buscarDesaparecidos(): Promise<Desaparecido[]> {
  return requisitar('/regulacao/desaparecidos', z.array(esquemaDesaparecido));
}

export function cadastrarDesaparecido(dados: DadosDoDesaparecido): Promise<{ codigo: string }> {
  return requisitar('/regulacao/desaparecidos', z.object({ codigo: z.string() }), {
    method: 'POST', body: JSON.stringify(dados),
  });
}

export function alterarDesaparecido(
  codigo: string, dados: Partial<DadosDoDesaparecido> & { situacao?: Situacao },
): Promise<unknown> {
  return requisitar(`/regulacao/desaparecidos/${encodeURIComponent(codigo)}`, vazio, {
    method: 'PATCH', body: JSON.stringify(dados),
  });
}

export const RESULTADOS = {
  COMPATIVEL: 'Compatível',
  PARCIAL: 'Parcial',
  INCOMPATIVEL: 'Incompatível',
  SEM_DADO: 'Sem dado no cadastro',
  NAO_PONTUA: 'Comparar a olho',
} as const;
export type Resultado = keyof typeof RESULTADOS;

export const esquemaItemDaComparacao = z.object({
  coAtributo: z.string(),
  noAtributo: z.string(),
  valorCaso: z.string().nullable(),
  coProcedenciaCaso: z.string().nullable(),
  valorCandidato: z.string().nullable(),
  resultado: z.enum(['COMPATIVEL', 'PARCIAL', 'INCOMPATIVEL', 'SEM_DADO', 'NAO_PONTUA']),
  peso: z.number(),
});
export type ItemDaComparacao = z.infer<typeof esquemaItemDaComparacao>;

/**
 * (!) O ESCORE VEM SÓ POR AQUI, DE PROPÓSITO. O detalhe do caso continua sem
 *     escore (o esquema dele descarta o campo, servicos/regulacao.ts); a
 *     comparação é uma consulta à parte, que a pessoa pede e a trilha registra.
 */
export const esquemaCandidato = z.object({
  codigo: z.string(),
  nome: z.string(),
  dataDesaparecimento: z.string(),
  localDesaparecimento: z.string().nullable(),
  idadeNaOcorrencia: z.number().nullable(),
  fonte: z.string(),
  contato: z.string(),
  telefone: z.string().nullable(),
  escore: z.number().min(0).max(100).nullable(),
  itens: z.array(esquemaItemDaComparacao),
});
export type Candidato = z.infer<typeof esquemaCandidato>;

export const esquemaCandidatosDoCaso = z.object({
  coCaso: z.string(),
  avaliados: z.number(),
  comparavel: z.boolean(),
  candidatos: z.array(esquemaCandidato),
});
export type CandidatosDoCaso = z.infer<typeof esquemaCandidatosDoCaso>;

/** Chamado só quando a pessoa pede a comparação: cada consulta entra na trilha. */
export function buscarCandidatos(coCaso: string): Promise<CandidatosDoCaso> {
  return requisitar(`/regulacao/casos/${encodeURIComponent(coCaso)}/candidatos`, esquemaCandidatosDoCaso);
}
