import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Moldura } from '@/componentes/Moldura';
import { formatarCarimbo, formatarData, formatarOcorrencia } from '@/dominio/datas';
import { ErroApi, buscarPericias } from '@/servicos/pericia';
import type { ItemDaPericia } from '@/servicos/pericia';
import { esquecerSessao } from '@/servicos/sessao';

type Carga =
  | { tipo: 'carregando' }
  | { tipo: 'pronto'; lista: ItemDaPericia[] }
  | { tipo: 'erro'; mensagem: string };

/**
 * Casos encaminhados à perícia (US-33): primeiro os que ainda não foram
 * enviados, depois os que esperam a segunda conferência do laudo, depois os
 * que esperam o laudo. Cada um abre a guia, o registro do
 * envio e o do laudo.
 */
export function Pericias() {
  const navegar = useNavigate();
  const [carga, setCarga] = useState<Carga>({ tipo: 'carregando' });

  const carregar = useCallback(async () => {
    try {
      setCarga({ tipo: 'pronto', lista: await buscarPericias() });
    } catch (erro) {
      if (erro instanceof ErroApi && erro.status === 401) {
        esquecerSessao();
        navegar('/entrar', { replace: true, state: { de: '/pericias' } });
        return;
      }
      setCarga({ tipo: 'erro', mensagem: erro instanceof ErroApi ? erro.message : 'Não foi possível carregar os casos em perícia.' });
    }
  }, [navegar]);

  useEffect(() => { void carregar(); }, [carregar]);

  const aguardandoEnvio = carga.tipo === 'pronto' ? carga.lista.filter((i) => !i.envio).length : 0;

  return (
    <Moldura>
      <div className="titulo">
        <h1>Em perícia</h1>
        {carga.tipo === 'pronto' && (
          <span className="titulo-contagem">{carga.lista.length} {carga.lista.length === 1 ? 'caso' : 'casos'}</span>
        )}
      </div>
      <p className="subtitulo">
        Casos que a central decidiu encaminhar à perícia. Imprima a guia, registre o envio e, quando o laudo voltar,
        o resultado.
      </p>

      {carga.tipo === 'carregando' && <div className="vazio" role="status">Carregando…</div>}
      {carga.tipo === 'erro' && <div className="aviso" role="alert"><strong>{carga.mensagem}</strong></div>}
      {carga.tipo === 'pronto' && carga.lista.length === 0 && (
        <div className="vazio">Nenhum caso em perícia agora.</div>
      )}

      {carga.tipo === 'pronto' && carga.lista.length > 0 && (
        <>
          {aguardandoEnvio > 0 && (
            <p className="candidatos-resumo">
              {aguardandoEnvio} {aguardandoEnvio === 1 ? 'caso ainda não foi enviado' : 'casos ainda não foram enviados'}.
            </p>
          )}
          <table className="tabela">
            <thead>
              <tr><th>Caso</th><th>Base</th><th>Ocorrência</th><th>Encaminhado em</th><th>Situação</th></tr>
            </thead>
            <tbody>
              {carga.lista.map((i) => (
                <tr key={i.coCaso}>
                  <td className="mono"><Link to={`/pericias/${encodeURIComponent(i.coCaso)}`}>{i.coCaso}</Link></td>
                  <td>{i.noBase}</td>
                  <td className="mono">{formatarOcorrencia(i.dtOcorrencia, i.hrOcorrencia)}</td>
                  <td className="mono">{i.encaminhadoEm ? formatarCarimbo(i.encaminhadoEm) : '—'}</td>
                  <td>
                    {i.envio ? (
                      <>
                        {i.aguardandoConferencia
                          ? <strong className="resultado resultado-parcial">Aguardando segunda conferência</strong>
                          : 'Aguardando laudo'}
                        <small className="celula-nota">
                          {i.envio.unidade} · protocolo <span className="mono">{i.envio.protocolo}</span> · {formatarData(i.envio.dataEnvio)}
                        </small>
                      </>
                    ) : <strong className="resultado resultado-parcial">Aguardando envio</strong>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </>
      )}
    </Moldura>
  );
}
