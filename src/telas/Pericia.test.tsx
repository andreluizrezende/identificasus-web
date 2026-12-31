import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type * as Servico from '@/servicos/pericia';
import type { Desaparecido } from '@/servicos/desaparecidos';
import { Pericia } from './Pericia';

// Dublês comuns, e não vi.fn com promessa rejeitada (ver Caso.test.tsx).
let estado: Servico.CasoEmPericia | Error;
const envios = vi.fn<(coCaso: string, dados: Servico.DadosDoEnvio) => void>();
const laudos = vi.fn<(coCaso: string, dados: Servico.DadosDoLaudo) => void>();
let respostaDoEnvio: Error | null = null;
const anexos = vi.fn<(coCaso: string, arquivo: File) => void>();
let respostaDoAnexo: Error | null = null;
const aberturas = vi.fn<(coCaso: string) => void>();
const conferencias = vi.fn<(coCaso: string, dados: Parameters<typeof Servico.conferirLaudo>[1]) => void>();
let respostaDaConferencia: Error | null = null;

vi.mock('@/servicos/pericia', async (original) => ({
  ...(await original<typeof Servico>()),
  buscarPericia: async () => {
    if (estado instanceof Error) throw estado;
    return estado;
  },
  registrarEnvio: async (coCaso: string, dados: Servico.DadosDoEnvio) => {
    envios(coCaso, dados);
    if (respostaDoEnvio) throw respostaDoEnvio;
    if (!(estado instanceof Error)) {
      estado = { ...estado, pericia: { ...dados, enviadoPor: 'Ana', laudo: null, laudosRecusados: [] } };
    }
  },
  anexarLaudo: async (coCaso: string, arquivo: File) => {
    anexos(coCaso, arquivo);
    if (respostaDoAnexo) throw respostaDoAnexo;
    const anexado = { tipo: arquivo.type, tamanho: arquivo.size, anexadoPor: 'Ana', anexadoEm: '2026-12-27 13:00:00' };
    if (!(estado instanceof Error) && estado.pericia?.laudo) {
      estado = { ...estado, pericia: { ...estado.pericia, laudo: { ...estado.pericia.laudo, arquivo: anexado } } };
    }
    return anexado;
  },
  abrirLaudo: async (coCaso: string) => {
    aberturas(coCaso);
    return { url: 'https://blob.exemplo/laudo-assinado', validaAte: '2026-12-27T13:10:00Z' };
  },
  conferirLaudo: async (coCaso: string, dados: Parameters<typeof Servico.conferirLaudo>[1]) => {
    conferencias(coCaso, dados);
    if (respostaDaConferencia) throw respostaDaConferencia;
    const confirmar = dados.decisao === 'CONFIRMAR';
    const stCaso = confirmar ? 'RESOLVIDO' : 'PERICIA';
    if (!(estado instanceof Error) && estado.pericia?.laudo) {
      const { laudo } = estado.pericia;
      estado = {
        ...estado, caso: { ...estado.caso, stCaso },
        pericia: confirmar
          ? { ...estado.pericia, laudo: { ...laudo, aguardandoConferencia: false, conferencia: { por: 'Caio', em: '2026-10-11 10:00:00', justificativa: dados.justificativa } } }
          : { ...estado.pericia, laudo: null, laudosRecusados: [{ numero: laudo.numero, data: laudo.data, nomeIdentificado: laudo.nomeIdentificado, registradoPor: 'Bruno', conferidoPor: 'Caio', conferidoEm: '2026-10-11 10:00:00', justificativa: dados.justificativa }] },
      };
    }
    return { coCaso, stCaso };
  },
  registrarLaudo: async (coCaso: string, dados: Servico.DadosDoLaudo) => {
    laudos(coCaso, dados);
    const stCaso = dados.resultado === 'IDENTIFICADO' ? 'PERICIA' : 'NAO_RESOLVIDO';
    if (!(estado instanceof Error) && estado.pericia) {
      estado = {
        caso: { ...estado.caso, stCaso },
        encaminhamento: estado.encaminhamento,
        pericia: {
          ...estado.pericia,
          laudo: {
            resultado: dados.resultado, numero: dados.numeroLaudo, data: dados.dataLaudo,
            codigoDesaparecido: dados.codigoDesaparecido,
            nomeIdentificado: dados.codigoDesaparecido ? 'Maria da Silva' : dados.nomeIdentificado,
            observacao: dados.observacao, registradoPor: 'Bruno', arquivo: null,
            registradoEm: 'T1', registradoPorMim: true, aguardandoConferencia: dados.resultado === 'IDENTIFICADO', conferencia: null,
          },
        },
      };
    }
    return { coCaso, stCaso };
  },
}));

const MARIA = { codigo: 'DES-2026-MARIA1', nome: 'Maria da Silva', situacao: 'PROCURADO' } as Desaparecido;
const JOSE = { codigo: 'DES-2026-JOSE22', nome: 'José Santos', situacao: 'LOCALIZADO' } as Desaparecido;
vi.mock('@/servicos/desaparecidos', async (original) => ({
  ...(await original<object>()),
  buscarDesaparecidos: async () => [MARIA, JOSE],
}));
vi.mock('@/servicos/sessao', async (original) => ({
  ...(await original<object>()),
  obterSessao: () => ({ noUsuario: 'Ana Reguladora' }),
}));
vi.mock('@/componentes/Moldura', () => ({ Moldura: ({ children }: { children: React.ReactNode }) => <>{children}</> }));

const { ErroApi } = await import('@/servicos/pericia');

const CASO: Servico.CasoEmPericia['caso'] = {
  coCaso: 'NN-2026-ABCDEFGH', stCaso: 'PERICIA', noBase: 'Base Centro', dtOcorrencia: '2026-09-30', hrOcorrencia: '22:15:00',
  qtCompletude: 64, dtPrazo: null, diasParaPrazo: null, coOcorrenciaSamu: 'OC-555', dsLocal: 'Av. Sete', dsDestino: 'HGE',
  atributos: [{ coAtributo: 'SEXO_APARENTE', noAtributo: 'Sexo aparente', coGrupo: 'FISICO', noGrupo: 'Físicos', valor: 'Feminino', coProcedencia: 'OBSERVADO', dsProcedencia: 'Observado', capturadoEm: '2026-09-30 22:30:00', noAutor: 'Equipe' }],
  historico: [],
};
const ENCAMINHAMENTO = { motivo: 'Tatuagem rara, sem candidato.', por: 'Carla', em: '2026-10-01 15:00:00' };
const ENVIADO = { unidade: 'IML Nina Rodrigues', protocolo: 'P-77', dataEnvio: '2026-10-02', enviadoPor: 'Ana', laudo: null, laudosRecusados: [] };

function abrir() {
  return render(
    <MemoryRouter initialEntries={['/pericias/NN-2026-ABCDEFGH']}>
      <Routes><Route path="/pericias/:coCaso" element={<Pericia />} /></Routes>
    </MemoryRouter>,
  );
}

describe('caso em perícia', () => {
  beforeEach(() => {
    estado = { caso: CASO, encaminhamento: ENCAMINHAMENTO, pericia: null };
    respostaDoEnvio = null;
    envios.mockReset();
    laudos.mockReset();
  });

  it('a guia traz ocorrência, decisão, atributos e quem emitiu; envio em branco', async () => {
    abrir();
    const guia = await screen.findByRole('article', { name: 'Guia de encaminhamento à perícia' });
    expect(within(guia).getByText('OC-555')).toBeInTheDocument();
    expect(within(guia).getByText('Tatuagem rara, sem candidato.')).toBeInTheDocument();
    expect(within(guia).getByText('Carla')).toBeInTheDocument();
    expect(within(guia).getByText('Feminino')).toBeInTheDocument();
    expect(within(guia).getByText('Ana Reguladora')).toBeInTheDocument();
    expect(within(guia).getByText('______________')).toBeInTheDocument();
  });

  it('"Imprimir guia" chama a impressão do navegador', async () => {
    const imprimir = vi.spyOn(window, 'print').mockImplementation(() => {});
    abrir();
    await userEvent.setup().click(await screen.findByRole('button', { name: 'Imprimir guia' }));
    expect(imprimir).toHaveBeenCalled();
  });

  it('registra o envio e passa a pedir o laudo; a guia ganha o protocolo', async () => {
    const usuario = userEvent.setup();
    abrir();
    const form = await screen.findByRole('form', { name: 'Registrar envio' });
    await usuario.type(within(form).getByLabelText('Unidade pericial'), ' IML Nina Rodrigues ');
    await usuario.type(within(form).getByLabelText('Protocolo'), 'P-77');
    await usuario.clear(within(form).getByLabelText('Data do envio'));
    await usuario.type(within(form).getByLabelText('Data do envio'), '2026-10-02');
    await usuario.click(within(form).getByRole('button', { name: 'Registrar envio' }));

    expect(envios).toHaveBeenCalledWith('NN-2026-ABCDEFGH', { unidade: 'IML Nina Rodrigues', protocolo: 'P-77', dataEnvio: '2026-10-02' });
    expect(await screen.findByText('Envio registrado. O caso agora aguarda o laudo.')).toBeInTheDocument();
    expect(screen.getByRole('form', { name: 'Registrar laudo' })).toBeInTheDocument();
    expect(within(screen.getByRole('article')).getByText('P-77')).toBeInTheDocument();
  });

  it('(!) envio recusado: mostra o motivo e continua no formulário', async () => {
    respostaDoEnvio = new ErroApi(409, 'O envio deste caso à perícia já foi registrado.');
    const usuario = userEvent.setup();
    abrir();
    const form = await screen.findByRole('form', { name: 'Registrar envio' });
    await usuario.type(within(form).getByLabelText('Unidade pericial'), 'IML');
    await usuario.type(within(form).getByLabelText('Protocolo'), 'P-1');
    await usuario.click(within(form).getByRole('button', { name: 'Registrar envio' }));
    expect(await within(form).findByRole('alert')).toHaveTextContent('já foi registrado');
  });

  it('laudo sem identificação: caso encerrado como não resolvido', async () => {
    estado = { caso: CASO, encaminhamento: ENCAMINHAMENTO, pericia: ENVIADO };
    const usuario = userEvent.setup();
    abrir();
    const form = await screen.findByRole('form', { name: 'Registrar laudo' });
    const botao = within(form).getByRole('button', { name: 'Registrar laudo' });
    expect(botao).toBeDisabled();
    await usuario.click(within(form).getByRole('radio', { name: /Sem identificação/ }));
    await usuario.type(within(form).getByLabelText('Número do laudo'), 'L-123/2026');
    await usuario.click(botao);

    expect(laudos).toHaveBeenCalledWith('NN-2026-ABCDEFGH', expect.objectContaining({
      resultado: 'NAO_IDENTIFICADO', numeroLaudo: 'L-123/2026', codigoDesaparecido: null, nomeIdentificado: null,
    }));
    expect(await screen.findByText('Laudo registrado: caso encerrado sem identificação.')).toBeInTheDocument();
    expect(screen.queryByRole('form', { name: 'Registrar laudo' })).not.toBeInTheDocument();
  });

  it('(!) laudo identificado liga ao cadastro: só procurados na lista, e o caso espera outra pessoa', async () => {
    estado = { caso: CASO, encaminhamento: ENCAMINHAMENTO, pericia: ENVIADO };
    const usuario = userEvent.setup();
    abrir();
    const form = await screen.findByRole('form', { name: 'Registrar laudo' });
    await usuario.click(within(form).getByRole('radio', { name: /Identificado/ }));
    await usuario.type(within(form).getByLabelText('Número do laudo'), 'L-9');
    const pessoa = within(form).getByLabelText('Pessoa no cadastro de desaparecidos');
    expect(await within(pessoa).findByRole('option', { name: /Maria da Silva/ })).toBeInTheDocument();
    expect(within(pessoa).queryByRole('option', { name: /José Santos/ })).not.toBeInTheDocument();
    // Sem cadastro escolhido, pede o nome do laudo.
    expect(within(form).getByLabelText('Nome informado no laudo')).toBeInTheDocument();
    await usuario.selectOptions(pessoa, 'DES-2026-MARIA1');
    expect(within(form).queryByLabelText('Nome informado no laudo')).not.toBeInTheDocument();
    await usuario.click(within(form).getByRole('button', { name: 'Registrar laudo' }));

    expect(laudos).toHaveBeenCalledWith('NN-2026-ABCDEFGH', expect.objectContaining({
      resultado: 'IDENTIFICADO', codigoDesaparecido: 'DES-2026-MARIA1', nomeIdentificado: null,
    }));
    expect(await screen.findByText('Laudo registrado. Falta a segunda conferência, por outra pessoa.')).toBeInTheDocument();
    expect(screen.getByText(/identificado: Maria da Silva/)).toBeInTheDocument();
    expect(screen.queryByText(/agora localizado/)).not.toBeInTheDocument();
    // Quem registrou não vê o formulário da conferência.
    expect(screen.getByText(/você não pode conferir o laudo que registrou/)).toBeInTheDocument();
    expect(screen.queryByRole('form', { name: 'Segunda conferência do laudo' })).not.toBeInTheDocument();
  });

  it('laudo identificado fora do cadastro: manda o nome digitado', async () => {
    estado = { caso: CASO, encaminhamento: ENCAMINHAMENTO, pericia: ENVIADO };
    const usuario = userEvent.setup();
    abrir();
    const form = await screen.findByRole('form', { name: 'Registrar laudo' });
    await usuario.click(within(form).getByRole('radio', { name: /Identificado/ }));
    await usuario.type(within(form).getByLabelText('Número do laudo'), 'L-9');
    await usuario.type(within(form).getByLabelText('Nome informado no laudo'), 'José Lima');
    await usuario.click(within(form).getByRole('button', { name: 'Registrar laudo' }));
    expect(laudos).toHaveBeenCalledWith('NN-2026-ABCDEFGH', expect.objectContaining({ codigoDesaparecido: null, nomeIdentificado: 'José Lima' }));
  });

  describe('segunda conferência do laudo (RN-10)', () => {
    const LAUDO = {
      resultado: 'IDENTIFICADO' as const, numero: 'L-9', data: '2026-10-10', codigoDesaparecido: 'DES-2026-MARIA1',
      nomeIdentificado: 'Maria da Silva', observacao: null, registradoPor: 'Bruno', arquivo: null,
      registradoEm: 'T1', registradoPorMim: false, aguardandoConferencia: true, conferencia: null,
    };
    beforeEach(() => {
      estado = { caso: CASO, encaminhamento: ENCAMINHAMENTO, pericia: { ...ENVIADO, laudo: LAUDO } };
      respostaDaConferencia = null;
      conferencias.mockReset();
    });

    async function preencher(opcao: RegExp) {
      const usuario = userEvent.setup();
      abrir();
      const form = await screen.findByRole('form', { name: 'Segunda conferência do laudo' });
      const botao = within(form).getByRole('button', { name: 'Registrar conferência' });
      await usuario.click(within(form).getByRole('radio', { name: opcao }));
      await usuario.type(within(form).getByLabelText('Sua justificativa'), 'curta');
      expect(botao).toBeDisabled();
      await usuario.type(within(form).getByLabelText('Sua justificativa'), ', agora com o mínimo');
      await usuario.click(botao);
    }

    it('(!) outra pessoa confirma: caso resolvido, com quem conferiu', async () => {
      await preencher(/Confirmar o laudo/);
      expect(conferencias).toHaveBeenCalledWith('NN-2026-ABCDEFGH', { decisao: 'CONFIRMAR', justificativa: 'curta, agora com o mínimo', laudoRegistradoEm: 'T1' });
      expect(await screen.findByText('Laudo confirmado: caso resolvido.')).toBeInTheDocument();
      expect(screen.getByText(/agora localizado/)).toBeInTheDocument();
      expect(screen.getByText(/Confirmado por Caio/)).toBeInTheDocument();
    });

    it('recusa: pede o laudo de novo e mostra o recusado', async () => {
      await preencher(/Recusar/);
      expect(await screen.findByText(/voltou a aguardar o registro do laudo/)).toBeInTheDocument();
      expect(screen.getByRole('form', { name: 'Registrar laudo' })).toBeInTheDocument();
      expect(screen.getByRole('heading', { name: 'Laudos recusados na conferência' })).toBeInTheDocument();
    });

    it('recusa do servidor aparece no formulário', async () => {
      respostaDaConferencia = new ErroApi(409, 'O laudo foi registrado de novo enquanto você conferia.');
      await preencher(/Confirmar o laudo/);
      expect(await screen.findByRole('alert')).toHaveTextContent('registrado de novo');
    });
  });

  it('caso fora da perícia: avisa', async () => {
    estado = new ErroApi(404, 'x');
    abrir();
    expect(await screen.findByText(/não está entre os encaminhados à perícia/)).toBeInTheDocument();
  });

  describe('laudo digitalizado', () => {
    const LAUDO = {
      resultado: 'NAO_IDENTIFICADO' as const, numero: 'L-9', data: '2026-10-10', codigoDesaparecido: null,
      nomeIdentificado: null, observacao: null, registradoPor: 'Bruno', arquivo: null,
      registradoEm: 'T1', registradoPorMim: false, aguardandoConferencia: false, conferencia: null,
    };
    const pdf = (bytes = 2048, tipo = 'application/pdf') => new File([new Uint8Array(bytes)], 'laudo.pdf', { type: tipo });

    beforeEach(() => {
      estado = { caso: { ...CASO, stCaso: 'NAO_RESOLVIDO' }, encaminhamento: ENCAMINHAMENTO, pericia: { ...ENVIADO, laudo: LAUDO } };
      respostaDoAnexo = null;
      anexos.mockReset();
      aberturas.mockReset();
    });

    it('com o laudo registrado, anexa o PDF e passa a mostrar o arquivo', async () => {
      const usuario = userEvent.setup();
      abrir();
      const form = await screen.findByRole('form', { name: 'Anexar laudo digitalizado' });
      const botao = within(form).getByRole('button', { name: 'Anexar laudo' });
      expect(botao).toBeDisabled();
      const arquivo = pdf();
      await usuario.upload(within(form).getByLabelText(/Laudo digitalizado/), arquivo);
      await usuario.click(botao);

      expect(anexos).toHaveBeenCalledWith('NN-2026-ABCDEFGH', arquivo);
      expect(await screen.findByText('Laudo digitalizado anexado.')).toBeInTheDocument();
      expect(screen.getByText(/Laudo digitalizado \(PDF, 2 KB\), anexado por Ana/)).toBeInTheDocument();
      expect(screen.queryByRole('form', { name: 'Anexar laudo digitalizado' })).not.toBeInTheDocument();
    });

    it('(!) arquivo de outro tipo ou acima de 20 MB: recusado antes de enviar', async () => {
      const usuario = userEvent.setup({ applyAccept: false });
      abrir();
      const form = await screen.findByRole('form', { name: 'Anexar laudo digitalizado' });
      await usuario.upload(within(form).getByLabelText(/Laudo digitalizado/), pdf(10, 'text/html'));
      expect(within(form).getByRole('alert')).toHaveTextContent('Use um arquivo PDF, JPG ou PNG.');
      await usuario.upload(within(form).getByLabelText(/Laudo digitalizado/), pdf(20 * 1024 * 1024 + 1));
      expect(within(form).getByRole('alert')).toHaveTextContent('O arquivo passa de 20 MB.');
      expect(within(form).getByRole('button', { name: 'Anexar laudo' })).toBeDisabled();
      expect(anexos).not.toHaveBeenCalled();
    });

    it('recusa do servidor aparece no formulário', async () => {
      respostaDoAnexo = new ErroApi(409, 'O laudo digitalizado deste caso já foi anexado.');
      const usuario = userEvent.setup();
      abrir();
      const form = await screen.findByRole('form', { name: 'Anexar laudo digitalizado' });
      await usuario.upload(within(form).getByLabelText(/Laudo digitalizado/), pdf());
      await usuario.click(within(form).getByRole('button', { name: 'Anexar laudo' }));
      expect(await within(form).findByRole('alert')).toHaveTextContent('O laudo digitalizado deste caso já foi anexado.');
    });

    it('laudo anexado: "Abrir laudo" pede a URL assinada e abre numa aba nova', async () => {
      if (!(estado instanceof Error) && estado.pericia) {
        estado.pericia.laudo = { ...LAUDO, arquivo: { tipo: 'image/png', tamanho: 3 * 1024 * 1024, anexadoPor: 'Ana', anexadoEm: '2026-12-27 13:00:00' } };
      }
      const janela = { opener: {}, location: { href: '' }, close: vi.fn() };
      const abrirJanela = vi.spyOn(window, 'open').mockReturnValue(janela as unknown as Window);
      abrir();
      expect(await screen.findByText(/Laudo digitalizado \(PNG, 3,0 MB\)/)).toBeInTheDocument();
      await userEvent.setup().click(screen.getByRole('button', { name: 'Abrir laudo' }));
      expect(abrirJanela).toHaveBeenCalledWith('', '_blank');
      expect(aberturas).toHaveBeenCalledWith('NN-2026-ABCDEFGH');
      await vi.waitFor(() => expect(janela.location.href).toBe('https://blob.exemplo/laudo-assinado'));
      expect(janela.opener).toBeNull();
      abrirJanela.mockRestore();
    });

    it('caso ainda sem laudo não oferece anexo', async () => {
      estado = { caso: CASO, encaminhamento: ENCAMINHAMENTO, pericia: ENVIADO };
      abrir();
      await screen.findByRole('form', { name: 'Registrar laudo' });
      expect(screen.queryByRole('form', { name: 'Anexar laudo digitalizado' })).not.toBeInTheDocument();
    });
  });
});
