import { expect } from '@playwright/test';
import type { Page, Route } from '@playwright/test';

/**
 * Respostas no formato que o identificasus-backend devolve de verdade
 * (sessao.controller.ts e regulacao.service.ts), conferidas contra a API local.
 * O navegador nunca chega ao backend nestes testes: cada rota é atendida aqui.
 */
export const SESSAO = {
  token: 'acesso-e2e',
  renovacao: 'renovacao-e2e',
  expiraEmSegundos: 900,
  coSessao: 'SES-E2E',
  st_expiracao: '2099-01-01T00:00:00.000Z',
  finalidade: 'ADJUDICACAO',
  usuario: { id: 50, no_usuario: 'Regulação de teste', ds_email: 'regulacao@example.org', perfis: ['REGULACAO'] },
  dispositivo: { co_dispositivo: 'APAR-HOM-0002', id_base: 1, no_base: 'Base Centro' },
};

/** Formato de indicadores.service.ts: `null` é "menos de 5". */
export const INDICADORES = {
  atendidos: 128, identificados: 46, procurados: 73, localizados: null,
  porMes: [3, 6, 8, 7, 11, 9, 14, 12, 16, 13, 18, 6].map((n, i) => ({
    mes: new Date(Date.UTC(2026, 1 + i, 1)).toISOString().slice(0, 7), atendidos: n < 5 ? null : n,
  })),
  dadosDeTeste: true, atualizadoEm: '2027-01-02T18:00:00.000Z',
};

export async function simularIndicadores(page: Page): Promise<void> {
  await page.route('**/api/indicadores', (r) => r.fulfill({ json: INDICADORES }));
}

export const RECUSA_CREDENCIAL = {
  sucesso: false,
  mensagem: 'E-mail ou senha incorretos',
  acao: 'Confira os dados e tente de novo',
};

export const FILA = [
  {
    coCaso: 'NN-2026-VENCIDO', stCaso: 'ADJUDICACAO', noBase: 'Base Subúrbio',
    dtOcorrencia: '2026-09-27', hrOcorrencia: '03:40:00', qtCompletude: 80,
    dtPrazo: '2026-09-29', diasParaPrazo: -2,
  },
  {
    coCaso: 'DEMO-REGUL-0001', stCaso: 'ANALISE', noBase: 'Base Centro',
    dtOcorrencia: '2026-09-30', hrOcorrencia: '22:15:00', qtCompletude: 55,
    dtPrazo: '2026-10-02', diasParaPrazo: 1,
  },
];

export const CASO = {
  ...FILA[1],
  coOcorrenciaSamu: 'OC-2026-000917',
  dsLocal: 'Av. Sete de Setembro, em frente ao nº 1200, Campo Grande',
  dsDestino: 'Hospital Geral do Estado',
  atributos: [
    {
      coAtributo: 'SEXO_APARENTE', noAtributo: 'Sexo aparente', coGrupo: 'FISICO',
      noGrupo: 'Características físicas', valor: 'Feminino', coProcedencia: 'OBSERVADO',
      dsProcedencia: 'Visto pela equipe durante o atendimento',
      capturadoEm: '2026-10-01 01:20:00.000000', noAutor: 'Equipe de teste',
    },
    {
      coAtributo: 'ESTATURA', noAtributo: 'Estatura aproximada', coGrupo: 'FISICO',
      noGrupo: 'Características físicas', valor: '1,72', coProcedencia: 'ESTIMADO',
      dsProcedencia: 'Inferido pela equipe, como idade e estatura',
      capturadoEm: '2026-10-01 01:22:00.000000', noAutor: 'Equipe de teste',
    },
    {
      coAtributo: 'OBJETO_PORTADO', noAtributo: 'Objeto portado', coGrupo: 'VESTUARIO',
      noGrupo: 'Vestuário e objetos', valor: 'Molho de chaves com chaveiro do Bahia',
      coProcedencia: 'INFORMADO', dsProcedencia: 'Relatado por terceiro: familiar, testemunha',
      capturadoEm: '2026-10-01 01:30:00.000000', noAutor: 'Outra pessoa da equipe',
    },
  ],
  historico: [
    { stAnterior: null, stAtual: 'ABERTO', dsMotivo: 'abertura em campo', ocorridaEm: '2026-10-01 01:15:00.000000', noAutor: 'Equipe de teste' },
    { stAnterior: 'ENRIQUECIMENTO', stAtual: 'ANALISE', dsMotivo: 'enviado para a regulacao', ocorridaEm: '2026-10-01 02:05:00.000000', noAutor: null },
  ],
};

export const DESAPARECIDA = {
  codigo: 'DES-2026-MARIA1', nome: 'Maria da Silva', dataNascimento: '1996-03-10', idade: null,
  sexo: 'F', racaCor: 'PARDA', estaturaCm: 170, tipagem: null, marcas: 'Tatuagem de borboleta no ombro',
  vestuario: null, dataDesaparecimento: '2026-09-01', localDesaparecimento: 'Liberdade',
  fonte: 'Ligação da filha', contato: 'Joana (filha)', telefone: '(71) 99999-0000', situacao: 'PROCURADO',
  cadastradoPor: 'Regulação de teste', cadastradoEm: '2026-09-02 13:00:00.000000',
};

/** Formato de desaparecidos.service.ts (candidatos), para o CASO acima. */
export const CANDIDATOS = {
  coCaso: CASO.coCaso,
  avaliados: 2,
  comparavel: true,
  candidatos: [
    {
      codigo: DESAPARECIDA.codigo, nome: DESAPARECIDA.nome, dataDesaparecimento: DESAPARECIDA.dataDesaparecimento,
      localDesaparecimento: DESAPARECIDA.localDesaparecimento, idadeNaOcorrencia: 30, fonte: DESAPARECIDA.fonte,
      contato: DESAPARECIDA.contato, telefone: DESAPARECIDA.telefone, escore: 100,
      itens: [
        { coAtributo: 'SEXO_APARENTE', noAtributo: 'Sexo aparente', valorCaso: 'Feminino', coProcedenciaCaso: 'OBSERVADO', valorCandidato: 'Feminino', resultado: 'COMPATIVEL', peso: 3 },
        { coAtributo: 'ESTATURA', noAtributo: 'Estatura aproximada', valorCaso: '1,72', coProcedenciaCaso: 'ESTIMADO', valorCandidato: '170 cm', resultado: 'COMPATIVEL', peso: 1 },
        { coAtributo: 'MARCA_IDENTIFICADORA', noAtributo: 'Marca identificadora', valorCaso: null, coProcedenciaCaso: null, valorCandidato: DESAPARECIDA.marcas, resultado: 'NAO_PONTUA', peso: 0 },
      ],
    },
    {
      codigo: 'DES-2026-JOSE22', nome: 'José Santos', dataDesaparecimento: '2026-08-15',
      localDesaparecimento: null, idadeNaOcorrencia: 52, fonte: 'BO 456/2026', contato: 'Ana (esposa)',
      telefone: null, escore: 25,
      itens: [
        { coAtributo: 'SEXO_APARENTE', noAtributo: 'Sexo aparente', valorCaso: 'Feminino', coProcedenciaCaso: 'OBSERVADO', valorCandidato: 'Masculino', resultado: 'INCOMPATIVEL', peso: 3 },
      ],
    },
  ],
};

/** Proposta aberta por outra pessoa, como vinculo.service.ts a manda para quem confere: sem justificativa. */
export const PROPOSTA_DE_OUTRA_PESSOA = {
  propostoPor: 'Ana da Regulação',
  propostoEm: '2026-10-02 13:00:00.000000',
  propostoPorMim: false,
  justificativa: null,
  candidato: CANDIDATOS.candidatos[0],
};

/** Responde 401 se a requisição não trouxer o token da sessão simulada. */
function exigeToken(r: Route): boolean {
  if (r.request().headers().authorization === `Bearer ${SESSAO.token}`) return true;
  void r.fulfill({ status: 401, json: { mensagem: 'Sessão inválida' } });
  return false;
}

/**
 * Backend da regulação simulado: sessão, fila, um caso, seus candidatos e o
 * cadastro de desaparecidos. O cadastro guarda o que a tela manda, para a
 * lista seguinte mostrar, como o servidor faria.
 */
export async function simularBackend(
  page: Page, opcoes: { vinculoPendente?: typeof PROPOSTA_DE_OUTRA_PESSOA; laudoDeOutraPessoa?: boolean } = {},
): Promise<void> {
  // Cópia: o PATCH e o laudo mudam a situação, e o objeto exportado vale para todos os testes do worker.
  const desaparecidos = [{ ...DESAPARECIDA }];
  // Vínculo do CASO: propor abre (como "minha" proposta); conferir fecha.
  let pendente: Record<string, unknown> | null = opcoes.vinculoPendente ?? null;
  let stCaso = pendente ? 'ADJUDICACAO' : CASO.stCaso;
  const anteriores: Array<Record<string, unknown>> = [];
  await page.route('**/api/regulacao/casos/*/vinculo', async (r) => {
    if (!exigeToken(r)) return;
    if (r.request().method() === 'POST') {
      const corpo = r.request().postDataJSON() as { codigoDesaparecido: string; justificativa: string };
      const candidato = CANDIDATOS.candidatos.find((c) => c.codigo === corpo.codigoDesaparecido);
      pendente = {
        propostoPor: SESSAO.usuario.no_usuario, propostoEm: '2026-10-02 14:00:00.000000',
        propostoPorMim: true, justificativa: corpo.justificativa, candidato,
      };
      stCaso = 'ADJUDICACAO';
      return r.fulfill({ status: 201, json: { coCaso: CASO.coCaso, stCaso } });
    }
    return r.fulfill({ json: { pendente, anteriores } });
  });
  await page.route('**/api/regulacao/casos/*/vinculo/retirada', async (r) => {
    if (!exigeToken(r) || !pendente) return;
    const { justificativa } = r.request().postDataJSON() as { justificativa: string };
    const candidato = pendente.candidato as { codigo: string; nome: string };
    anteriores.unshift({
      codigoDesaparecido: candidato.codigo, nomeDesaparecido: candidato.nome, situacao: 'RETIRADO',
      propostoPor: pendente.propostoPor, propostoEm: pendente.propostoEm, justificativaProposta: pendente.justificativa,
      conferidoPor: pendente.propostoPor, conferidoEm: '2026-10-02 14:30:00.000000', justificativaConferencia: justificativa,
    });
    pendente = null;
    stCaso = 'ANALISE';
    return r.fulfill({ json: { coCaso: CASO.coCaso, stCaso } });
  });
  await page.route('**/api/regulacao/casos/*/vinculo/conferencia', async (r) => {
    if (!exigeToken(r)) return;
    const { decisao } = r.request().postDataJSON() as { decisao: string };
    pendente = null;
    stCaso = decisao === 'CONFIRMAR' ? 'RESOLVIDO' : 'ANALISE';
    return r.fulfill({ json: { coCaso: CASO.coCaso, stCaso } });
  });
  await page.route('**/api/regulacao/desaparecidos', async (r) => {
    if (!exigeToken(r)) return;
    if (r.request().method() === 'POST') {
      const corpo = r.request().postDataJSON() as Record<string, unknown>;
      const codigo = `DES-2026-NOVO${desaparecidos.length}`;
      desaparecidos.unshift({
        ...DESAPARECIDA, ...corpo, codigo, situacao: 'PROCURADO',
      } as typeof DESAPARECIDA);
      return r.fulfill({ status: 201, json: { codigo } });
    }
    return r.fulfill({ json: desaparecidos });
  });
  await page.route('**/api/regulacao/desaparecidos/*', async (r) => {
    if (!exigeToken(r)) return;
    const codigo = decodeURIComponent(new URL(r.request().url()).pathname.split('/').pop() ?? '');
    const alvo = desaparecidos.find((d) => d.codigo === codigo);
    if (!alvo) return r.fulfill({ status: 404, json: { mensagem: 'Desaparecido não encontrado.' } });
    Object.assign(alvo, r.request().postDataJSON());
    return r.fulfill({ status: 204 });
  });
  await simularIndicadores(page);
  // Perícia (US-33): o mesmo CASO, já encaminhado; envio e laudo ficam guardados.
  let pericia: Record<string, unknown> | null = null;
  let stPericia = 'PERICIA';
  const casoEmPericia = () => ({
    caso: { ...CASO, stCaso: stPericia },
    encaminhamento: { motivo: 'Tatuagem rara, sem candidato.', por: 'Carla Reguladora', em: '2026-10-02 15:00:00.000000' },
    pericia,
  });
  await page.route('**/api/regulacao/pericias', (r) => exigeToken(r) && r.fulfill({
    json: stPericia === 'PERICIA'
      ? [{ coCaso: CASO.coCaso, noBase: CASO.noBase, dtOcorrencia: CASO.dtOcorrencia, hrOcorrencia: CASO.hrOcorrencia,
        encaminhadoEm: '2026-10-02 15:00:00.000000',
        envio: pericia ? { unidade: pericia.unidade, protocolo: pericia.protocolo, dataEnvio: pericia.dataEnvio } : null,
        aguardandoConferencia: (pericia?.laudo as { aguardandoConferencia?: boolean } | null | undefined)?.aguardandoConferencia ?? false }]
      : [],
  }));
  await page.route('**/api/regulacao/pericias/*', (r) => exigeToken(r) && r.fulfill({ json: casoEmPericia() }));
  await page.route('**/api/regulacao/pericias/*/envio', async (r) => {
    if (!exigeToken(r)) return;
    pericia = { ...(r.request().postDataJSON() as object), enviadoPor: SESSAO.usuario.no_usuario, laudo: null };
    return r.fulfill({ status: 204 });
  });
  await page.route('**/api/regulacao/pericias/*/laudo', async (r) => {
    if (!exigeToken(r) || !pericia) return;
    const l = r.request().postDataJSON() as Record<string, string | null>;
    // Laudo que identifica espera outra pessoa (RN-10): o caso continua em perícia.
    stPericia = l.resultado === 'IDENTIFICADO' ? 'PERICIA' : 'NAO_RESOLVIDO';
    const ligada = desaparecidos.find((d) => d.codigo === l.codigoDesaparecido);
    pericia = {
      ...pericia,
      laudo: {
        resultado: l.resultado, numero: l.numeroLaudo, data: l.dataLaudo, codigoDesaparecido: l.codigoDesaparecido,
        nomeIdentificado: ligada?.nome ?? l.nomeIdentificado, observacao: l.observacao, registradoPor: SESSAO.usuario.no_usuario,
        arquivo: null, registradoEm: '2026-10-10 14:00:00.000000', registradoPorMim: !opcoes.laudoDeOutraPessoa,
        aguardandoConferencia: l.resultado === 'IDENTIFICADO', conferencia: null,
      },
    };
    return r.fulfill({ json: { coCaso: CASO.coCaso, stCaso: stPericia } });
  });
  await page.route('**/api/regulacao/pericias/*/laudo/conferencia', async (r) => {
    if (!exigeToken(r) || !pericia?.laudo) return;
    const c = r.request().postDataJSON() as { decisao: string; justificativa: string };
    const laudo = pericia.laudo as Record<string, string | null>;
    const conferida = { por: 'Caio Regulador', em: '2026-10-11 10:00:00.000000', justificativa: c.justificativa };
    if (c.decisao === 'CONFIRMAR') {
      stPericia = 'RESOLVIDO';
      const ligada = desaparecidos.find((d) => d.codigo === laudo.codigoDesaparecido);
      if (ligada) ligada.situacao = 'LOCALIZADO';
      pericia = { ...pericia, laudo: { ...laudo, aguardandoConferencia: false, conferencia: conferida } };
    } else {
      pericia = {
        ...pericia, laudo: null,
        laudosRecusados: [{ numero: laudo.numero, data: laudo.data, nomeIdentificado: laudo.nomeIdentificado,
          registradoPor: laudo.registradoPor, conferidoPor: conferida.por, conferidoEm: conferida.em, justificativa: c.justificativa }],
      };
    }
    return r.fulfill({ json: { coCaso: CASO.coCaso, stCaso: stPericia } });
  });
  // Laudo digitalizado: o protocolo do SDK do Blob (token na API, PUT direto
  // em vercel.com/api/blob) e o anexo, que guarda o que chegou.
  let laudoEnviado: { caminho: string; tipo: string; tamanho: number } | null = null;
  await page.route('**/api/regulacao/laudos/upload', async (r) => {
    const corpo = r.request().postDataJSON() as { type: string; payload: { pathname: string } };
    if (corpo.type !== 'blob.generate-client-token' || !r.request().headers()['authorization']) {
      return r.fulfill({ status: 401, json: { mensagem: 'Sessão não autorizada' } });
    }
    const token = `vercel_blob_client_storefalso_${Buffer.from(JSON.stringify({ pathname: corpo.payload.pathname })).toString('base64')}`;
    return r.fulfill({ json: { type: 'blob.generate-client-token', clientToken: token } });
  });
  await page.route('https://vercel.com/api/blob/**', async (r) => {
    const pathname = new URL(r.request().url()).searchParams.get('pathname') ?? '';
    const tamanho = r.request().postDataBuffer()?.length ?? 0;
    laudoEnviado = { caminho: pathname, tipo: r.request().headers()['x-content-type'] ?? 'application/pdf', tamanho };
    return r.fulfill({ json: {
      url: `https://storefalso.private.blob.vercel-storage.com/${pathname}`,
      downloadUrl: `https://storefalso.private.blob.vercel-storage.com/${pathname}?download=1`,
      pathname, contentType: laudoEnviado.tipo, contentDisposition: 'inline',
    } });
  });
  await page.route('**/api/regulacao/pericias/*/laudo/arquivo', async (r) => {
    if (!exigeToken(r) || !pericia?.laudo) return;
    if (r.request().method() === 'GET') {
      return r.fulfill({ json: { url: 'https://storefalso.private.blob.vercel-storage.com/assinado', validaAte: '2026-12-27T13:10:00Z' } });
    }
    const { caminho } = r.request().postDataJSON() as { caminho: string };
    if (!laudoEnviado || laudoEnviado.caminho !== caminho) {
      return r.fulfill({ status: 400, json: { mensagem: 'O arquivo não chegou ao armazenamento. Envie de novo.' } });
    }
    const arquivo = { tipo: laudoEnviado.tipo, tamanho: laudoEnviado.tamanho, anexadoPor: SESSAO.usuario.no_usuario, anexadoEm: '2026-12-27 13:00:00.000000' };
    pericia = { ...pericia, laudo: { ...(pericia.laudo as object), arquivo } };
    return r.fulfill({ json: arquivo });
  });
  // RNDS: desligada, com um caso parado por falta de CPF/CNS.
  const eventosRnds = [
    { coCaso: CASO.coCaso, situacao: 'SEM_IDENTIFICADOR', tentativas: 0, proximaTentativa: null,
      ultimoErro: 'A pessoa identificada não tem CPF nem CNS no cadastro de desaparecidos.', codigoRnds: null,
      criadoEm: '2026-10-02 15:00:00.000000', enviadoEm: null },
  ];
  await page.route('**/api/regulacao/rnds', (r) => exigeToken(r) && r.fulfill({
    json: {
      habilitada: false, ambiente: 'homologacao', erroDeConfiguracao: null,
      resumo: {
        PENDENTE: eventosRnds.filter((e) => e.situacao === 'PENDENTE').length, ENVIADO: 0,
        SEM_IDENTIFICADOR: eventosRnds.filter((e) => e.situacao === 'SEM_IDENTIFICADOR').length, ERRO: 0,
      },
      eventos: eventosRnds,
    },
  }));
  await page.route('**/api/regulacao/rnds/*/reenvio', (r) => {
    if (!exigeToken(r)) return;
    for (const e of eventosRnds) Object.assign(e, { situacao: 'PENDENTE', ultimoErro: null, proximaTentativa: '2026-10-02 15:10:00.000000' });
    return r.fulfill({ status: 204 });
  });
  await page.route('**/api/regulacao/casos/*/candidatos', (r) => exigeToken(r) && r.fulfill({ json: CANDIDATOS }));
  await page.route('**/api/sessao', (r) =>
    r.request().method() === 'DELETE'
      ? r.fulfill({ status: 204 })
      : r.fulfill({ json: SESSAO }));
  await page.route('**/api/regulacao/fila', (r) => exigeToken(r) && r.fulfill({ json: FILA }));
  await page.route('**/api/regulacao/casos/*', (r) => {
    if (!exigeToken(r)) return;
    const pedido = decodeURIComponent(new URL(r.request().url()).pathname.split('/').pop() ?? '');
    return pedido === CASO.coCaso
      ? r.fulfill({ json: { ...CASO, stCaso } })
      : r.fulfill({ status: 404, json: { mensagem: 'Caso não encontrado na fila da regulação.' } });
  });
}

/** Entra pela tela, como a pessoa faria. */
export async function entrarPelaTela(page: Page, caminho = '/entrar'): Promise<void> {
  await page.goto(caminho);
  await page.getByLabel('E-mail').fill('regulacao@example.org');
  await page.getByLabel('Senha').fill('senha-de-teste-e2e');
  await page.getByLabel('Código da estação').fill('apar-hom-0002');
  await page.getByRole('button', { name: 'Entrar' }).click();
}

export async function naFila(page: Page): Promise<void> {
  await expect(page).toHaveURL(/\/fila$/);
  await expect(page.getByRole('heading', { name: 'Fila da regulação' })).toBeVisible();
}
