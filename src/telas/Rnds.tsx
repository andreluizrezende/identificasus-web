import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Moldura } from '@/componentes/Moldura';
import { formatarCarimbo } from '@/dominio/datas';
import { ErroApi, ORDEM_RNDS, SITUACOES_RNDS, buscarPainelRnds, enviarAgora, pedirReenvio } from '@/servicos/rnds';
import type { PainelRnds, ResultadoDoEnvio } from '@/servicos/rnds';
import { esquecerSessao } from '@/servicos/sessao';

type Carga =
  | { tipo: 'carregando' }
  | { tipo: 'pronto'; painel: PainelRnds }
  | { tipo: 'erro'; mensagem: string };

interface Aviso { ok: boolean; texto: string }

const AMBIENTES = { homologacao: 'homologação', producao: 'produção' } as const;

/**
 * Publicação na RNDS. Cada caso resolvido vira um registro de atendimento,
 * enviado pelo servidor; aqui a central vê o que saiu, o que espera e o que
 * parou, e devolve à fila depois de corrigir (ex.: CPF acrescentado ao
 * cadastro).
 */
export function Rnds() {
  const navegar = useNavigate();
  const [carga, setCarga] = useState<Carga>({ tipo: 'carregando' });
  const [aviso, setAviso] = useState<Aviso | null>(null);
  const [ocupado, setOcupado] = useState(false);

  const carregar = useCallback(async () => {
    try {
      setCarga({ tipo: 'pronto', painel: await buscarPainelRnds() });
    } catch (erro) {
      if (erro instanceof ErroApi && erro.status === 401) {
        esquecerSessao();
        navegar('/entrar', { replace: true, state: { de: '/rnds' } });
        return;
      }
      setCarga({ tipo: 'erro', mensagem: erro instanceof ErroApi ? erro.message : 'Não foi possível carregar as publicações.' });
    }
  }, [navegar]);

  useEffect(() => { void carregar(); }, [carregar]);

  async function agir(acao: () => Promise<Aviso>): Promise<void> {
    setOcupado(true);
    setAviso(null);
    try {
      setAviso(await acao());
      await carregar();
    } catch (erro) {
      setAviso({ ok: false, texto: erro instanceof ErroApi ? erro.message : 'Não foi possível concluir.' });
    } finally {
      setOcupado(false);
    }
  }

  return (
    <Moldura>
      <div className="titulo">
        <h1>Publicação na RNDS</h1>
        {carga.tipo === 'pronto' && carga.painel.habilitada && !carga.painel.erroDeConfiguracao && (
          <button
            type="button" className="botao titulo-acao" disabled={ocupado}
            onClick={() => void agir(async () => resumoDoEnvio(await enviarAgora()))}
          >
            {ocupado ? 'Enviando…' : 'Enviar agora'}
          </button>
        )}
      </div>
      <p className="subtitulo">
        Cada caso resolvido vira um registro de atendimento para a Rede Nacional de Dados em Saúde, identificado
        pelo CPF ou CNS do cadastro de desaparecidos. O servidor envia sozinho e tenta de novo quando falha.
      </p>

      {aviso && (
        <div className={aviso.ok ? 'aviso-ok' : 'aviso'} role={aviso.ok ? 'status' : 'alert'}><strong>{aviso.texto}</strong></div>
      )}
      {carga.tipo === 'carregando' && <div className="vazio" role="status">Carregando…</div>}
      {carga.tipo === 'erro' && <div className="aviso" role="alert"><strong>{carga.mensagem}</strong></div>}

      {carga.tipo === 'pronto' && (
        <>
          <Configuracao painel={carga.painel} />
          <ul className="resumo-rnds" aria-label="Resumo">
            {ORDEM_RNDS.map((s) => (
              <li key={s} className={`resumo-${s.toLowerCase()}`}>
                <strong>{carga.painel.resumo[s]}</strong> {SITUACOES_RNDS[s]}
              </li>
            ))}
          </ul>

          {carga.painel.eventos.length === 0 ? (
            <div className="vazio">Nenhum caso resolvido para publicar ainda.</div>
          ) : (
            <table className="tabela">
              <thead>
                <tr><th>Caso</th><th>Situação</th><th>Tentativas</th><th>Detalhe</th><th aria-label="Ações" /></tr>
              </thead>
              <tbody>
                {carga.painel.eventos.map((e) => (
                  <tr key={e.coCaso}>
                    <td className="mono">
                      {e.coCaso}
                      <small className="celula-nota">resolvido em {formatarCarimbo(e.criadoEm)}</small>
                    </td>
                    <td><strong className={`situacao-rnds situacao-${e.situacao.toLowerCase()}`}>{SITUACOES_RNDS[e.situacao]}</strong></td>
                    <td>{e.tentativas}</td>
                    <td>
                      {e.situacao === 'ENVIADO' && e.enviadoEm && (
                        <>Em {formatarCarimbo(e.enviadoEm)}<small className="celula-nota mono">{e.codigoRnds}</small></>
                      )}
                      {e.situacao === 'PENDENTE' && (e.proximaTentativa ? `Próxima tentativa ${formatarCarimbo(e.proximaTentativa)}` : '—')}
                      {e.ultimoErro && e.situacao !== 'ENVIADO' && <small className="celula-nota">{e.ultimoErro}</small>}
                    </td>
                    <td className="celula-acoes">
                      {(e.situacao === 'ERRO' || e.situacao === 'SEM_IDENTIFICADOR') && (
                        <button
                          type="button" className="botao-secundario" disabled={ocupado}
                          aria-label={`Tentar de novo ${e.coCaso}`}
                          onClick={() => void agir(async () => {
                            await pedirReenvio(e.coCaso);
                            return { ok: true, texto: `${e.coCaso} voltou para a fila de envio.` };
                          })}
                        >
                          Tentar de novo
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </>
      )}
    </Moldura>
  );
}

function Configuracao({ painel }: { painel: PainelRnds }) {
  if (!painel.habilitada) {
    return (
      <div className="aviso" role="status">
        <strong>Publicação desligada.</strong>
        Os casos resolvidos ficam na fila e saem quando o servidor for configurado com o credenciamento do DATASUS
        (CNES, certificado ICP-Brasil e identificador do solicitante).
      </div>
    );
  }
  if (painel.erroDeConfiguracao) {
    return <div className="aviso" role="alert"><strong>Publicação ligada, mas sem enviar.</strong>{painel.erroDeConfiguracao}</div>;
  }
  return (
    <div className="aviso-ok" role="status">
      <strong>Publicação ligada, em {AMBIENTES[painel.ambiente]}.</strong>
      {painel.ambiente === 'homologacao' && 'Os registros vão para o ambiente de testes da RNDS.'}
    </div>
  );
}

function resumoDoEnvio(r: ResultadoDoEnvio): Aviso {
  // Nada saiu: o motivo (ex.: certificado vencido) é o que a central precisa ler.
  if (r.erroDeConfiguracao) return { ok: false, texto: r.erroDeConfiguracao };
  if (r.tentados === 0) return { ok: true, texto: 'Nada para enviar agora.' };
  const partes = [`${r.enviados} ${r.enviados === 1 ? 'enviado' : 'enviados'}`];
  if (r.semIdentificador > 0) partes.push(`${r.semIdentificador} sem CPF/CNS`);
  if (r.falhas > 0) partes.push(`${r.falhas} com falha`);
  return { ok: true, texto: `${partes.join(', ')}.` };
}
