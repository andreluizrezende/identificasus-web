/**
 * Datas como a regulação lê. Funções puras, testadas sem tela.
 */

/** A central fica em Salvador; carimbos do servidor são exibidos neste fuso. */
export const FUSO_DA_CENTRAL = 'America/Bahia';

/** "2026-09-30" + "22:15:00" → "30/09/2026 22:15". Sem fuso: é a data do registro. */
export function formatarOcorrencia(data: string, hora: string): string {
  const [a, m, d] = data.slice(0, 10).split('-');
  return `${d}/${m}/${a} ${hora.slice(0, 5)}`;
}

/** "2026-09-01" → "01/09/2026". Data de calendário, sem fuso; o que não for data volta como veio. */
export function formatarData(data: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(data);
  return m ? `${m[3]}/${m[2]}/${m[1]}` : data;
}

const formatoCarimbo = new Intl.DateTimeFormat('pt-BR', {
  timeZone: FUSO_DA_CENTRAL,
  day: '2-digit', month: '2-digit', year: 'numeric',
  hour: '2-digit', minute: '2-digit',
});

/**
 * Carimbo do servidor ("2026-09-30 22:20:00.000000", gravado em UTC) no
 * horário da central: "30/09/2026 19:20". Carimbo ilegível volta como veio,
 * em vez de virar uma data errada na tela.
 */
export function formatarCarimbo(carimboUtc: string): string {
  const iso = `${carimboUtc.trim().replace(' ', 'T').slice(0, 23)}Z`;
  const data = new Date(iso);
  if (Number.isNaN(data.getTime())) return carimboUtc;
  return formatoCarimbo.format(data).replace(',', '');
}
