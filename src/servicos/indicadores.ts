import { z } from 'zod';

const BASE = import.meta.env.VITE_API_URL ?? '/api';
/** A tela de entrada não espera mais que isto. */
const TEMPO_LIMITE_MS = 6000;

/** `null` é "menos de 5": o servidor não manda contagem pequena para uma tela pública. */
const contagem = z.number().int().nonnegative().nullable();

const esquema = z.object({
  atendidos: contagem,
  identificados: contagem,
  procurados: contagem,
  localizados: contagem,
  porMes: z.array(z.object({ mes: z.string().regex(/^\d{4}-\d{2}$/), atendidos: contagem })).min(1),
  dadosDeTeste: z.boolean(),
  atualizadoEm: z.string().datetime(),
});
export type Indicadores = z.infer<typeof esquema>;
export type Contagem = z.infer<typeof contagem>;

/**
 * Os números da tela de entrada. Rota pública: sem token, por isso fora de
 * `api.ts`.
 *
 * (!) NUNCA ESTOURA. A tela é a porta do console, e o painel é acessório:
 *     servidor fora do ar, lento ou com resposta inesperada dão `null`, e a
 *     pessoa entra do mesmo jeito.
 */
export async function buscarIndicadores(): Promise<Indicadores | null> {
  try {
    const r = await fetch(`${BASE}/indicadores`, { signal: AbortSignal.timeout(TEMPO_LIMITE_MS) });
    if (!r.ok) return null;
    return esquema.safeParse(await r.json()).data ?? null;
  } catch {
    return null;
  }
}
