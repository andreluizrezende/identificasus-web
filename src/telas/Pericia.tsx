import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Moldura } from '@/componentes/Moldura';
import { formatarCarimbo, formatarData, formatarOcorrencia } from '@/dominio/datas';
import { nomeDoEstado } from '@/dominio/prazo';
import { buscarDesaparecidos } from '@/servicos/desaparecidos';
import type { Desaparecido } from '@/servicos/desaparecidos';
import {
  ErroApi, abrirLaudo, anexarLaudo, buscarPericia, conferirLaudo, problemaNoArquivo, registrarEnvio, registrarLaudo,
} from '@/servicos/pericia';
import type { ArquivoDoLaudo, CasoEmPericia, DadosDoLaudo, LaudoRecusado, LaudoRegistrado } from '@/servicos/pericia';
import { esquecerSessao, obterSessao } from '@/servicos/sessao';
import { JUSTIFICATIVA_MAXIMA, JUSTIFICATIVA_MINIMA } from '@/servicos/vinculo';

type Carga =
  | { tipo: 'carregando' }
  | { tipo: 'pronto'; dados: CasoEmPericia }
  | { tipo: 'nao-encontrado' }
  | { tipo: 'erro'; mensagem: string };

/**
 * Caso encaminhado à perícia (US-33): a guia de encaminhamento, o registro do
 * envio e o do laudo.
 *
 * (!) A GUIA É ESTA TELA IMPRESSA. "Imprimir guia" chama a impressão do
 *     navegador, e o CSS de impressão deixa só a guia (classe `guia`). Abrir
 *     esta tela fica na trilha, como abrir o caso.
 *
 * (!) O LAUDO INFORMA, NÃO RESOLVE (RN-10). Laudo que identifica espera
 *     outra pessoa conferir o registro contra o documento; só a confirmação
 *     resolve o caso. Laudo sem identificação encerra o caso na hora.
 */
export function Pericia() {
  const navegar = useNavigate();
  const { coCaso = '' } = useParams();
  const [carga, setCarga] = useState<Carga>({ tipo: 'carregando' });
  const [aviso, setAviso] = useState<string | null>(null);

  const carregar = useCallback(async () => {
    try {
      setCarga({ tipo: 'pronto', dados: await buscarPericia(coCaso) });
    } catch (erro) {
      if (erro instanceof ErroApi && erro.status === 401) {
        esquecerSessao();
        navegar('/entrar', { replace: true, state: { de: `/pericias/${encodeURIComponent(coCaso)}` } });
        return;
      }
      if (erro instanceof ErroApi && erro.status === 404) {
        setCarga({ tipo: 'nao-encontrado' });
        return;
      }
      setCarga({ tipo: 'erro', mensagem: erro instanceof ErroApi ? erro.message : 'Não foi possível abrir o caso.' });
    }
  }, [coCaso, navegar]);

  useEffect(() => { void carregar(); }, [carregar]);

  return (
    <Moldura>
      <Link to="/pericias" className="voltar nao-imprimir">← Em perícia</Link>
      {carga.tipo === 'carregando' && <div className="vazio" role="status">Abrindo o caso…</div>}
      {carga.tipo === 'nao-encontrado' && (
        <div className="vazio">
          O caso <span className="mono">{coCaso}</span> não está entre os encaminhados à perícia.
        </div>
      )}
      {carga.tipo === 'erro' && <div className="aviso" role="alert"><strong>{carga.mensagem}</strong></div>}
      {carga.tipo === 'pronto' && (
        <>
          <div className="titulo nao-imprimir">
            <h1 className="mono">{carga.dados.caso.coCaso}</h1>
            <span className="etiqueta">{nomeDoEstado(carga.dados.caso.stCaso)}</span>
            <button type="button" className="botao-secundario titulo-acao" onClick={() => window.print()}>
              Imprimir guia
            </button>
          </div>
          {aviso && <div className="aviso-ok nao-imprimir" role="status"><strong>{aviso}</strong></div>}

          <Andamento
            dados={carga.dados}
            aoAnexar={async () => { setAviso('Laudo digitalizado anexado.'); await carregar(); }}
            aoEnviar={async () => { setAviso('Envio registrado. O caso agora aguarda o laudo.'); await carregar(); }}
            aoRegistrarLaudo={async (stCaso) => {
              setAviso(MENSAGEM_DO_LAUDO[stCaso] ?? 'Laudo registrado.');
              await carregar();
            }}
            aoConferir={async (stCaso) => {
              setAviso(stCaso === 'RESOLVIDO'
                ? 'Laudo confirmado: caso resolvido.'
                : 'Laudo recusado. O caso voltou a aguardar o registro do laudo.');
              await carregar();
            }}
          />
          <Guia dados={carga.dados} />
        </>
      )}
    </Moldura>
  );
}

const MENSAGEM_DO_LAUDO: Record<string, string> = {
  PERICIA: 'Laudo registrado. Falta a segunda conferência, por outra pessoa.',
  NAO_RESOLVIDO: 'Laudo registrado: caso encerrado sem identificação.',
  RESOLVIDO: 'Laudo registrado: caso resolvido.',
};

/** Verde: resolveu. Amarelo: espera a segunda pessoa. Vermelho: sem identificação. */
function classeDoLaudo(laudo: LaudoRegistrado): string {
  if (laudo.aguardandoConferencia) return 'aviso-espera';
  return laudo.resultado === 'IDENTIFICADO' ? 'aviso-ok' : 'aviso';
}

function Andamento({ dados, aoEnviar, aoRegistrarLaudo, aoAnexar, aoConferir }: {
  dados: CasoEmPericia; aoEnviar: () => Promise<void>; aoRegistrarLaudo: (stCaso: string) => Promise<void>;
  aoAnexar: () => Promise<void>; aoConferir: (stCaso: string) => Promise<void>;
}) {
  const { caso, pericia } = dados;
  return (
    <section className="painel nao-imprimir" aria-labelledby="titulo-andamento">
      <h2 id="titulo-andamento">Andamento</h2>
      {!pericia && <FormularioEnvio coCaso={caso.coCaso} dtOcorrencia={caso.dtOcorrencia} aoEnviar={aoEnviar} />}
      {pericia && (
        <dl className="ficha">
          <div><dt>Unidade</dt><dd>{pericia.unidade}</dd></div>
          <div><dt>Protocolo</dt><dd className="mono">{pericia.protocolo}</dd></div>
          <div><dt>Enviado em</dt><dd>{formatarData(pericia.dataEnvio)}</dd></div>
          <div><dt>Registrado por</dt><dd>{pericia.enviadoPor}</dd></div>
        </dl>
      )}
      {pericia && !pericia.laudo && caso.stCaso === 'PERICIA' && (
        <FormularioLaudo coCaso={caso.coCaso} dataEnvio={pericia.dataEnvio} aoRegistrar={aoRegistrarLaudo} />
      )}
      {pericia?.laudo && (
        <div className={`${classeDoLaudo(pericia.laudo)} laudo`}>
          <strong>
            Laudo <span className="mono">{pericia.laudo.numero}</span> de {formatarData(pericia.laudo.data)}:{' '}
            {pericia.laudo.resultado === 'IDENTIFICADO'
              ? `identificado: ${pericia.laudo.nomeIdentificado ?? ''}`
              : 'sem identificação'}
          </strong>
          {pericia.laudo.codigoDesaparecido && <>Cadastro de desaparecido <span className="mono">{pericia.laudo.codigoDesaparecido}</span>{pericia.laudo.aguardandoConferencia ? '' : ', agora localizado'}. </>}
          {pericia.laudo.observacao && <>{pericia.laudo.observacao} </>}
          Registrado por {pericia.laudo.registradoPor}.
          {pericia.laudo.conferencia && (
            <> Confirmado por {pericia.laudo.conferencia.por} em {formatarCarimbo(pericia.laudo.conferencia.em)}: {pericia.laudo.conferencia.justificativa}</>
          )}
        </div>
      )}
      {pericia?.laudo && (pericia.laudo.arquivo
        ? <LaudoAnexado coCaso={caso.coCaso} arquivo={pericia.laudo.arquivo} />
        : <AnexarLaudo coCaso={caso.coCaso} aoAnexar={aoAnexar} />)}
      {pericia?.laudo?.aguardandoConferencia && (pericia.laudo.registradoPorMim
        ? (
          <div className="aviso-espera laudo">
            <strong>Falta a segunda conferência.</strong>
            Outra pessoa da central precisa conferir; você não pode conferir o laudo que registrou.
          </div>
        )
        : <ConferenciaDoLaudo key={pericia.laudo.registradoEm} coCaso={caso.coCaso} laudo={pericia.laudo} aoConferir={aoConferir} />)}
      {pericia && pericia.laudosRecusados.length > 0 && <LaudosRecusados laudos={pericia.laudosRecusados} />}
    </section>
  );
}

const hoje = () => new Date().toISOString().slice(0, 10);

function FormularioEnvio({ coCaso, dtOcorrencia, aoEnviar }: {
  coCaso: string; dtOcorrencia: string; aoEnviar: () => Promise<void>;
}) {
  const [unidade, setUnidade] = useState('');
  const [protocolo, setProtocolo] = useState('');
  const [dataEnvio, setDataEnvio] = useState(hoje());
  const [erro, setErro] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);

  async function enviar(e: React.FormEvent): Promise<void> {
    e.preventDefault();
    setErro(null);
    setOcupado(true);
    try {
      await registrarEnvio(coCaso, { unidade: unidade.trim(), protocolo: protocolo.trim(), dataEnvio });
      await aoEnviar();
    } catch (falha) {
      setErro(falha instanceof ErroApi ? falha.message : 'Não foi possível registrar o envio.');
    } finally {
      setOcupado(false);
    }
  }

  return (
    <form className="formulario" onSubmit={(e) => void enviar(e)} aria-label="Registrar envio">
      <p className="painel-vazio">Ainda não enviado. Imprima a guia, envie com o caso e registre aqui o protocolo.</p>
      <div className="formulario-grade">
        <label className="campo"><span>Unidade pericial</span>
          <input required minLength={3} maxLength={120} value={unidade} onChange={(e) => setUnidade(e.target.value)} placeholder="ex.: IML" />
        </label>
        <label className="campo"><span>Protocolo</span>
          <input required maxLength={40} className="mono" value={protocolo} onChange={(e) => setProtocolo(e.target.value)} />
        </label>
        <label className="campo"><span>Data do envio</span>
          <input required type="date" min={dtOcorrencia.slice(0, 10)} max={hoje()} value={dataEnvio} onChange={(e) => setDataEnvio(e.target.value)} />
        </label>
      </div>
      {erro && <div className="aviso" role="alert"><strong>{erro}</strong></div>}
      <div className="formulario-acoes">
        <button type="submit" className="botao" disabled={ocupado}>{ocupado ? 'Registrando…' : 'Registrar envio'}</button>
      </div>
    </form>
  );
}

function FormularioLaudo({ coCaso, dataEnvio, aoRegistrar }: {
  coCaso: string; dataEnvio: string; aoRegistrar: (stCaso: string) => Promise<void>;
}) {
  const [resultado, setResultado] = useState<DadosDoLaudo['resultado'] | null>(null);
  const [numero, setNumero] = useState('');
  const [data, setData] = useState(hoje());
  const [codigo, setCodigo] = useState('');
  const [nome, setNome] = useState('');
  const [observacao, setObservacao] = useState('');
  const [procurados, setProcurados] = useState<Desaparecido[] | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);

  // A lista de procurados só é pedida quando o laudo identifica alguém.
  useEffect(() => {
    if (resultado !== 'IDENTIFICADO' || procurados !== null) return;
    buscarDesaparecidos().then(
      (lista) => setProcurados(lista.filter((d) => d.situacao === 'PROCURADO')),
      () => setProcurados([]),
    );
  }, [resultado, procurados]);

  const identificado = resultado === 'IDENTIFICADO';
  const pronto = resultado !== null && numero.trim() !== '' && data !== ''
    && (!identificado || codigo !== '' || nome.trim().length >= 3);

  async function enviar(e: React.FormEvent): Promise<void> {
    e.preventDefault();
    if (!pronto || resultado === null) return;
    setErro(null);
    setOcupado(true);
    try {
      const r = await registrarLaudo(coCaso, {
        resultado,
        numeroLaudo: numero.trim(),
        dataLaudo: data,
        codigoDesaparecido: identificado && codigo ? codigo : null,
        nomeIdentificado: identificado && !codigo ? nome.trim() : null,
        observacao: observacao.trim() || null,
      });
      await aoRegistrar(r.stCaso);
    } catch (falha) {
      setErro(falha instanceof ErroApi ? falha.message : 'Não foi possível registrar o laudo.');
      setOcupado(false);
    }
  }

  return (
    <form className="decisao" onSubmit={(e) => void enviar(e)} aria-label="Registrar laudo">
      <fieldset>
        <legend>Resultado do laudo</legend>
        <label className="decisao-opcao">
          <input type="radio" name="resultado" checked={resultado === 'IDENTIFICADO'} onChange={() => setResultado('IDENTIFICADO')} />
          <span><strong>Identificado</strong><small>Outra pessoa confere antes de o caso ficar resolvido.</small></span>
        </label>
        <label className="decisao-opcao">
          <input type="radio" name="resultado" checked={resultado === 'NAO_IDENTIFICADO'} onChange={() => setResultado('NAO_IDENTIFICADO')} />
          <span><strong>Sem identificação</strong><small>O caso é encerrado como não resolvido.</small></span>
        </label>
      </fieldset>
      <div className="formulario-grade">
        <label className="campo"><span>Número do laudo</span>
          <input required maxLength={40} className="mono" value={numero} onChange={(e) => setNumero(e.target.value)} />
        </label>
        <label className="campo"><span>Data do laudo</span>
          <input required type="date" min={dataEnvio.slice(0, 10)} max={hoje()} value={data} onChange={(e) => setData(e.target.value)} />
        </label>
      </div>
      {identificado && (
        <div className="formulario-grade">
          <label className="campo"><span>Pessoa no cadastro de desaparecidos</span>
            <select value={codigo} onChange={(e) => setCodigo(e.target.value)} disabled={procurados === null}>
              <option value="">{procurados === null ? 'Carregando…' : 'Não está no cadastro'}</option>
              {(procurados ?? []).map((d) => (
                <option key={d.codigo} value={d.codigo}>{d.nome} ({d.codigo})</option>
              ))}
            </select>
          </label>
          {!codigo && (
            <label className="campo"><span>Nome informado no laudo</span>
              <input minLength={3} maxLength={120} value={nome} onChange={(e) => setNome(e.target.value)} />
            </label>
          )}
        </div>
      )}
      <div className="campo">
        <label htmlFor="observacao-laudo"><span>Observação (opcional)</span></label>
        <textarea id="observacao-laudo" rows={2} maxLength={300} value={observacao} onChange={(e) => setObservacao(e.target.value)} />
      </div>
      {erro && <div className="aviso" role="alert"><strong>{erro}</strong></div>}
      <button type="submit" className="botao" disabled={!pronto || ocupado}>{ocupado ? 'Registrando…' : 'Registrar laudo'}</button>
    </form>
  );
}

function ConferenciaDoLaudo({ coCaso, laudo, aoConferir }: {
  coCaso: string; laudo: LaudoRegistrado; aoConferir: (stCaso: string) => Promise<void>;
}) {
  const [decisao, setDecisao] = useState<'CONFIRMAR' | 'RECUSAR' | null>(null);
  const [texto, setTexto] = useState('');
  const [erro, setErro] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const tamanho = texto.trim().length;
  const pronto = decisao !== null && tamanho >= JUSTIFICATIVA_MINIMA;

  async function enviar(e: React.FormEvent): Promise<void> {
    e.preventDefault();
    if (!pronto || decisao === null) return;
    setErro(null);
    setOcupado(true);
    try {
      const r = await conferirLaudo(coCaso, { decisao, justificativa: texto, laudoRegistradoEm: laudo.registradoEm });
      await aoConferir(r.stCaso);
    } catch (falha) {
      setErro(falha instanceof ErroApi ? falha.message : 'Não foi possível registrar a conferência. Tente de novo.');
      setOcupado(false);
    }
  }

  return (
    <form className="decisao laudo" onSubmit={(e) => void enviar(e)} aria-label="Segunda conferência do laudo">
      <p className="painel-vazio">
        Compare o registro acima com o documento do laudo: número, data, resultado e pessoa.
        {!laudo.arquivo && ' A cópia digitalizada ainda não foi anexada; confira pelo documento original.'}
      </p>
      <fieldset>
        <legend>Segunda conferência</legend>
        <label className="decisao-opcao">
          <input type="radio" name="conferencia-laudo" checked={decisao === 'CONFIRMAR'} onChange={() => setDecisao('CONFIRMAR')} />
          <span><strong>Confirmar o laudo</strong><small>O caso fica resolvido e a pessoa ligada sai da lista de procurados.</small></span>
        </label>
        <label className="decisao-opcao">
          <input type="radio" name="conferencia-laudo" checked={decisao === 'RECUSAR'} onChange={() => setDecisao('RECUSAR')} />
          <span><strong>Recusar</strong><small>O registro fica guardado, com o anexo, e o laudo precisa ser registrado de novo.</small></span>
        </label>
      </fieldset>
      <div className="campo">
        <label htmlFor="justificativa-laudo"><span>Sua justificativa</span></label>
        <textarea
          id="justificativa-laudo" rows={3} maxLength={JUSTIFICATIVA_MAXIMA} value={texto}
          onChange={(e) => setTexto(e.target.value)} aria-describedby="ajuda-justificativa-laudo"
        />
        <small id="ajuda-justificativa-laudo">
          Fica registrada com o seu nome. Mínimo de {JUSTIFICATIVA_MINIMA} caracteres ({tamanho}/{JUSTIFICATIVA_MAXIMA}).
        </small>
      </div>
      {erro && <div className="aviso" role="alert"><strong>{erro}</strong></div>}
      <button type="submit" className="botao" disabled={!pronto || ocupado}>{ocupado ? 'Registrando…' : 'Registrar conferência'}</button>
    </form>
  );
}

function LaudosRecusados({ laudos }: { laudos: LaudoRecusado[] }) {
  return (
    <>
      <h3 className="vinculo-anteriores">Laudos recusados na conferência</h3>
      <ul className="vinculos">
        {laudos.map((l) => (
          <li key={l.conferidoEm}>
            <strong>Laudo <span className="mono">{l.numero}</span> de {formatarData(l.data)}{l.nomeIdentificado ? `: ${l.nomeIdentificado}` : ''}</strong>
            <p><span>Registro</span> {l.registradoPor}</p>
            <p><span>Conferência</span> {l.conferidoPor}, <span className="mono">{formatarCarimbo(l.conferidoEm)}</span>: {l.justificativa}</p>
          </li>
        ))}
      </ul>
    </>
  );
}

/** O documento que vai com o caso. Também é o que aparece impresso, e só ele. */
function Guia({ dados }: { dados: CasoEmPericia }) {
  const { caso, encaminhamento, pericia } = dados;
  const emissor = obterSessao()?.noUsuario ?? '';
  return (
    <article className="painel guia" aria-labelledby="titulo-guia">
      <header className="guia-cabecalho">
        <div>
          <strong>SAMU 192 Salvador · Central de Regulação</strong>
          <span>IdentificaSUS: pessoa não identificada</span>
        </div>
        <span className="mono">{caso.coCaso}</span>
      </header>
      <h2 id="titulo-guia">Guia de encaminhamento à perícia</h2>

      <h3>Ocorrência</h3>
      <dl className="ficha">
        <div><dt>Base</dt><dd>{caso.noBase}</dd></div>
        <div><dt>Data e hora</dt><dd className="mono">{formatarOcorrencia(caso.dtOcorrencia, caso.hrOcorrencia)}</dd></div>
        <div><dt>Ocorrência SAMU</dt><dd className="mono">{caso.coOcorrenciaSamu ?? '—'}</dd></div>
        <div><dt>Completude</dt><dd>{caso.qtCompletude}%</dd></div>
        <div className="ficha-larga"><dt>Local</dt><dd>{caso.dsLocal ?? 'Não informado'}</dd></div>
        <div className="ficha-larga"><dt>Destino</dt><dd>{caso.dsDestino ?? 'Não informado'}</dd></div>
      </dl>

      <h3>Encaminhamento</h3>
      <dl className="ficha">
        <div><dt>Decidido por</dt><dd>{encaminhamento?.por ?? '—'}</dd></div>
        <div><dt>Em</dt><dd className="mono">{encaminhamento ? formatarCarimbo(encaminhamento.em) : '—'}</dd></div>
        <div className="ficha-larga"><dt>Motivo</dt><dd>{encaminhamento?.motivo ?? '—'}</dd></div>
        <div className="ficha-larga"><dt>Unidade</dt><dd>{pericia?.unidade ?? '________________________________'}</dd></div>
        <div><dt>Protocolo</dt><dd className="mono">{pericia?.protocolo ?? '______________'}</dd></div>
        <div><dt>Data do envio</dt><dd>{pericia ? formatarData(pericia.dataEnvio) : '____/____/______'}</dd></div>
      </dl>

      <h3>Atributos registrados em campo</h3>
      {caso.atributos.length === 0 ? (
        <p>A equipe não registrou atributos neste caso.</p>
      ) : (
        <table className="tabela">
          <thead><tr><th>Grupo</th><th>Atributo</th><th>Valor</th><th>Procedência</th></tr></thead>
          <tbody>
            {caso.atributos.map((a) => (
              <tr key={a.coAtributo}>
                <td>{a.noGrupo}</td><td>{a.noAtributo}</td><td><strong>{a.valor ?? '—'}</strong></td><td>{a.dsProcedencia}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      <p className="guia-nota">
        As fotografias do caso ficam no IdentificaSUS e são cedidas à perícia mediante solicitação à Central de
        Regulação, com o código acima.
      </p>

      <footer className="guia-assinaturas">
        <div><span>Emitida por</span>{emissor}</div>
        <div><span>Recebida por (unidade pericial)</span>&nbsp;</div>
      </footer>
    </article>
  );
}

function tamanhoLegivel(bytes: number): string {
  return bytes >= 1024 * 1024 ? `${(bytes / (1024 * 1024)).toFixed(1).replace('.', ',')} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

const NOME_DO_TIPO: Record<string, string> = { 'application/pdf': 'PDF', 'image/jpeg': 'JPG', 'image/png': 'PNG' };

/**
 * Laudo digitalizado (cópia do documento já registrado). Um arquivo, sem
 * troca: é documento de registro.
 */
function AnexarLaudo({ coCaso, aoAnexar }: { coCaso: string; aoAnexar: () => Promise<void> }) {
  const [arquivo, setArquivo] = useState<File | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);

  function escolher(f: File | null) {
    setArquivo(f);
    setErro(f ? problemaNoArquivo(f) : null);
  }

  async function enviar(e: React.FormEvent) {
    e.preventDefault();
    if (!arquivo || problemaNoArquivo(arquivo)) return;
    setOcupado(true);
    setErro(null);
    try {
      await anexarLaudo(coCaso, arquivo);
      await aoAnexar();
    } catch (falha) {
      setErro(falha instanceof ErroApi ? falha.message : 'Não foi possível enviar o arquivo. Confira a conexão e tente de novo.');
    } finally {
      setOcupado(false);
    }
  }

  return (
    <form className="decisao" onSubmit={(e) => void enviar(e)} aria-label="Anexar laudo digitalizado">
      <label className="campo"><span>Laudo digitalizado (PDF, JPG ou PNG, até 20 MB)</span>
        <input type="file" accept="application/pdf,image/jpeg,image/png" onChange={(e) => escolher(e.target.files?.[0] ?? null)} />
      </label>
      <p className="dica">Depois de anexado, o arquivo não pode ser trocado. Confira se é o laudo deste caso.</p>
      {erro && <div className="aviso" role="alert"><strong>{erro}</strong></div>}
      <button type="submit" className="botao" disabled={!arquivo || problemaNoArquivo(arquivo) !== null || ocupado}>
        {ocupado ? 'Enviando…' : 'Anexar laudo'}
      </button>
    </form>
  );
}

function LaudoAnexado({ coCaso, arquivo }: { coCaso: string; arquivo: ArquivoDoLaudo }) {
  const [erro, setErro] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);

  async function ver() {
    setOcupado(true);
    setErro(null);
    // Aberta antes do await: navegador bloqueia janela aberta depois dele.
    const janela = window.open('', '_blank');
    try {
      const { url } = await abrirLaudo(coCaso);
      if (janela) {
        janela.opener = null;
        janela.location.href = url;
      } else {
        window.location.assign(url);
      }
    } catch (falha) {
      janela?.close();
      setErro(falha instanceof ErroApi ? falha.message : 'Não foi possível abrir o laudo.');
    } finally {
      setOcupado(false);
    }
  }

  return (
    <div className="laudo-anexado">
      <p>
        Laudo digitalizado ({NOME_DO_TIPO[arquivo.tipo] ?? arquivo.tipo}, {tamanhoLegivel(arquivo.tamanho)}),
        anexado por {arquivo.anexadoPor} em {formatarCarimbo(arquivo.anexadoEm)}.
      </p>
      <button type="button" className="botao-secundario" onClick={() => void ver()} disabled={ocupado}>
        {ocupado ? 'Abrindo…' : 'Abrir laudo'}
      </button>
      {erro && <div className="aviso" role="alert"><strong>{erro}</strong></div>}
    </div>
  );
}
