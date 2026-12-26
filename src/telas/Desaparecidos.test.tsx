import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type * as Servico from '@/servicos/desaparecidos';
import { Desaparecidos } from './Desaparecidos';

// Dublê comum, e não vi.fn com promessa rejeitada (ver Caso.test.tsx).
const chamadas = vi.fn<(nome: string, ...args: unknown[]) => void>();
let lista: Servico.Desaparecido[] | Error = [];
let respostaDeCadastro: { codigo: string } | Error = { codigo: 'DES-2026-NOVO22' };

vi.mock('@/servicos/desaparecidos', async (original) => ({
  ...(await original<typeof Servico>()),
  buscarDesaparecidos: async () => {
    chamadas('listar');
    if (lista instanceof Error) throw lista;
    return lista;
  },
  cadastrarDesaparecido: async (dados: unknown) => {
    chamadas('cadastrar', dados);
    if (respostaDeCadastro instanceof Error) throw respostaDeCadastro;
    return respostaDeCadastro;
  },
  alterarDesaparecido: async (codigo: string, dados: unknown) => { chamadas('alterar', codigo, dados); return null; },
}));

const { ErroApi } = await import('@/servicos/desaparecidos');

const MARIA: Servico.Desaparecido = {
  codigo: 'DES-2026-MARIA1', nome: 'Maria da Silva', dataNascimento: '1996-03-10', idade: null,
  sexo: 'F', racaCor: 'PARDA', estaturaCm: 162, tipagem: 'O', marcas: null, vestuario: null,
  dataDesaparecimento: '2026-09-01', localDesaparecimento: 'Liberdade', fonte: 'Ligação da filha',
  contato: 'Joana (filha)', telefone: '71999990000', situacao: 'PROCURADO',
  cadastradoPor: 'Regulador', cadastradoEm: '2026-09-02 10:00:00.000000',
};
const JOSE: Servico.Desaparecido = {
  ...MARIA, codigo: 'DES-2026-JOSE22', nome: 'José Santos', situacao: 'LOCALIZADO', dataNascimento: null, idade: 50,
};

function abrir() {
  render(
    <MemoryRouter initialEntries={['/desaparecidos']}>
      <Routes>
        <Route path="/desaparecidos" element={<Desaparecidos />} />
        <Route path="/entrar" element={<p>tela de entrar</p>} />
      </Routes>
    </MemoryRouter>,
  );
}

describe('tela de desaparecidos', () => {
  beforeEach(() => {
    chamadas.mockReset();
    lista = [MARIA, JOSE];
    respostaDeCadastro = { codigo: 'DES-2026-NOVO22' };
  });

  it('lista com características, contato e situação; conta só os procurados', async () => {
    abrir();
    const maria = (await screen.findByText('Maria da Silva')).closest('tr')!;
    expect(maria).toHaveTextContent('Feminino · nasc. 10/03/1996 · Parda · 162 cm · tipo O');
    expect(maria).toHaveTextContent('01/09/2026');
    expect(maria).toHaveTextContent('Joana (filha)');
    expect(screen.getByText('1 procurados')).toBeInTheDocument();
    const jose = screen.getByText('José Santos').closest('tr')!;
    expect(jose).toHaveTextContent('50 anos ao desaparecer');
    expect(jose).toHaveClass('linha-inativa');
  });

  it('cadastra só com o mínimo, mandando null no que ficou vazio', async () => {
    const usuario = userEvent.setup();
    abrir();
    const form = await screen.findByRole('form', { name: 'Cadastrar desaparecido' });
    await usuario.type(within(form).getByLabelText('Nome'), 'Carlos Lima');
    await usuario.type(within(form).getByLabelText('Desapareceu em'), '2026-10-01');
    await usuario.selectOptions(within(form).getByLabelText('Sexo'), 'M');
    await usuario.type(within(form).getByLabelText('Estatura em cm'), '175');
    await usuario.type(within(form).getByLabelText('Fonte'), 'BO 123/2026');
    await usuario.type(within(form).getByLabelText('Contato'), 'Irmã');
    await usuario.click(within(form).getByRole('button', { name: 'Cadastrar' }));

    expect(await screen.findByRole('status')).toHaveTextContent('Carlos Lima cadastrado como DES-2026-NOVO22');
    expect(chamadas).toHaveBeenCalledWith('cadastrar', {
      nome: 'Carlos Lima', dataNascimento: null, idade: null, sexo: 'M', racaCor: null, estaturaCm: 175,
      tipagem: null, marcas: null, vestuario: null, dataDesaparecimento: '2026-10-01', localDesaparecimento: null,
      fonte: 'BO 123/2026', contato: 'Irmã', telefone: null,
    });
  });

  it('com o nascimento, a idade fica desligada e não vai', async () => {
    const usuario = userEvent.setup();
    abrir();
    const form = await screen.findByRole('form', { name: 'Cadastrar desaparecido' });
    await usuario.type(within(form).getByLabelText('Nascimento (opcional)'), '1990-01-01');
    expect(within(form).getByLabelText('Idade ao desaparecer, sem nascimento')).toBeDisabled();
  });

  it('erro do servidor no cadastro aparece no formulário', async () => {
    respostaDeCadastro = new ErroApi(400, 'O nascimento não pode ser depois do desaparecimento.', 'dataNascimento');
    const usuario = userEvent.setup();
    abrir();
    const form = await screen.findByRole('form', { name: 'Cadastrar desaparecido' });
    await usuario.type(within(form).getByLabelText('Nome'), 'Carlos Lima');
    await usuario.type(within(form).getByLabelText('Desapareceu em'), '2026-10-01');
    await usuario.type(within(form).getByLabelText('Fonte'), 'BO 123/2026');
    await usuario.type(within(form).getByLabelText('Contato'), 'Irmã');
    await usuario.click(within(form).getByRole('button', { name: 'Cadastrar' }));
    expect(await within(form).findByRole('alert')).toHaveTextContent('O nascimento não pode ser depois');
  });

  it('(!) marcar localizado tira da comparação; quem não está procurado pode voltar', async () => {
    const usuario = userEvent.setup();
    abrir();
    const maria = (await screen.findByText('Maria da Silva')).closest('tr')!;
    await usuario.click(within(maria).getByRole('button', { name: 'Localizado' }));
    expect(chamadas).toHaveBeenCalledWith('alterar', 'DES-2026-MARIA1', { situacao: 'LOCALIZADO' });
    expect(await screen.findByRole('status')).toHaveTextContent('Maria da Silva: localizado.');

    const jose = screen.getByText('José Santos').closest('tr')!;
    await usuario.click(within(jose).getByRole('button', { name: 'Voltar a procurar' }));
    expect(chamadas).toHaveBeenCalledWith('alterar', 'DES-2026-JOSE22', { situacao: 'PROCURADO' });
  });

  it('corrigir abre o formulário preenchido e salva pelo código', async () => {
    const usuario = userEvent.setup();
    abrir();
    const maria = (await screen.findByText('Maria da Silva')).closest('tr')!;
    await usuario.click(within(maria).getByRole('button', { name: 'Corrigir' }));
    const form = screen.getByRole('form', { name: 'Corrigir DES-2026-MARIA1' });
    expect(within(form).getByLabelText('Nome')).toHaveValue('Maria da Silva');
    // O cadastro novo some enquanto se corrige um.
    expect(screen.queryByRole('form', { name: 'Cadastrar desaparecido' })).not.toBeInTheDocument();
    const estatura = within(form).getByLabelText('Estatura em cm');
    await usuario.clear(estatura);
    await usuario.type(estatura, '165');
    await usuario.click(within(form).getByRole('button', { name: 'Salvar' }));
    expect(chamadas).toHaveBeenCalledWith('alterar', 'DES-2026-MARIA1', expect.objectContaining({ estaturaCm: 165, nome: 'Maria da Silva' }));
  });

  it('sessão encerrada: volta para entrar', async () => {
    lista = new ErroApi(401, 'x');
    abrir();
    expect(await screen.findByText('tela de entrar')).toBeInTheDocument();
  });
});
