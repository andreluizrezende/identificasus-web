import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type * as Servico from '@/servicos/rnds';
import { Rnds } from './Rnds';

// Dublês comuns, e não vi.fn com promessa rejeitada (ver Caso.test.tsx).
let painel: Servico.PainelRnds;
let resultado: Servico.ResultadoDoEnvio;
const reenvios = vi.fn<(coCaso: string) => void>();
vi.mock('@/servicos/rnds', async (original) => ({
  ...(await original<typeof Servico>()),
  buscarPainelRnds: async () => painel,
  enviarAgora: async () => resultado,
  pedirReenvio: async (coCaso: string) => {
    reenvios(coCaso);
    painel = { ...painel, eventos: painel.eventos.map((e) => (e.coCaso === coCaso ? { ...e, situacao: 'PENDENTE' as const, ultimoErro: null } : e)) };
  },
}));
vi.mock('@/componentes/Moldura', () => ({ Moldura: ({ children }: { children: React.ReactNode }) => <>{children}</> }));

const EVENTOS: Servico.EventoRnds[] = [
  { coCaso: 'NN-1', situacao: 'SEM_IDENTIFICADOR', tentativas: 0, proximaTentativa: null, ultimoErro: 'A pessoa identificada não tem CPF nem CNS no cadastro de desaparecidos.', codigoRnds: null, criadoEm: '2026-10-02 15:00:00', enviadoEm: null },
  { coCaso: 'NN-2', situacao: 'ENVIADO', tentativas: 1, proximaTentativa: null, ultimoErro: null, codigoRnds: 'rnds-99', criadoEm: '2026-10-01 15:00:00', enviadoEm: '2026-10-01 15:05:00' },
];
const DESLIGADA: Servico.PainelRnds = {
  habilitada: false, ambiente: 'homologacao', erroDeConfiguracao: null,
  resumo: { PENDENTE: 0, ENVIADO: 1, SEM_IDENTIFICADOR: 1, ERRO: 0 }, eventos: EVENTOS,
};

const abrir = () => render(<MemoryRouter><Rnds /></MemoryRouter>);

describe('publicação na RNDS', () => {
  beforeEach(() => {
    painel = DESLIGADA;
    resultado = { habilitada: true, erroDeConfiguracao: null, tentados: 2, enviados: 1, semIdentificador: 0, falhas: 1 };
    reenvios.mockReset();
  });

  it('(!) desligada: avisa, sem botão de enviar, e mostra a fila acumulada', async () => {
    abrir();
    expect(await screen.findByText('Publicação desligada.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Enviar agora' })).not.toBeInTheDocument();
    expect(screen.getByRole('list', { name: 'Resumo' })).toHaveTextContent('1 Sem CPF/CNS');
    expect(screen.getByText('rnds-99')).toBeInTheDocument();
  });

  it('"Tentar de novo" só nos parados, e devolve à fila', async () => {
    const usuario = userEvent.setup();
    abrir();
    await usuario.click(await screen.findByRole('button', { name: 'Tentar de novo NN-1' }));
    expect(reenvios).toHaveBeenCalledWith('NN-1');
    expect(await screen.findByText('NN-1 voltou para a fila de envio.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Tentar de novo/ })).not.toBeInTheDocument();
  });

  it('ligada em homologação: "Enviar agora" resume o resultado', async () => {
    painel = { ...DESLIGADA, habilitada: true };
    const usuario = userEvent.setup();
    abrir();
    expect(await screen.findByText('Publicação ligada, em homologação.')).toBeInTheDocument();
    await usuario.click(screen.getByRole('button', { name: 'Enviar agora' }));
    expect(await screen.findByText('1 enviado, 1 com falha.')).toBeInTheDocument();
  });

  it('ligada sem certificado: diz o que falta, sem botão', async () => {
    painel = { ...DESLIGADA, habilitada: true, erroDeConfiguracao: 'Configuração incompleta: RNDS_CNES (7 dígitos).' };
    abrir();
    expect(await screen.findByRole('alert')).toHaveTextContent('RNDS_CNES');
    expect(screen.queryByRole('button', { name: 'Enviar agora' })).not.toBeInTheDocument();
  });
});
