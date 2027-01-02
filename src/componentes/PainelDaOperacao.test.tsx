import { render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { PainelDaOperacao } from './PainelDaOperacao';

const BOM = {
  atendidos: 1280, identificados: 46, procurados: 0, localizados: null,
  porMes: [{ mes: '2026-12', atendidos: 20 }, { mes: '2027-01', atendidos: null }],
  dadosDeTeste: true, atualizadoEm: '2027-01-02T18:00:00.000Z',
};
const responder = (corpo: unknown, status = 200) =>
  vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify(corpo), { status })));
afterEach(() => vi.unstubAllGlobals());

describe('números da tela de entrada', () => {
  it('mostra os quatro números, os meses e a hora de Salvador', async () => {
    responder(BOM);
    render(<PainelDaOperacao />);
    expect(await screen.findByText('1.280')).toBeInTheDocument();
    expect(screen.getByText('menos de 5')).toBeInTheDocument();
    expect(screen.getByText('dez 2026: 20')).toBeInTheDocument();
    expect(screen.getByText('jan 2027: menos de 5 (mês em curso)')).toBeInTheDocument();
    expect(screen.getByText(/02\/01\/2027.*15:00/)).toBeInTheDocument();
  });

  it('(!) avisa que são números de teste, e só enquanto forem', async () => {
    responder(BOM);
    const { unmount } = render(<PainelDaOperacao />);
    expect(await screen.findByText('Números de teste.')).toBeInTheDocument();
    unmount();
    responder({ ...BOM, dadosDeTeste: false });
    render(<PainelDaOperacao />);
    await screen.findByText('1.280');
    expect(screen.queryByText('Números de teste.')).not.toBeInTheDocument();
  });

  it('sem nenhum atendimento nos 12 meses, não desenha gráfico vazio', async () => {
    responder({ ...BOM, porMes: [{ mes: '2027-01', atendidos: 0 }] });
    render(<PainelDaOperacao />);
    await screen.findByText('1.280');
    expect(screen.queryByRole('figure')).not.toBeInTheDocument();
  });

  it.each([['erro do servidor', BOM, 500], ['formato inesperado', { ...BOM, atendidos: 'x' }, 200]])(
    '(!) %s: não mostra nada', async (_nome, corpo, status) => {
      responder(corpo, status);
      const { container } = render(<PainelDaOperacao />);
      await vi.waitFor(() => expect(fetch).toHaveBeenCalled());
      await new Promise((r) => setTimeout(r, 20));
      expect(container).toBeEmptyDOMElement();
    });
});
