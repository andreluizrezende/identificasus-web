import { useEffect, useState } from 'react';
import { buscarIndicadores } from '@/servicos/indicadores';
import type { Contagem, Indicadores } from '@/servicos/indicadores';

const POUCOS = 'menos de 5';
const texto = (n: Contagem): string => (n === null ? POUCOS : n.toLocaleString('pt-BR'));

/** "2027-01" vira "jan 2027". */
function rotuloDoMes(mes: string): string {
  const d = new Date(`${mes}-15T12:00:00Z`);
  const curto = d.toLocaleDateString('pt-BR', { month: 'short', timeZone: 'UTC' }).replace('.', '');
  return `${curto} ${d.getUTCFullYear()}`;
}

function dataHora(iso: string): string {
  return new Date(iso).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short', timeZone: 'America/Bahia' });
}

/** Mês com poucos casos aparece como barra mínima: invisível, diria "nenhum". */
function altura(n: Contagem, maior: number): string {
  if (n === 0) return '0%';
  return `${n === null ? 6 : Math.max(6, Math.round((n / maior) * 100))}%`;
}

/**
 * Os números da operação na tela de entrada, no molde do FeridaSUS. Sem
 * resposta do servidor, nada aparece: um zero inventado seria pior que nada.
 */
export function PainelDaOperacao() {
  const [dados, setDados] = useState<Indicadores | null>(null);
  useEffect(() => {
    let montado = true;
    void buscarIndicadores().then((d) => { if (montado) setDados(d); });
    return () => { montado = false; };
  }, []);
  if (!dados) return null;

  const numeros: Array<[string, Contagem]> = [
    ['pessoas atendidas sem identificação', dados.atendidos],
    ['pessoas identificadas', dados.identificados],
    ['desaparecidos procurados', dados.procurados],
    ['desaparecidos localizados', dados.localizados],
  ];
  const maior = Math.max(1, ...dados.porMes.map((m) => m.atendidos ?? 0));
  const ultimo = dados.porMes.length - 1;

  return (
    <section className="painel-operacao" aria-labelledby="painel-operacao-titulo">
      <h2 id="painel-operacao-titulo">A operação em números</h2>
      {dados.dadosDeTeste && (
        <p className="painel-teste"><strong>Números de teste.</strong> O sistema ainda não entrou em operação.</p>
      )}
      <dl>
        {numeros.map(([rotulo, n]) => (
          <div key={rotulo}>
            <dt>{rotulo}</dt>
            <dd className={n === null ? 'poucos' : undefined}>{texto(n)}</dd>
          </div>
        ))}
      </dl>
      {dados.porMes.some((m) => m.atendidos !== 0) && (
        <figure>
          <figcaption>Atendimentos sem identificação por mês, nos últimos 12 meses</figcaption>
          <div className="barras" aria-hidden="true">
            {dados.porMes.map((m) => (
              <div key={m.mes} title={`${rotuloDoMes(m.mes)}: ${texto(m.atendidos)}`} style={{ height: altura(m.atendidos, maior) }} />
            ))}
          </div>
          <div className="barras-eixo" aria-hidden="true">
            <span>{rotuloDoMes(dados.porMes[0]?.mes ?? '')}</span>
            <span>{rotuloDoMes(dados.porMes[ultimo]?.mes ?? '')} (mês em curso)</span>
          </div>
          <ul className="so-leitor">
            {dados.porMes.map((m, i) => (
              <li key={m.mes}>{rotuloDoMes(m.mes)}: {texto(m.atendidos)}{i === ultimo ? ' (mês em curso)' : ''}</li>
            ))}
          </ul>
        </figure>
      )}
      <p className="painel-data">Números de {dataHora(dados.atualizadoEm)}.</p>
    </section>
  );
}
