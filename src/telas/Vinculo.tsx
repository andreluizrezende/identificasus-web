import { useState } from 'react';
import { Link } from 'react-router-dom';
import { formatarCarimbo } from '@/dominio/datas';
import {
  ErroApi, JUSTIFICATIVA_MAXIMA, JUSTIFICATIVA_MINIMA, conferirVinculo,
} from '@/servicos/vinculo';
import type { DecisaoDaConferencia, VinculoDecidido, VinculoPendente } from '@/servicos/vinculo';
import { CabecalhoDoCandidato, LadoALado } from './Candidatos';

/**
 * Vínculo proposto e segunda conferência (US-30).
 *
 * (!) QUEM PROPÔS NÃO CONFERE. A tela mostra a quem propôs que o caso espera
 *     outra pessoa, e o servidor recusa a conferência dela de qualquer jeito.
 *
 * (!) ÀS CEGAS. Quem confere vê o caso e o candidato lado a lado, mas não a
 *     justificativa de quem propôs: o servidor nem a manda. Depois de
 *     decidida, a proposta aparece com as duas justificativas.
 */
export function PainelDoVinculo({ coCaso, pendente, anteriores, aoConferir }: {
  coCaso: string;
  pendente: VinculoPendente | null;
  anteriores: VinculoDecidido[];
  aoConferir: (stCaso: string) => void;
}) {
  if (!pendente && anteriores.length === 0) return null;
  return (
    <section className="painel" aria-labelledby="titulo-vinculo">
      <h2 id="titulo-vinculo">Vínculo</h2>
      {pendente && (pendente.propostoPorMim
        ? <PropostaMinha pendente={pendente} />
        : <SegundaConferencia coCaso={coCaso} pendente={pendente} aoConferir={aoConferir} />)}
      {anteriores.length > 0 && <Anteriores anteriores={anteriores} />}
    </section>
  );
}

function PropostaMinha({ pendente: p }: { pendente: VinculoPendente }) {
  return (
    <>
      <div className="aviso-ok" role="status">
        <strong>Você propôs o vínculo com {p.candidato.nome}. Falta a segunda conferência.</strong>
        Outra pessoa da central precisa conferir; você não pode conferir a sua própria proposta.
      </div>
      <p className="vinculo-justificativa">
        <span>Sua justificativa</span> {p.justificativa}
      </p>
      <div className="candidato candidato-fixo">
        <div className="candidato-linha"><CabecalhoDoCandidato candidato={p.candidato} /></div>
        <div className="candidato-corpo"><LadoALado candidato={p.candidato} /></div>
      </div>
    </>
  );
}

const DECISOES: { valor: DecisaoDaConferencia; rotulo: string; ajuda: string }[] = [
  { valor: 'CONFIRMAR', rotulo: 'Confirmar o vínculo', ajuda: 'O caso fica resolvido e a pessoa sai da lista de procurados.' },
  { valor: 'RECUSAR', rotulo: 'Recusar', ajuda: 'O caso volta para a fila, e alguém pode propor de novo.' },
];

type Envio = { tipo: 'editando'; erro: string | null } | { tipo: 'enviando' } | { tipo: 'confirmado' };

function SegundaConferencia({ coCaso, pendente: p, aoConferir }: {
  coCaso: string; pendente: VinculoPendente; aoConferir: (stCaso: string) => void;
}) {
  const [decisao, setDecisao] = useState<DecisaoDaConferencia | null>(null);
  const [texto, setTexto] = useState('');
  const [envio, setEnvio] = useState<Envio>({ tipo: 'editando', erro: null });
  const tamanho = texto.trim().length;
  const pronto = decisao !== null && tamanho >= JUSTIFICATIVA_MINIMA && tamanho <= JUSTIFICATIVA_MAXIMA;

  async function enviar(e: React.FormEvent): Promise<void> {
    e.preventDefault();
    if (!pronto || decisao === null) return;
    setEnvio({ tipo: 'enviando' });
    try {
      const r = await conferirVinculo(coCaso, decisao, texto);
      if (r.stCaso === 'RESOLVIDO') setEnvio({ tipo: 'confirmado' });
      aoConferir(r.stCaso);
    } catch (falha) {
      let mensagem = 'Não foi possível registrar a conferência. Tente de novo.';
      if (falha instanceof ErroApi && falha.status === 403) mensagem = 'Quem propôs o vínculo não pode conferi-lo.';
      else if (falha instanceof ErroApi && falha.status === 404) mensagem = 'Este vínculo já foi conferido por outra pessoa.';
      else if (falha instanceof ErroApi) mensagem = falha.message;
      setEnvio({ tipo: 'editando', erro: mensagem });
    }
  }

  if (envio.tipo === 'confirmado') {
    return (
      <>
        <div className="aviso-ok" role="status">
          <strong>Vínculo confirmado: caso resolvido.</strong>
          {p.candidato.nome} saiu da lista de procurados. A família pode ser avisada pelo contato do cadastro.
        </div>
        <Link to="/fila" className="botao-secundario">Voltar à fila</Link>
      </>
    );
  }

  return (
    <>
      <p className="painel-vazio">
        {p.propostoPor} propôs vincular este caso a <strong>{p.candidato.nome}</strong> em{' '}
        <span className="mono">{formatarCarimbo(p.propostoEm)}</span>. Confira por conta própria: a justificativa
        de quem propôs fica oculta até você decidir.
      </p>
      <div className="candidato candidato-fixo">
        <div className="candidato-linha"><CabecalhoDoCandidato candidato={p.candidato} /></div>
        <div className="candidato-corpo"><LadoALado candidato={p.candidato} /></div>
      </div>
      <form className="decisao" onSubmit={(e) => void enviar(e)} aria-label="Segunda conferência">
        <fieldset>
          <legend>Segunda conferência</legend>
          {DECISOES.map((d) => (
            <label key={d.valor} className="decisao-opcao">
              <input
                type="radio" name="conferencia" value={d.valor}
                checked={decisao === d.valor} onChange={() => setDecisao(d.valor)}
              />
              <span><strong>{d.rotulo}</strong><small>{d.ajuda}</small></span>
            </label>
          ))}
        </fieldset>
        <div className="campo">
          <label htmlFor="justificativa-conferencia"><span>Sua justificativa</span></label>
          <textarea
            id="justificativa-conferencia" rows={3} maxLength={JUSTIFICATIVA_MAXIMA} value={texto}
            onChange={(e) => setTexto(e.target.value)} aria-describedby="ajuda-conferencia"
          />
          <small id="ajuda-conferencia">
            Fica registrada com o seu nome, ao lado da de quem propôs. Mínimo de {JUSTIFICATIVA_MINIMA} caracteres ({tamanho}/{JUSTIFICATIVA_MAXIMA}).
          </small>
        </div>
        {envio.tipo === 'editando' && envio.erro && <div className="aviso" role="alert"><strong>{envio.erro}</strong></div>}
        <button type="submit" className="botao" disabled={!pronto || envio.tipo === 'enviando'}>
          {envio.tipo === 'enviando' ? 'Registrando…' : 'Registrar conferência'}
        </button>
      </form>
    </>
  );
}

function Anteriores({ anteriores }: { anteriores: VinculoDecidido[] }) {
  return (
    <>
      <h3 className="vinculo-anteriores">Propostas já conferidas</h3>
      <ul className="vinculos">
        {anteriores.map((v) => (
          <li key={`${v.codigoDesaparecido}-${v.propostoEm}`}>
            <strong>
              {v.nomeDesaparecido} <span className="mono">{v.codigoDesaparecido}</span>:{' '}
              <span className={v.situacao === 'CONFIRMADO' ? 'resultado resultado-compativel' : 'resultado resultado-incompativel'}>
                {v.situacao === 'CONFIRMADO' ? 'confirmado' : 'recusado'}
              </span>
            </strong>
            <p><span>Proposta</span> {v.propostoPor}, <span className="mono">{formatarCarimbo(v.propostoEm)}</span>: {v.justificativaProposta}</p>
            <p><span>Conferência</span> {v.conferidoPor}, <span className="mono">{formatarCarimbo(v.conferidoEm)}</span>: {v.justificativaConferencia}</p>
          </li>
        ))}
      </ul>
    </>
  );
}
