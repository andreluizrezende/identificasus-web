import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Moldura } from '@/componentes/Moldura';
import { cnsValido, cpfValido, formatarCns, formatarCpf, soDigitos } from '@/dominio/documentos';
import { formatarData } from '@/dominio/datas';
import {
  ErroApi, RACAS_CORES, SEXOS, SITUACOES, TIPAGENS,
  alterarDesaparecido, buscarDesaparecidos, cadastrarDesaparecido, rotuloDe,
} from '@/servicos/desaparecidos';
import type { DadosDoDesaparecido, Desaparecido, Situacao } from '@/servicos/desaparecidos';
import { esquecerSessao } from '@/servicos/sessao';

type Carga =
  | { tipo: 'carregando' }
  | { tipo: 'pronto'; lista: Desaparecido[] }
  | { tipo: 'erro'; mensagem: string };

/**
 * Desaparecidos cadastrados pela central (US-29): a fonte de candidatos da
 * comparação. Familiar que liga, boletim de ocorrência: quem atende registra
 * aqui, com a fonte e um contato.
 *
 * (!) SÓ "PROCURADO" ENTRA NA COMPARAÇÃO. Quem foi encontrado sai como
 *     "localizado"; cadastro errado ou desistência, "encerrado". Nada se
 *     apaga, e dá para voltar a procurar.
 *
 * (!) TUDO NA TRILHA. Abrir esta lista, cadastrar e alterar ficam registrados
 *     no servidor, sem nome nem contato.
 */
export function Desaparecidos() {
  const navegar = useNavigate();
  const [carga, setCarga] = useState<Carga>({ tipo: 'carregando' });
  const [aviso, setAviso] = useState<string | null>(null);
  const [editando, setEditando] = useState<string | null>(null);

  const carregar = useCallback(async () => {
    try {
      setCarga({ tipo: 'pronto', lista: await buscarDesaparecidos() });
    } catch (erro) {
      if (erro instanceof ErroApi && erro.status === 401) {
        esquecerSessao();
        navegar('/entrar', { replace: true, state: { de: '/desaparecidos' } });
        return;
      }
      setCarga({ tipo: 'erro', mensagem: erro instanceof ErroApi ? erro.message : 'Não foi possível carregar os desaparecidos.' });
    }
  }, [navegar]);

  useEffect(() => { void carregar(); }, [carregar]);

  async function mudarSituacao(d: Desaparecido, situacao: Situacao): Promise<void> {
    setAviso(null);
    try {
      await alterarDesaparecido(d.codigo, { situacao });
      setAviso(`${d.nome}: ${rotuloDe(SITUACOES, situacao).toLowerCase()}.`);
      await carregar();
    } catch (erro) {
      setAviso(erro instanceof ErroApi ? erro.message : 'Não foi possível mudar a situação.');
    }
  }

  const procurados = carga.tipo === 'pronto' ? carga.lista.filter((d) => d.situacao === 'PROCURADO').length : 0;

  return (
    <Moldura>
      <div className="titulo">
        <h1>Desaparecidos</h1>
        {carga.tipo === 'pronto' && <span className="titulo-contagem">{procurados} procurados</span>}
      </div>
      <p className="subtitulo">
        Pessoas procuradas, cadastradas pela central. São os candidatos com que cada caso da fila é comparado.
      </p>

      {aviso && <div className="aviso-ok" role="status"><strong>{aviso}</strong></div>}

      {carga.tipo === 'pronto' && editando === null && (
        <FormularioDesaparecido
          titulo="Cadastrar desaparecido"
          rotuloDoBotao="Cadastrar"
          aoEnviar={async (dados) => {
            const { codigo } = await cadastrarDesaparecido(dados);
            setAviso(`${dados.nome} cadastrado como ${codigo}. Já entra na comparação dos casos.`);
            await carregar();
          }}
        />
      )}

      {carga.tipo === 'carregando' && <div className="vazio" role="status">Carregando…</div>}
      {carga.tipo === 'erro' && <div className="aviso" role="alert"><strong>{carga.mensagem}</strong></div>}

      {carga.tipo === 'pronto' && carga.lista.length === 0 && (
        <div className="vazio">Nenhum desaparecido cadastrado ainda.</div>
      )}

      {carga.tipo === 'pronto' && carga.lista.length > 0 && (
        <table className="tabela">
          <thead>
            <tr><th>Pessoa</th><th>Desaparecimento</th><th>Características</th><th>Contato</th><th>Situação</th><th>Ações</th></tr>
          </thead>
          <tbody>
            {carga.lista.map((d) => (editando === d.codigo ? (
              <tr key={d.codigo}>
                <td colSpan={6}>
                  <FormularioDesaparecido
                    titulo={`Corrigir ${d.codigo}`}
                    rotuloDoBotao="Salvar"
                    inicial={d}
                    aoCancelar={() => setEditando(null)}
                    aoEnviar={async (dados) => {
                      await alterarDesaparecido(d.codigo, dados);
                      setEditando(null);
                      setAviso(`Cadastro de ${dados.nome} corrigido.`);
                      await carregar();
                    }}
                  />
                </td>
              </tr>
            ) : (
              <tr key={d.codigo} className={d.situacao === 'PROCURADO' ? undefined : 'linha-inativa'}>
                <td>
                  <strong>{d.nome}</strong>
                  <small className="celula-nota mono">{d.codigo}</small>
                  <small className="celula-nota">
                    {d.cpf ? `CPF ${formatarCpf(d.cpf)}` : d.cns ? `CNS ${formatarCns(d.cns)}` : 'Sem CPF nem CNS: não vai para a RNDS'}
                  </small>
                </td>
                <td>
                  {formatarData(d.dataDesaparecimento)}
                  {d.localDesaparecimento && <small className="celula-nota">{d.localDesaparecimento}</small>}
                </td>
                <td>{caracteristicas(d)}</td>
                <td>
                  {d.contato}
                  {d.telefone && <small className="celula-nota mono">{d.telefone}</small>}
                  <small className="celula-nota">{d.fonte}</small>
                </td>
                <td>{rotuloDe(SITUACOES, d.situacao)}</td>
                <td className="celula-acoes">
                  <button type="button" className="botao-secundario" onClick={() => { setEditando(d.codigo); setAviso(null); }}>
                    Corrigir
                  </button>
                  {d.situacao === 'PROCURADO' ? (
                    <>
                      <button type="button" className="botao-secundario" onClick={() => void mudarSituacao(d, 'LOCALIZADO')}>
                        Localizado
                      </button>
                      <button type="button" className="botao-secundario" onClick={() => void mudarSituacao(d, 'ENCERRADO')}>
                        Encerrar
                      </button>
                    </>
                  ) : (
                    <button type="button" className="botao-secundario" onClick={() => void mudarSituacao(d, 'PROCURADO')}>
                      Voltar a procurar
                    </button>
                  )}
                </td>
              </tr>
            )))}
          </tbody>
        </table>
      )}
    </Moldura>
  );
}

function caracteristicas(d: Desaparecido): string {
  const partes = [
    d.sexo && rotuloDe(SEXOS, d.sexo),
    d.dataNascimento ? `nasc. ${formatarData(d.dataNascimento)}` : d.idade !== null ? `${d.idade} anos ao desaparecer` : null,
    d.racaCor && rotuloDe(RACAS_CORES, d.racaCor),
    d.estaturaCm !== null && `${d.estaturaCm} cm`,
    d.tipagem && `tipo ${d.tipagem}`,
  ].filter(Boolean);
  return partes.length > 0 ? partes.join(' · ') : '—';
}

/** Campos do formulário: tudo texto, como o input devolve. */
interface Campos {
  nome: string; cpf: string; cns: string; dataNascimento: string; idade: string; sexo: string; racaCor: string;
  estaturaCm: string; tipagem: string; marcas: string; vestuario: string;
  dataDesaparecimento: string; localDesaparecimento: string; fonte: string; contato: string; telefone: string;
}

function camposDe(d?: Desaparecido): Campos {
  return {
    nome: d?.nome ?? '', cpf: d?.cpf ? formatarCpf(d.cpf) : '', cns: d?.cns ? formatarCns(d.cns) : '',
    dataNascimento: d?.dataNascimento ?? '', idade: d?.idade?.toString() ?? '',
    sexo: d?.sexo ?? '', racaCor: d?.racaCor ?? '', estaturaCm: d?.estaturaCm?.toString() ?? '',
    tipagem: d?.tipagem ?? '', marcas: d?.marcas ?? '', vestuario: d?.vestuario ?? '',
    dataDesaparecimento: d?.dataDesaparecimento ?? '', localDesaparecimento: d?.localDesaparecimento ?? '',
    fonte: d?.fonte ?? '', contato: d?.contato ?? '', telefone: d?.telefone ?? '',
  };
}

const textoOuNulo = (v: string): string | null => v.trim() || null;
const numeroOuNulo = (v: string): number | null => (v.trim() === '' ? null : Number(v));

function dadosDoFormulario(c: Campos): DadosDoDesaparecido {
  return {
    nome: c.nome.trim(),
    cpf: soDigitos(c.cpf) || null,
    cns: soDigitos(c.cns) || null,
    dataNascimento: textoOuNulo(c.dataNascimento),
    // Com o nascimento, a idade sai dele: as duas juntas poderiam discordar.
    idade: c.dataNascimento ? null : numeroOuNulo(c.idade),
    sexo: textoOuNulo(c.sexo),
    racaCor: textoOuNulo(c.racaCor),
    estaturaCm: numeroOuNulo(c.estaturaCm),
    tipagem: textoOuNulo(c.tipagem),
    marcas: textoOuNulo(c.marcas),
    vestuario: textoOuNulo(c.vestuario),
    dataDesaparecimento: c.dataDesaparecimento,
    localDesaparecimento: textoOuNulo(c.localDesaparecimento),
    fonte: c.fonte.trim(),
    contato: c.contato.trim(),
    telefone: textoOuNulo(c.telefone),
  };
}

function FormularioDesaparecido({ titulo, rotuloDoBotao, inicial, aoEnviar, aoCancelar }: {
  titulo: string;
  rotuloDoBotao: string;
  inicial?: Desaparecido;
  aoEnviar: (dados: DadosDoDesaparecido) => Promise<void>;
  aoCancelar?: () => void;
}) {
  const [c, setC] = useState<Campos>(() => camposDe(inicial));
  const [erro, setErro] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const hoje = new Date().toISOString().slice(0, 10);
  const muda = (k: keyof Campos) => (e: { target: { value: string } }) => setC((a) => ({ ...a, [k]: e.target.value }));

  async function enviar(e: React.FormEvent): Promise<void> {
    e.preventDefault();
    if (soDigitos(c.cpf) && !cpfValido(c.cpf)) {
      setErro('CPF inválido: confira os dígitos.');
      return;
    }
    if (soDigitos(c.cns) && !cnsValido(c.cns)) {
      setErro('CNS inválido: confira os 15 dígitos.');
      return;
    }
    setErro(null);
    setOcupado(true);
    try {
      await aoEnviar(dadosDoFormulario(c));
      if (!inicial) setC(camposDe());
    } catch (falha) {
      setErro(falha instanceof ErroApi && falha.status === 400 && !falha.campo
        ? 'Confira os campos: datas não podem estar no futuro, e a estatura vai em centímetros (40 a 250).'
        : falha instanceof ErroApi ? falha.message : 'Não foi possível salvar.');
    } finally {
      setOcupado(false);
    }
  }

  return (
    <form className="painel formulario" onSubmit={(e) => void enviar(e)} aria-label={titulo}>
      <h2>{titulo}</h2>
      <div className="formulario-grade">
        <label className="campo"><span>Nome</span>
          <input required minLength={3} maxLength={120} value={c.nome} onChange={muda('nome')} />
        </label>
        <label className="campo"><span>CPF (opcional)</span>
          <input inputMode="numeric" maxLength={14} value={c.cpf} onChange={muda('cpf')} className="mono" placeholder="000.000.000-00" />
        </label>
        <label className="campo"><span>CNS (opcional)</span>
          <input inputMode="numeric" maxLength={18} value={c.cns} onChange={muda('cns')} className="mono" />
        </label>
        <label className="campo"><span>Desapareceu em</span>
          <input required type="date" max={hoje} value={c.dataDesaparecimento} onChange={muda('dataDesaparecimento')} />
        </label>
        <label className="campo"><span>Onde (opcional)</span>
          <input maxLength={200} value={c.localDesaparecimento} onChange={muda('localDesaparecimento')} placeholder="bairro, referência" />
        </label>
        <label className="campo"><span>Nascimento (opcional)</span>
          <input type="date" max={hoje} value={c.dataNascimento} onChange={muda('dataNascimento')} />
        </label>
        <label className="campo"><span>Idade ao desaparecer, sem nascimento</span>
          <input
            type="number" min={0} max={120} value={c.idade} onChange={muda('idade')}
            disabled={c.dataNascimento !== ''}
          />
        </label>
        <label className="campo"><span>Sexo</span>
          <select value={c.sexo} onChange={muda('sexo')}>
            <option value="">Não informado</option>
            {SEXOS.map((s) => <option key={s.valor} value={s.valor}>{s.rotulo}</option>)}
          </select>
        </label>
        <label className="campo"><span>Raça/cor</span>
          <select value={c.racaCor} onChange={muda('racaCor')}>
            <option value="">Não informada</option>
            {RACAS_CORES.map((r) => <option key={r.valor} value={r.valor}>{r.rotulo}</option>)}
          </select>
        </label>
        <label className="campo"><span>Estatura em cm</span>
          <input type="number" min={40} max={250} value={c.estaturaCm} onChange={muda('estaturaCm')} placeholder="ex.: 172" />
        </label>
        <label className="campo"><span>Tipagem sanguínea</span>
          <select value={c.tipagem} onChange={muda('tipagem')}>
            <option value="">Não informada</option>
            {TIPAGENS.map((t) => <option key={t} value={t}>Tipo {t}</option>)}
          </select>
        </label>
        <label className="campo"><span>Marcas (tatuagens, cicatrizes)</span>
          <input maxLength={500} value={c.marcas} onChange={muda('marcas')} />
        </label>
        <label className="campo"><span>Roupa ao desaparecer</span>
          <input maxLength={300} value={c.vestuario} onChange={muda('vestuario')} />
        </label>
        <label className="campo"><span>Fonte</span>
          <input required minLength={3} maxLength={200} value={c.fonte} onChange={muda('fonte')} placeholder="ex.: ligação da filha, BO 123/2026" />
        </label>
        <label className="campo"><span>Contato</span>
          <input required minLength={3} maxLength={120} value={c.contato} onChange={muda('contato')} placeholder="quem avisar" />
        </label>
        <label className="campo"><span>Telefone do contato</span>
          <input type="tel" maxLength={20} value={c.telefone} onChange={muda('telefone')} className="mono" />
        </label>
      </div>
      {erro && <div className="aviso" role="alert"><strong>{erro}</strong></div>}
      <div className="formulario-acoes">
        <button type="submit" className="botao" disabled={ocupado}>{ocupado ? 'Salvando…' : rotuloDoBotao}</button>
        {aoCancelar && <button type="button" className="botao-secundario" onClick={aoCancelar}>Cancelar</button>}
      </div>
    </form>
  );
}
