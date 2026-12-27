import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type * as Servico from '@/servicos/vinculo';
import { PainelDoVinculo } from './Vinculo';

// Dublê comum, e não vi.fn com promessa rejeitada (ver Caso.test.tsx).
const chamadas = vi.fn<(coCaso: string, decisao: string, justificativa: string) => void>();
let resposta: Servico.EstadoDoCaso | Error = { coCaso: 'NN-2026-ABCDEFGH', stCaso: 'RESOLVIDO' };
const retiradas = vi.fn<(coCaso: string, justificativa: string) => void>();
let respostaDaRetirada: Servico.EstadoDoCaso | Error = { coCaso: 'NN-2026-ABCDEFGH', stCaso: 'ANALISE' };
vi.mock('@/servicos/vinculo', async (original) => ({
  ...(await original<typeof Servico>()),
  retirarVinculo: async (coCaso: string, justificativa: string) => {
    retiradas(coCaso, justificativa);
    if (respostaDaRetirada instanceof Error) throw respostaDaRetirada;
    return respostaDaRetirada;
  },
  conferirVinculo: async (coCaso: string, decisao: string, justificativa: string) => {
    chamadas(coCaso, decisao, justificativa);
    if (resposta instanceof Error) throw resposta;
    return resposta;
  },
}));

const { ErroApi } = await import('@/servicos/vinculo');

const PENDENTE: Servico.VinculoPendente = {
  propostoPor: 'Ana', propostoEm: '2026-10-02 13:00:00.000000', propostoPorMim: false, justificativa: null,
  candidato: {
    codigo: 'DES-2026-MARIA1', nome: 'Maria da Silva', dataDesaparecimento: '2026-09-01', localDesaparecimento: null,
    idadeNaOcorrencia: 30, fonte: 'Ligação da filha', contato: 'Joana', telefone: '71999990000', escore: 90,
    itens: [{ coAtributo: 'SEXO_APARENTE', noAtributo: 'Sexo aparente', valorCaso: 'Feminino', coProcedenciaCaso: 'OBSERVADO', valorCandidato: 'Feminino', resultado: 'COMPATIVEL', peso: 3 }],
  },
};
const RECUSADO: Servico.VinculoDecidido = {
  codigoDesaparecido: 'DES-2026-JOSE22', nomeDesaparecido: 'José Santos', situacao: 'RECUSADO',
  propostoPor: 'Ana', propostoEm: '2026-10-01 13:00:00.000000', justificativaProposta: 'Idade e altura batem.',
  conferidoPor: 'Bruno', conferidoEm: '2026-10-01 15:00:00.000000', justificativaConferencia: 'Sexo diferente no cadastro.',
};

const aoConferir = vi.fn();

function abrir(pendente: Servico.VinculoPendente | null, anteriores: Servico.VinculoDecidido[] = []) {
  return render(
    <MemoryRouter>
      <PainelDoVinculo coCaso="NN-2026-ABCDEFGH" pendente={pendente} anteriores={anteriores} aoConferir={aoConferir} />
    </MemoryRouter>,
  );
}

async function conferir(decisao: RegExp, justificativa: string) {
  const usuario = userEvent.setup();
  const form = screen.getByRole('form', { name: 'Segunda conferência' });
  await usuario.click(within(form).getByRole('radio', { name: decisao }));
  await usuario.type(within(form).getByLabelText('Sua justificativa'), justificativa);
  await usuario.click(within(form).getByRole('button', { name: 'Registrar conferência' }));
}

describe('painel do vínculo', () => {
  beforeEach(() => {
    chamadas.mockReset();
    aoConferir.mockReset();
    resposta = { coCaso: 'NN-2026-ABCDEFGH', stCaso: 'RESOLVIDO' };
    retiradas.mockReset();
    respostaDaRetirada = { coCaso: 'NN-2026-ABCDEFGH', stCaso: 'ANALISE' };
  });

  it('sem proposta nem histórico: não aparece', () => {
    const { container } = abrir(null);
    expect(container).toBeEmptyDOMElement();
  });

  it('(!) às cegas: quem confere vê o candidato lado a lado, e não a justificativa de quem propôs', () => {
    abrir(PENDENTE);
    expect(screen.getByText(/Ana propôs vincular este caso a/)).toBeInTheDocument();
    expect(screen.getByText(/a justificativa de quem propôs fica oculta/)).toBeInTheDocument();
    expect(screen.getByRole('table')).toHaveTextContent('Compatível');
    // O parágrafo com a justificativa de quem propôs só existe para quem propôs.
    expect(document.querySelector('.vinculo-justificativa')).toBeNull();
  });

  it('confirmar: resolve o caso e avisa', async () => {
    abrir(PENDENTE);
    await conferir(/Confirmar o vínculo/, 'Fotos e tatuagem conferem.');
    expect(chamadas).toHaveBeenCalledWith('NN-2026-ABCDEFGH', 'CONFIRMAR', 'Fotos e tatuagem conferem.');
    expect(await screen.findByRole('status')).toHaveTextContent('Vínculo confirmado: caso resolvido.');
    expect(aoConferir).toHaveBeenCalledWith('RESOLVIDO');
    expect(screen.getByRole('link', { name: 'Voltar à fila' })).toBeInTheDocument();
  });

  it('recusar: devolve o caso à fila', async () => {
    resposta = { coCaso: 'NN-2026-ABCDEFGH', stCaso: 'ANALISE' };
    abrir(PENDENTE);
    await conferir(/Recusar/, 'Estatura muito diferente.');
    expect(chamadas).toHaveBeenCalledWith('NN-2026-ABCDEFGH', 'RECUSAR', 'Estatura muito diferente.');
    expect(aoConferir).toHaveBeenCalledWith('ANALISE');
  });

  it('o botão só libera com decisão e justificativa de 10 caracteres', async () => {
    const usuario = userEvent.setup();
    abrir(PENDENTE);
    const botao = screen.getByRole('button', { name: 'Registrar conferência' });
    expect(botao).toBeDisabled();
    await usuario.click(screen.getByRole('radio', { name: /Recusar/ }));
    await usuario.type(screen.getByLabelText('Sua justificativa'), 'curta');
    expect(botao).toBeDisabled();
  });

  it.each([
    [403, 'Quem propôs o vínculo não pode conferi-lo.'],
    [404, 'Este vínculo já foi conferido por outra pessoa.'],
  ])('servidor responde %i: mensagem clara, nada muda', async (status, texto) => {
    resposta = new ErroApi(status, 'x');
    abrir(PENDENTE);
    await conferir(/Confirmar o vínculo/, 'Fotos e tatuagem conferem.');
    expect(await screen.findByRole('alert')).toHaveTextContent(texto);
    expect(aoConferir).not.toHaveBeenCalled();
  });

  it('quem propôs vê a própria justificativa, espera outra pessoa e não tem como conferir', () => {
    abrir({ ...PENDENTE, propostoPorMim: true, justificativa: 'Tatuagem de borboleta igual à do cadastro.' });
    expect(screen.getByRole('status')).toHaveTextContent('Falta a segunda conferência');
    expect(screen.getByText(/Tatuagem de borboleta igual/)).toBeInTheDocument();
    expect(screen.queryByRole('form', { name: 'Segunda conferência' })).not.toBeInTheDocument();
  });

  it('(!) quem propôs retira, com justificativa, e o caso volta para a fila', async () => {
    const usuario = userEvent.setup();
    abrir({ ...PENDENTE, propostoPorMim: true, justificativa: 'Tatuagem bate.' });
    await usuario.click(screen.getByRole('button', { name: 'Retirar proposta' }));
    const form = screen.getByRole('form', { name: 'Retirar proposta' });
    const botao = within(form).getByRole('button', { name: 'Confirmar retirada' });
    expect(botao).toBeDisabled();
    await usuario.type(within(form).getByLabelText('Por que retirar'), 'Escolhi o cadastro errado.');
    await usuario.click(botao);
    expect(retiradas).toHaveBeenCalledWith('NN-2026-ABCDEFGH', 'Escolhi o cadastro errado.');
    expect(aoConferir).toHaveBeenCalledWith('ANALISE');
  });

  it('retirada que chegou tarde (já conferida): avisa, e "Manter a proposta" fecha o formulário', async () => {
    respostaDaRetirada = new ErroApi(404, 'x');
    const usuario = userEvent.setup();
    abrir({ ...PENDENTE, propostoPorMim: true, justificativa: 'Tatuagem bate.' });
    await usuario.click(screen.getByRole('button', { name: 'Retirar proposta' }));
    const form = screen.getByRole('form', { name: 'Retirar proposta' });
    await usuario.type(within(form).getByLabelText('Por que retirar'), 'Escolhi o cadastro errado.');
    await usuario.click(within(form).getByRole('button', { name: 'Confirmar retirada' }));
    expect(await within(form).findByRole('alert')).toHaveTextContent('já foi conferida por outra pessoa');
    expect(aoConferir).not.toHaveBeenCalled();
    await usuario.click(within(form).getByRole('button', { name: 'Manter a proposta' }));
    expect(screen.queryByRole('form', { name: 'Retirar proposta' })).not.toBeInTheDocument();
  });

  it('quem não propôs não tem como retirar', () => {
    abrir(PENDENTE);
    expect(screen.queryByRole('button', { name: 'Retirar proposta' })).not.toBeInTheDocument();
  });

  it('proposta retirada aparece entre as anteriores, com a justificativa da retirada', () => {
    abrir(null, [{ ...RECUSADO, situacao: 'RETIRADO', conferidoPor: 'Ana', justificativaConferencia: 'Escolhi o cadastro errado.' }]);
    const item = screen.getByRole('listitem');
    expect(item).toHaveTextContent('retirado por quem propôs');
    expect(item).toHaveTextContent('Retirada Ana');
    expect(item).toHaveTextContent('Escolhi o cadastro errado.');
  });

  it('propostas já conferidas mostram as duas justificativas e quem fez cada uma', () => {
    abrir(null, [RECUSADO]);
    const item = screen.getByRole('listitem');
    expect(item).toHaveTextContent('José Santos');
    expect(item).toHaveTextContent('recusado');
    expect(item).toHaveTextContent('Ana');
    expect(item).toHaveTextContent('Idade e altura batem.');
    expect(item).toHaveTextContent('Bruno');
    expect(item).toHaveTextContent('Sexo diferente no cadastro.');
  });
});
