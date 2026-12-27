import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type * as Desaparecidos from '@/servicos/desaparecidos';
import type * as Vinculo from '@/servicos/vinculo';
import { Candidatos } from './Candidatos';

// Dublê comum, e não vi.fn com promessa rejeitada (ver Caso.test.tsx).
const chamadas = vi.fn<(coCaso: string) => void>();
let resposta: Desaparecidos.CandidatosDoCaso | Error;

vi.mock('@/servicos/desaparecidos', async (original) => ({
  ...(await original<typeof Desaparecidos>()),
  buscarCandidatos: async (coCaso: string) => {
    chamadas(coCaso);
    if (resposta instanceof Error) throw resposta;
    return resposta;
  },
}));

const aoPropor = vi.fn();
const chamadasDeProposta = vi.fn<(coCaso: string, codigo: string, justificativa: string) => void>();
let respostaDeProposta: { coCaso: string; stCaso: string } | Error = { coCaso: 'NN-2026-ABCDEFGH', stCaso: 'ADJUDICACAO' };
vi.mock('@/servicos/vinculo', async (original) => ({
  ...(await original<typeof Vinculo>()),
  proporVinculo: async (coCaso: string, codigo: string, justificativa: string) => {
    chamadasDeProposta(coCaso, codigo, justificativa);
    if (respostaDeProposta instanceof Error) throw respostaDeProposta;
    return respostaDeProposta;
  },
}));

const { ErroApi } = await import('@/servicos/desaparecidos');

const MARIA: Desaparecidos.Candidato = {
  codigo: 'DES-2026-MARIA1', nome: 'Maria da Silva', dataDesaparecimento: '2026-09-01',
  localDesaparecimento: 'Liberdade', idadeNaOcorrencia: 30, fonte: 'Ligação da filha',
  contato: 'Joana (filha)', telefone: '(71) 99999-0000', escore: 88,
  itens: [
    { coAtributo: 'SEXO_APARENTE', noAtributo: 'Sexo aparente', valorCaso: 'Feminino', coProcedenciaCaso: 'OBSERVADO', valorCandidato: 'Feminino', resultado: 'COMPATIVEL', peso: 3 },
    { coAtributo: 'ESTATURA', noAtributo: 'Estatura aproximada', valorCaso: '1,72', coProcedenciaCaso: 'ESTIMADO', valorCandidato: '180 cm', resultado: 'PARCIAL', peso: 1 },
    { coAtributo: 'MARCA_IDENTIFICADORA', noAtributo: 'Marca identificadora', valorCaso: null, coProcedenciaCaso: null, valorCandidato: 'borboleta no ombro', resultado: 'NAO_PONTUA', peso: 0 },
  ],
};
const ANA: Desaparecidos.Candidato = { ...MARIA, codigo: 'DES-2026-ANA222', nome: 'Ana Souza', escore: 40, itens: [] };

function abrir() {
  render(<MemoryRouter><Candidatos coCaso="NN-2026-ABCDEFGH" aoPropor={aoPropor} /></MemoryRouter>);
}

describe('painel de candidatos', () => {
  beforeEach(() => {
    chamadas.mockReset();
    chamadasDeProposta.mockReset();
    aoPropor.mockReset();
    respostaDeProposta = { coCaso: 'NN-2026-ABCDEFGH', stCaso: 'ADJUDICACAO' };
  });

  it('(!) não compara sozinho: espera o pedido', () => {
    resposta = { coCaso: 'NN-2026-ABCDEFGH', avaliados: 1, comparavel: true, candidatos: [MARIA] };
    abrir();
    expect(chamadas).not.toHaveBeenCalled();
    expect(screen.getByText(/O escore só ordena/)).toBeInTheDocument();
  });

  it('lista por escore e abre lado a lado, com procedência e contato', async () => {
    resposta = { coCaso: 'NN-2026-ABCDEFGH', avaliados: 2, comparavel: true, candidatos: [MARIA, ANA] };
    const usuario = userEvent.setup();
    abrir();
    await usuario.click(screen.getByRole('button', { name: 'Comparar com desaparecidos' }));

    expect(chamadas).toHaveBeenCalledWith('NN-2026-ABCDEFGH');
    const itens = await screen.findAllByRole('listitem');
    expect(itens).toHaveLength(2);
    expect(within(itens[0]!).getByLabelText('Escore 88 de 100')).toBeInTheDocument();
    expect(within(itens[0]!).getByText('Maria da Silva')).toBeInTheDocument();
    expect(within(itens[0]!).getByText(/30 anos na data da ocorrência/)).toBeInTheDocument();

    await usuario.click(within(itens[0]!).getByText('Lado a lado'));
    const tabela = within(itens[0]!).getByRole('table');
    expect(within(tabela).getByText('Compatível')).toBeInTheDocument();
    expect(within(tabela).getByText('Parcial')).toBeInTheDocument();
    expect(within(tabela).getByText('estimado')).toBeInTheDocument();
    // Texto livre não pontua: a tela pede comparação a olho.
    expect(within(tabela).getByText('Comparar a olho')).toBeInTheDocument();
    expect(within(itens[0]!).getByText('(71) 99999-0000')).toBeInTheDocument();
  });

  it('sem desaparecido para comparar: diz isso e leva ao cadastro', async () => {
    resposta = { coCaso: 'NN-2026-ABCDEFGH', avaliados: 0, comparavel: true, candidatos: [] };
    abrir();
    await userEvent.click(screen.getByRole('button', { name: 'Comparar com desaparecidos' }));
    expect(await screen.findByText(/Nenhum desaparecido procurado/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Cadastrar desaparecido' })).toHaveAttribute('href', '/desaparecidos');
  });

  it('caso sem atributo que pontue: avisa que não há escore', async () => {
    resposta = { coCaso: 'NN-2026-ABCDEFGH', avaliados: 1, comparavel: false, candidatos: [{ ...MARIA, escore: null }] };
    abrir();
    await userEvent.click(screen.getByRole('button', { name: 'Comparar com desaparecidos' }));
    expect(await screen.findByRole('note')).toHaveTextContent('Sem eles não há escore');
    expect(screen.getByLabelText('Sem escore')).toBeInTheDocument();
  });

  it('mostra quantos de quantos quando a lista é cortada', async () => {
    resposta = { coCaso: 'NN-2026-ABCDEFGH', avaliados: 35, comparavel: true, candidatos: [MARIA, ANA] };
    abrir();
    await userEvent.click(screen.getByRole('button', { name: 'Comparar com desaparecidos' }));
    expect(await screen.findByText(/Os 2 mais semelhantes de 35/)).toBeInTheDocument();
  });

  it('erro do servidor: mostra e deixa tentar de novo', async () => {
    resposta = new ErroApi(404, 'Caso não encontrado na fila da regulação.');
    abrir();
    await userEvent.click(screen.getByRole('button', { name: 'Comparar com desaparecidos' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Caso não encontrado na fila');
    expect(screen.getByRole('button', { name: 'Tentar de novo' })).toBeInTheDocument();
  });

  it('(!) propor pede justificativa de 10 caracteres e vai para a conferência, sem resolver', async () => {
    resposta = { coCaso: 'NN-2026-ABCDEFGH', avaliados: 1, comparavel: true, candidatos: [MARIA] };
    const usuario = userEvent.setup();
    abrir();
    await usuario.click(screen.getByRole('button', { name: 'Comparar com desaparecidos' }));
    const item = (await screen.findAllByRole('listitem'))[0]!;
    await usuario.click(within(item).getByText('Lado a lado'));
    await usuario.click(within(item).getByRole('button', { name: 'Propor vínculo com Maria da Silva' }));

    const form = within(item).getByRole('form', { name: 'Propor vínculo com Maria da Silva' });
    expect(within(form).getByText(/outra pessoa confere, sem ver a sua justificativa/)).toBeInTheDocument();
    const botao = within(form).getByRole('button', { name: 'Enviar para conferência' });
    await usuario.type(within(form).getByLabelText('Justificativa'), 'curta');
    expect(botao).toBeDisabled();
    await usuario.type(within(form).getByLabelText('Justificativa'), ' demais? tatuagem bate');
    await usuario.click(botao);

    expect(chamadasDeProposta).toHaveBeenCalledWith('NN-2026-ABCDEFGH', 'DES-2026-MARIA1', 'curta demais? tatuagem bate');
    expect(aoPropor).toHaveBeenCalled();
  });

  it('proposta recusada pelo servidor (outra já aberta): mostra a mensagem', async () => {
    resposta = { coCaso: 'NN-2026-ABCDEFGH', avaliados: 1, comparavel: true, candidatos: [MARIA] };
    respostaDeProposta = new ErroApi(409, 'Este caso já tem um vínculo aguardando a segunda conferência.');
    const usuario = userEvent.setup();
    abrir();
    await usuario.click(screen.getByRole('button', { name: 'Comparar com desaparecidos' }));
    const item = (await screen.findAllByRole('listitem'))[0]!;
    await usuario.click(within(item).getByText('Lado a lado'));
    await usuario.click(within(item).getByRole('button', { name: /Propor vínculo/ }));
    await usuario.type(within(item).getByLabelText('Justificativa'), 'Tatuagem e estatura batem.');
    await usuario.click(within(item).getByRole('button', { name: 'Enviar para conferência' }));
    expect(await within(item).findByRole('alert')).toHaveTextContent('já tem um vínculo aguardando');
    expect(aoPropor).not.toHaveBeenCalled();
  });
});
