import { useState } from 'react';
import { Link } from 'react-router-dom';
import { formatarData } from '@/dominio/datas';
import { ErroApi, RESULTADOS, buscarCandidatos } from '@/servicos/desaparecidos';
import type { Candidato, CandidatosDoCaso } from '@/servicos/desaparecidos';

type Estado =
  | { tipo: 'fechado' }
  | { tipo: 'carregando' }
  | { tipo: 'pronto'; dados: CandidatosDoCaso }
  | { tipo: 'erro'; mensagem: string };

const PROCEDENCIAS: Record<string, string> = { OBSERVADO: 'observado', INFORMADO: 'informado', ESTIMADO: 'estimado' };

/**
 * Comparação do caso com os desaparecidos cadastrados pela central (US-29).
 *
 * (!) SÓ QUANDO ALGUÉM PEDE. Comparar mostra nome e contato de pessoas
 *     procuradas, e o servidor põe na trilha quem viu quais candidatos deste
 *     caso. Abrir o caso para ler o local não pode virar essa consulta.
 *
 * (!) O ESCORE ORDENA, NÃO DECIDE. Cada candidato abre lado a lado com o
 *     caso, item a item, com a procedência do dado de campo. Marcas e
 *     vestuário não pontuam (texto livre): a tela pede para comparar a olho.
 */
export function Candidatos({ coCaso }: { coCaso: string }) {
  const [estado, setEstado] = useState<Estado>({ tipo: 'fechado' });

  async function comparar(): Promise<void> {
    setEstado({ tipo: 'carregando' });
    try {
      setEstado({ tipo: 'pronto', dados: await buscarCandidatos(coCaso) });
    } catch (erro) {
      setEstado({
        tipo: 'erro',
        mensagem: erro instanceof ErroApi ? erro.message : 'Não foi possível comparar o caso.',
      });
    }
  }

  return (
    <section className="painel" aria-labelledby="titulo-candidatos">
      <h2 id="titulo-candidatos">Candidatos</h2>

      {estado.tipo === 'fechado' && (
        <>
          <p className="painel-vazio">
            Compara este caso com os desaparecidos procurados que a central cadastrou. O escore só ordena
            a lista; quem decide é você. Quem compara fica registrado na trilha.
          </p>
          <button type="button" className="botao-secundario" onClick={() => void comparar()}>
            Comparar com desaparecidos
          </button>
        </>
      )}

      {estado.tipo === 'carregando' && <p className="painel-vazio" role="status">Comparando…</p>}

      {estado.tipo === 'erro' && (
        <div className="aviso" role="alert">
          <strong>{estado.mensagem}</strong>
          <button type="button" className="botao-secundario" onClick={() => void comparar()}>
            Tentar de novo
          </button>
        </div>
      )}

      {estado.tipo === 'pronto' && <Resultado dados={estado.dados} aoAtualizar={() => void comparar()} />}
    </section>
  );
}

function Resultado({ dados, aoAtualizar }: { dados: CandidatosDoCaso; aoAtualizar: () => void }) {
  if (dados.avaliados === 0) {
    return (
      <p className="painel-vazio">
        Nenhum desaparecido procurado com desaparecimento até a data desta ocorrência.{' '}
        <Link to="/desaparecidos">Cadastrar desaparecido</Link>
      </p>
    );
  }
  return (
    <>
      {!dados.comparavel && (
        <div className="aviso" role="note">
          <strong>Este caso não tem sexo, faixa etária, estatura, tipagem nem raça/cor registrados.</strong>
          Sem eles não há escore: a lista sai sem ordem de semelhança, e a comparação é toda a olho.
        </div>
      )}
      <p className="candidatos-resumo">
        {dados.candidatos.length === dados.avaliados
          ? `${dados.avaliados} ${dados.avaliados === 1 ? 'desaparecido comparado' : 'desaparecidos comparados'}.`
          : `Os ${dados.candidatos.length} mais semelhantes de ${dados.avaliados} desaparecidos comparados.`}
        {' '}
        <button type="button" className="botao-link" onClick={aoAtualizar}>Comparar de novo</button>
      </p>
      <ol className="candidatos">
        {dados.candidatos.map((c) => <CartaoDoCandidato key={c.codigo} candidato={c} />)}
      </ol>
    </>
  );
}

function CartaoDoCandidato({ candidato: c }: { candidato: Candidato }) {
  return (
    <li className="candidato">
      <details>
        <summary>
          <span className={`escore escore-${faixaDoEscore(c.escore)}`} aria-label={c.escore === null ? 'Sem escore' : `Escore ${c.escore} de 100`}>
            {c.escore ?? '—'}
          </span>
          <span className="candidato-nome">
            <strong>{c.nome}</strong>
            <small>
              <span className="mono">{c.codigo}</span>
              {' · '}desaparecido em {formatarData(c.dataDesaparecimento)}
              {c.localDesaparecimento && <> ({c.localDesaparecimento})</>}
              {c.idadeNaOcorrencia !== null && <> · {c.idadeNaOcorrencia} anos na data da ocorrência</>}
            </small>
          </span>
          <span className="candidato-abrir">Lado a lado</span>
        </summary>

        <table className="tabela comparacao">
          <thead>
            <tr><th>Atributo</th><th>Neste caso</th><th>No cadastro</th><th>Resultado</th></tr>
          </thead>
          <tbody>
            {c.itens.map((i) => (
              <tr key={i.coAtributo}>
                <td>{i.noAtributo}</td>
                <td>
                  {i.valorCaso ?? '—'}
                  {i.valorCaso && i.coProcedenciaCaso && (
                    <small className="celula-nota">{PROCEDENCIAS[i.coProcedenciaCaso] ?? i.coProcedenciaCaso}</small>
                  )}
                </td>
                <td>{i.valorCandidato ?? '—'}</td>
                <td><span className={`resultado resultado-${i.resultado.toLowerCase()}`}>{RESULTADOS[i.resultado]}</span></td>
              </tr>
            ))}
          </tbody>
        </table>

        <dl className="ficha candidato-contato">
          <div><dt>Fonte</dt><dd>{c.fonte}</dd></div>
          <div><dt>Contato</dt><dd>{c.contato}</dd></div>
          <div><dt>Telefone</dt><dd className="mono">{c.telefone ?? '—'}</dd></div>
        </dl>
      </details>
    </li>
  );
}

function faixaDoEscore(escore: number | null): 'alto' | 'medio' | 'baixo' | 'nenhum' {
  if (escore === null) return 'nenhum';
  if (escore >= 75) return 'alto';
  if (escore >= 50) return 'medio';
  return 'baixo';
}
