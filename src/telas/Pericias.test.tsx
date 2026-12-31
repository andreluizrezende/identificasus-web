import { render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type * as Servico from '@/servicos/pericia';
import { Pericias } from './Pericias';

let resposta: Servico.ItemDaPericia[] | Error = [];
vi.mock('@/servicos/pericia', async (original) => ({
  ...(await original<typeof Servico>()),
  buscarPericias: async () => {
    if (resposta instanceof Error) throw resposta;
    return resposta;
  },
}));
vi.mock('@/componentes/Moldura', () => ({ Moldura: ({ children }: { children: React.ReactNode }) => <>{children}</> }));

const { ErroApi } = await import('@/servicos/pericia');

const abrir = () => render(<MemoryRouter><Pericias /></MemoryRouter>);

describe('lista Em perícia', () => {
  beforeEach(() => { resposta = []; });

  it('sem casos: avisa', async () => {
    abrir();
    expect(await screen.findByText('Nenhum caso em perícia agora.')).toBeInTheDocument();
  });

  it('mostra quem aguarda envio e quem aguarda laudo, com link para o caso', async () => {
    resposta = [
      { coCaso: 'NN-1', noBase: 'Base Centro', dtOcorrencia: '2026-09-30', hrOcorrencia: '22:15:00', encaminhadoEm: '2026-10-01 15:00:00', envio: null, aguardandoConferencia: false },
      { coCaso: 'NN-2', noBase: 'Base Sul', dtOcorrencia: '2026-09-28', hrOcorrencia: '10:00:00', encaminhadoEm: null, envio: { unidade: 'IML Nina Rodrigues', protocolo: 'P-77', dataEnvio: '2026-09-30' }, aguardandoConferencia: false },
      { coCaso: 'NN-3', noBase: 'Base Sul', dtOcorrencia: '2026-09-27', hrOcorrencia: '10:00:00', encaminhadoEm: null, envio: { unidade: 'IML', protocolo: 'P-78', dataEnvio: '2026-09-29' }, aguardandoConferencia: true },
    ];
    abrir();
    expect(await screen.findByText('1 caso ainda não foi enviado.')).toBeInTheDocument();
    expect(screen.getByText('Aguardando envio')).toBeInTheDocument();
    expect(screen.getByText('Aguardando laudo')).toBeInTheDocument();
    expect(screen.getByText('Aguardando segunda conferência')).toBeInTheDocument();
    expect(screen.getByText('P-77')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'NN-1' })).toHaveAttribute('href', '/pericias/NN-1');
  });

  it('erro do servidor: mostra a mensagem', async () => {
    resposta = new ErroApi(500, 'Falhou.');
    abrir();
    expect(await screen.findByRole('alert')).toHaveTextContent('Falhou.');
  });

  it('sessão encerrada: volta para entrar', async () => {
    resposta = new ErroApi(401, 'Sua sessão terminou.');
    render(
      <MemoryRouter initialEntries={['/pericias']}>
        <Routes>
          <Route path="/pericias" element={<Pericias />} />
          <Route path="/entrar" element={<p>tela de entrar</p>} />
        </Routes>
      </MemoryRouter>,
    );
    expect(await screen.findByText('tela de entrar')).toBeInTheDocument();
  });

  it('falha sem resposta do servidor: mensagem própria, e não a técnica', async () => {
    resposta = new TypeError('Failed to fetch');
    abrir();
    expect(await screen.findByRole('alert')).toHaveTextContent('Não foi possível carregar os casos em perícia.');
  });
});
