import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type * as Desaparecidos from '@/servicos/desaparecidos';
import type * as Regulacao from '@/servicos/regulacao';
import type * as Vinculo from '@/servicos/vinculo';
import type { Caso as DadosDoCaso } from '@/servicos/regulacao';
import { Caso } from './Caso';

// (!) DUBLÊ COMUM, E NÃO vi.fn DEVOLVENDO PROMESSA REJEITADA. O Vitest 4
//     acompanha a promessa que o vi.fn devolve, e a rejeição reaparece como
//     "não tratada" mesmo com a tela pegando o erro. O vi.fn só anota a chamada.
const chamadas = vi.fn<(coCaso: string) => void>();
let resposta: DadosDoCaso | Error;
const chamadasDeFotos = vi.fn<(coCaso: string) => void>();
let respostaDeFotos: Regulacao.Foto[] | Error = [];

vi.mock('@/servicos/regulacao', async (original) => ({
  ...(await original<typeof Regulacao>()),
  buscarCaso: async (coCaso: string) => {
    chamadas(coCaso);
    if (resposta instanceof Error) throw resposta;
    return resposta;
  },
  buscarFotos: async (coCaso: string) => {
    chamadasDeFotos(coCaso);
    if (respostaDeFotos instanceof Error) throw respostaDeFotos;
    return respostaDeFotos;
  },
  decidirCaso: async (coCaso: string, decisao: string, motivo: string) => {
    chamadasDeDecisao(coCaso, decisao, motivo);
    if (respostaDeDecisao instanceof Error) throw respostaDeDecisao;
    return respostaDeDecisao;
  },
}));

// O painel de candidatos tem teste próprio (Candidatos.test.tsx); aqui só
// importa que abrir o caso não compara sozinho.
const chamadasDeCandidatos = vi.fn<(coCaso: string) => void>();
vi.mock('@/servicos/desaparecidos', async (original) => ({
  ...(await original<typeof Desaparecidos>()),
  buscarCandidatos: async (coCaso: string) => {
    chamadasDeCandidatos(coCaso);
    return { coCaso, avaliados: 0, comparavel: true, candidatos: [] };
  },
}));

// Vínculo do caso: por padrão, nenhum. Os testes da conferência estão em Vinculo.test.tsx.
let respostaDeVinculo: Vinculo.VinculosDoCaso = { pendente: null, anteriores: [] };
vi.mock('@/servicos/vinculo', async (original) => ({
  ...(await original<typeof Vinculo>()),
  buscarVinculos: async () => respostaDeVinculo,
}));

const chamadasDeDecisao = vi.fn<(coCaso: string, decisao: string, motivo: string) => void>();
let respostaDeDecisao: Regulacao.DecisaoRegistrada | Error = { coCaso: 'NN-2026-ABCDEFGH', stCaso: 'NAO_RESOLVIDO' };

const { ErroApi } = await import('@/servicos/regulacao');

const CASO: DadosDoCaso = {
  coCaso: 'NN-2026-ABCDEFGH', stCaso: 'ANALISE', noBase: 'Base Centro',
  dtOcorrencia: '2026-09-30', hrOcorrencia: '22:15:00', qtCompletude: 64,
  dtPrazo: '2026-10-03', diasParaPrazo: 2,
  coOcorrenciaSamu: 'OC-123', dsLocal: 'Av. Sete, 100', dsDestino: null,
  atributos: [
    {
      coAtributo: 'SEXO', noAtributo: 'Sexo', coGrupo: 'FISICO', noGrupo: 'Características físicas',
      valor: 'Masculino', coProcedencia: 'OBSERVADO', dsProcedencia: 'Observado pela equipe',
      capturadoEm: '2026-10-01 01:20:00.000000', noAutor: 'Ana',
    },
    {
      coAtributo: 'TATUAGEM', noAtributo: 'Tatuagem', coGrupo: 'SINAIS', noGrupo: 'Sinais particulares',
      valor: 'Antebraço direito', coProcedencia: 'INFORMADO', dsProcedencia: 'Informado por terceiro',
      capturadoEm: '2026-10-01 01:25:00.000000', noAutor: 'Bruno',
    },
  ],
  historico: [{
    stAnterior: 'ENRIQUECIMENTO', stAtual: 'ANALISE', dsMotivo: 'enviado para a regulacao',
    ocorridaEm: '2026-10-01 02:00:00.000000', noAutor: null,
  }],
};

function abrir(coCaso = 'NN-2026-ABCDEFGH') {
  return render(
    <MemoryRouter initialEntries={[`/casos/${coCaso}`]}>
      <Routes>
        <Route path="/casos/:coCaso" element={<Caso />} />
        <Route path="/entrar" element={<p>tela de entrar</p>} />
        <Route path="/fila" element={<p>tela da fila</p>} />
      </Routes>
    </MemoryRouter>,
  );
}

describe('tela do caso', () => {
  beforeEach(() => chamadas.mockReset());

  it('mostra ocorrência, atributos por grupo com procedência e autor, e o histórico', async () => {
    resposta = CASO;
    abrir();

    expect(await screen.findByRole('heading', { name: 'NN-2026-ABCDEFGH' })).toBeInTheDocument();
    expect(chamadas).toHaveBeenCalledWith('NN-2026-ABCDEFGH');
    expect(screen.getByText('Av. Sete, 100')).toBeInTheDocument();
    expect(screen.getByText('Vence em 2 dias')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Características físicas' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Sinais particulares' })).toBeInTheDocument();
    expect(screen.getByText('Informado por terceiro')).toBeInTheDocument();
    expect(screen.getByText('Bruno')).toBeInTheDocument();
    // Carimbo em UTC exibido no horário da central.
    expect(screen.getByText('30/09/2026 22:20')).toBeInTheDocument();
    expect(screen.getByText('Sistema')).toBeInTheDocument();
  });

  it('(!) abrir o caso não compara: escore e candidatos só quando alguém pede', async () => {
    resposta = CASO;
    chamadasDeCandidatos.mockReset();
    abrir();
    await screen.findByRole('heading', { name: 'NN-2026-ABCDEFGH' });
    expect(screen.getByRole('button', { name: 'Comparar com desaparecidos' })).toBeInTheDocument();
    expect(chamadasDeCandidatos).not.toHaveBeenCalled();
    expect(screen.queryByText(/escore\s*\d/i)).not.toBeInTheDocument();
  });

  it('caso fora da fila: diz isso, sem detalhar', async () => {
    resposta = new ErroApi(404, 'x');
    abrir();
    expect(await screen.findByText(/não está na fila da regulação/)).toBeInTheDocument();
  });

  it('sessão encerrada: volta para entrar', async () => {
    resposta = new ErroApi(401, 'x');
    abrir();
    expect(await screen.findByText('tela de entrar')).toBeInTheDocument();
  });

  it('servidor fora: mostra o erro', async () => {
    resposta = new ErroApi(503, 'O servidor não respondeu agora. Tente de novo em instantes.');
    abrir();
    expect(await screen.findByRole('alert')).toHaveTextContent('O servidor não respondeu agora');
  });
});

const FOTO: Regulacao.Foto = {
  idMidia: 7, dsLegenda: null, nuTamanho: 63738, capturadaEm: '2026-10-02 18:32:30.000000',
  noAutor: 'Ana', url: 'https://loja.private.blob.vercel-storage.com/casos/x.jpg?sig=1',
  validaAte: '2026-10-02T18:42:30.000Z',
};

describe('tela do caso: fotos', () => {
  beforeEach(() => {
    chamadasDeFotos.mockReset();
    resposta = CASO;
    respostaDeFotos = [];
  });

  it('(!) abrir o caso nao carrega as fotos: so quando alguem pede', async () => {
    abrir();
    await screen.findByRole('heading', { name: 'NN-2026-ABCDEFGH' });
    expect(screen.getByText(/quem as vê fica registrado na trilha/)).toBeInTheDocument();
    expect(chamadasDeFotos).not.toHaveBeenCalled();
    expect(screen.queryByRole('img', { name: /^Foto / })).not.toBeInTheDocument();
  });

  it('"Mostrar fotos" carrega e mostra cada foto com autor, pela URL assinada', async () => {
    respostaDeFotos = [FOTO];
    const usuario = userEvent.setup();
    abrir();
    await usuario.click(await screen.findByRole('button', { name: 'Mostrar fotos' }));

    const img = await screen.findByRole('img', { name: 'Foto 7 do caso NN-2026-ABCDEFGH' });
    expect(chamadasDeFotos).toHaveBeenCalledWith('NN-2026-ABCDEFGH');
    expect(img).toHaveAttribute('src', FOTO.url);
    expect(img).toHaveAttribute('referrerpolicy', 'no-referrer');
    expect(screen.getByText(/Ana/, { selector: '.fotos-legenda' })).toBeInTheDocument();
  });

  it('caso sem foto diz isso', async () => {
    const usuario = userEvent.setup();
    abrir();
    await usuario.click(await screen.findByRole('button', { name: 'Mostrar fotos' }));
    expect(await screen.findByText('A equipe não anexou fotos neste caso.')).toBeInTheDocument();
  });

  it('(!) URL expirada: avisa e deixa carregar de novo', async () => {
    respostaDeFotos = [FOTO];
    const usuario = userEvent.setup();
    abrir();
    await usuario.click(await screen.findByRole('button', { name: 'Mostrar fotos' }));
    fireEvent.error(await screen.findByRole('img', { name: /^Foto / }));

    expect(await screen.findByText('O acesso às fotos expirou.')).toBeInTheDocument();
    await usuario.click(screen.getByRole('button', { name: 'Carregar de novo' }));
    expect(chamadasDeFotos).toHaveBeenCalledTimes(2);
  });

  it('erro ao buscar as fotos nao derruba o caso', async () => {
    respostaDeFotos = new ErroApi(503, 'O servidor não respondeu agora.');
    const usuario = userEvent.setup();
    abrir();
    await usuario.click(await screen.findByRole('button', { name: 'Mostrar fotos' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('O servidor não respondeu agora.');
    expect(screen.getByRole('heading', { name: 'NN-2026-ABCDEFGH' })).toBeInTheDocument();
  });
});

describe('tela do caso: decisão', () => {
  beforeEach(() => {
    chamadasDeDecisao.mockReset();
    resposta = CASO;
    respostaDeDecisao = { coCaso: 'NN-2026-ABCDEFGH', stCaso: 'NAO_RESOLVIDO' };
  });

  it('(!) não oferece "resolvido", e diz por quê', async () => {
    abrir();
    await screen.findByRole('heading', { name: 'Decisão' });
    expect(screen.getByRole('radio', { name: /Não resolvido/ })).toBeInTheDocument();
    expect(screen.getByRole('radio', { name: /Encaminhar à perícia/ })).toBeInTheDocument();
    expect(screen.queryByRole('radio', { name: /^Resolvido/ })).not.toBeInTheDocument();
    expect(screen.getByText(/fica resolvido\s+quando outra pessoa confirma/)).toBeInTheDocument();
  });

  it('(!) o botão só libera com decisão escolhida e motivo de pelo menos 10 caracteres', async () => {
    const usuario = userEvent.setup();
    abrir();
    const botao = await screen.findByRole('button', { name: 'Registrar decisão' });
    expect(botao).toBeDisabled();

    await usuario.click(screen.getByRole('radio', { name: /Encaminhar à perícia/ }));
    await usuario.type(screen.getByRole('textbox', { name: 'Motivo' }), 'curto');
    expect(botao).toBeDisabled();

    await usuario.type(screen.getByRole('textbox', { name: 'Motivo' }), ' demais, agora sim');
    expect(botao).toBeEnabled();
  });

  it('registra a decisão, confirma e leva de volta à fila', async () => {
    respostaDeDecisao = { coCaso: 'NN-2026-ABCDEFGH', stCaso: 'PERICIA' };
    const usuario = userEvent.setup();
    abrir();
    await usuario.click(await screen.findByRole('radio', { name: /Encaminhar à perícia/ }));
    await usuario.type(screen.getByRole('textbox', { name: 'Motivo' }), 'Tatuagem rara, sem candidato.');
    await usuario.click(screen.getByRole('button', { name: 'Registrar decisão' }));

    expect(chamadasDeDecisao).toHaveBeenCalledWith('NN-2026-ABCDEFGH', 'PERICIA', 'Tatuagem rara, sem candidato.');
    expect(await screen.findByText('Caso decidido: Em perícia.')).toBeInTheDocument();
    // O selo do topo acompanha a decisao.
    expect(screen.getByText('Em perícia', { selector: '.etiqueta' })).toBeInTheDocument();
    // US-33: a perícia segue na área própria, com a guia e o envio.
    expect(screen.getByRole('link', { name: 'Abrir o encaminhamento à perícia' }))
      .toHaveAttribute('href', '/pericias/NN-2026-ABCDEFGH');
    await usuario.click(screen.getByRole('link', { name: 'Voltar à fila' }));
    expect(screen.getByText('tela da fila')).toBeInTheDocument();
  });

  it('(!) outra estação decidiu antes: avisa, sem fingir que gravou', async () => {
    respostaDeDecisao = new ErroApi(409, 'x');
    const usuario = userEvent.setup();
    abrir();
    await usuario.click(await screen.findByRole('radio', { name: /Não resolvido/ }));
    await usuario.type(screen.getByRole('textbox', { name: 'Motivo' }), 'Buscas esgotadas sem candidato.');
    await usuario.click(screen.getByRole('button', { name: 'Registrar decisão' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Outra pessoa acabou de decidir este caso.');
    expect(screen.queryByText(/Caso decidido/)).not.toBeInTheDocument();
  });

  it.each([
    ['caso já fora da fila', new ErroApi(404, 'x'), 'Este caso já não está na fila da regulação.'],
    ['servidor fora', new ErroApi(500, 'O servidor não respondeu agora.'), 'O servidor não respondeu agora.'],
    ['sem rede', new TypeError('Failed to fetch'), 'Não foi possível registrar a decisão. Tente de novo.'],
  ])('%s: diz o motivo e mantém o que foi escrito', async (_nome, erro, texto) => {
    respostaDeDecisao = erro;
    const usuario = userEvent.setup();
    abrir();
    await usuario.click(await screen.findByRole('radio', { name: /Não resolvido/ }));
    await usuario.type(screen.getByRole('textbox', { name: 'Motivo' }), 'Buscas esgotadas sem candidato.');
    await usuario.click(screen.getByRole('button', { name: 'Registrar decisão' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(texto);
    expect(screen.getByRole('textbox', { name: 'Motivo' })).toHaveValue('Buscas esgotadas sem candidato.');
    expect(screen.queryByText(/Caso decidido/)).not.toBeInTheDocument();
  });
});

const PENDENTE: Vinculo.VinculoPendente = {
  propostoPor: 'Ana', propostoEm: '2026-10-02 13:00:00.000000', propostoPorMim: false, justificativa: null,
  candidato: {
    codigo: 'DES-2026-MARIA1', nome: 'Maria da Silva', dataDesaparecimento: '2026-09-01', localDesaparecimento: null,
    idadeNaOcorrencia: 30, fonte: 'Ligação', contato: 'Joana', telefone: null, escore: 90, itens: [],
  },
};

describe('tela do caso: vínculo (US-30)', () => {
  beforeEach(() => { respostaDeVinculo = { pendente: null, anteriores: [] }; });

  it('sem vínculo: candidatos e decisão, e nenhum painel de vínculo', async () => {
    resposta = CASO;
    abrir();
    await screen.findByRole('heading', { name: 'Candidatos' });
    expect(screen.getByRole('heading', { name: 'Decisão' })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Vínculo' })).not.toBeInTheDocument();
    expect(screen.getByText(/proponha o vínculo com um candidato no painel Candidatos/)).toBeInTheDocument();
  });

  it('(!) com vínculo aguardando conferência: só a conferência; candidatos e decisão somem', async () => {
    resposta = { ...CASO, stCaso: 'ADJUDICACAO' };
    respostaDeVinculo = { pendente: PENDENTE, anteriores: [] };
    abrir();
    expect(await screen.findByRole('heading', { name: 'Vínculo' })).toBeInTheDocument();
    expect(screen.getByRole('form', { name: 'Segunda conferência' })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Candidatos' })).not.toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Decisão' })).not.toBeInTheDocument();
  });
});
