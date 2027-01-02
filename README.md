# IdentificaSUS — console da Central de Regulação

[![CI](https://github.com/andreluizrezende/identificasus-web/actions/workflows/ci.yml/badge.svg)](https://github.com/andreluizrezende/identificasus-web/actions/workflows/ci.yml)

Aplicação web, para computador, em que a Central de Regulação do SAMU 192
Salvador trabalha os casos de pessoas não identificadas que chegaram do campo.
É o lugar onde se decide vínculo, e por isso é o único módulo que vai mostrar
comparação de candidatos (o app de campo é proibido de mostrar,
regra `campo-nao-importa-motor` do `identificasus-app`).

| Repositório | Papel |
|---|---|
| `identificasus-app` | PWA/APK de captura em campo, nas bases e viaturas |
| `identificasus-web` | este console, nas estações da central |
| `identificasus-backend` | API NestJS que os dois consomem |

## O que já existe

| Tela | Rota | API |
|---|---|---|
| Entrar, com a operação em números | `/entrar` | `POST /api/sessao`, `GET /api/indicadores` |
| Fila da regulação | `/fila` | `GET /api/regulacao/fila` |
| Detalhe do caso | `/casos/:coCaso` | `GET /api/regulacao/casos/:coCaso` |
| Fotos do caso (no detalhe, sob pedido) | `/casos/:coCaso` | `GET /api/regulacao/casos/:coCaso/fotos` |
| Decisão do caso (no detalhe) | `/casos/:coCaso` | `POST /api/regulacao/casos/:coCaso/decisao` |
| Candidatos do caso (no detalhe, sob pedido) | `/casos/:coCaso` | `GET /api/regulacao/casos/:coCaso/candidatos` |
| Vínculo e segunda conferência (no detalhe) | `/casos/:coCaso` | `GET/POST /api/regulacao/casos/:coCaso/vinculo`, `POST .../vinculo/conferencia`, `POST .../vinculo/retirada` |
| Desaparecidos | `/desaparecidos` | `GET/POST /api/regulacao/desaparecidos`, `PATCH .../:codigo` |
| Em perícia | `/pericias` | `GET /api/regulacao/pericias` |
| Caso em perícia: guia, envio e laudo | `/pericias/:coCaso` | `GET /api/regulacao/pericias/:coCaso`, `POST .../envio`, `POST .../laudo`, `POST .../laudo/conferencia` |
| Laudo digitalizado (no caso em perícia) | `/pericias/:coCaso` | `POST /api/regulacao/laudos/upload` (token do Blob), `POST/GET .../pericias/:coCaso/laudo/arquivo` |
| Publicação na RNDS | `/rnds` | `GET /api/regulacao/rnds`, `POST .../envio`, `POST .../:coCaso/reenvio` |
| Primeiro acesso ou senha esquecida | `/recuperar-senha` | `POST /api/sessao/recuperacao` e `.../confirmacao` |
| Administração: profissionais | `/admin/profissionais` | `GET/POST /api/admin/profissionais`, `PATCH .../:id` |
| Administração: aparelhos e estações | `/admin/aparelhos` | `GET/POST /api/admin/aparelhos`, `POST .../:codigo/revogar` |

**Duas áreas, pela finalidade da conta.** Conta `ADJUDICACAO` entra na fila e
nos casos; conta `ADMINISTRACAO`, no cadastro. Uma não abre a área da outra (o
backend recusa com 403, e a tela leva cada uma ao início da sua). Conta de
campo continua recusada no login.

- **Cadastro sem senha:** a administração nunca define nem vê a senha de
  ninguém. A conta nasce sem senha, a lista mostra "aguardando primeiro
  acesso", e a pessoa define a dela em "Primeiro acesso" com o código enviado
  ao e-mail. Ninguém desativa a própria conta. Nada se apaga: profissional sai
  desativado, aparelho sai revogado (com motivo; sem volta pela tela).

- **Fila:** casos em `ANALISE` ou `ADJUDICACAO`, do prazo mais apertado para o
  mais folgado. O caso entra na fila quando a equipe fecha a captura no
  app de campo (decisão de 02/10/2026; `db/09` no backend). O prazo é de 3 dias
  corridos a partir da entrada na fila (decisão de 26/12/2026), gravado pelo
  backend quando o caso chega em `ANALISE`; até 2 dias aparece como
  "próximo". Caso sem prazo, se houver, vai para o fim da fila. Mostra só código, estado, base, data, completude e prazo
  (minimização, LGPD art. 6º, III).
- **Detalhe:** local e destino da ocorrência, atributos agrupados como no
  protocolo, com procedência (observado, informado, estimado), autor e hora de
  cada um, e o histórico de estados. Caso ainda em campo ou já decidido
  responde como "não está na fila".
- Cada consulta da fila e cada abertura de caso ficam na trilha de auditoria
  (`mob_auditoria`, finalidade `ADJUDICACAO`), gravadas pelo backend.

- **Fotos:** só carregam quando alguém clica em "Mostrar fotos" (ver foto vai
  para a trilha). Cada uma vem do store privado por uma URL assinada que vale
  10 minutos.
- **Desaparecidos:** quem a central procura, cadastrado aqui a partir de
  familiar que liga, boletim de ocorrência ou outra fonte (obrigatória, com um
  contato). Sexo, raça/cor e tipagem usam os códigos do protocolo de campo.
  Quem foi encontrado sai como "localizado", cadastro errado como
  "encerrado", e dá para voltar a procurar; nada se apaga. É a aba
  "Desaparecidos" da barra.
- **Candidatos (US-29):** só aparecem quando alguém clica em "Comparar com
  desaparecidos" (comparar vai para a trilha, com os candidatos mostrados).
  Até 20 procurados que sumiram até a data da ocorrência, do maior escore para
  o menor. Cada um abre **lado a lado** com o caso, item a item, com a
  procedência do dado de campo. O escore (0 a 100) só ordena: sexo,
  faixa etária, estatura, tipagem e raça/cor, pesados pela procedência.
  Marcas e vestuário são texto livre, não pontuam, e a tela pede para comparar
  a olho. A regra completa está no README do backend.
- **Vínculo (US-30):** no candidato aberto, "Propor vínculo" pede uma
  justificativa e manda para a **segunda conferência**: o caso fica "Em
  adjudicação", e candidatos e decisão somem até alguém conferir. Outra
  pessoa (quem propôs não pode) vê o caso e o candidato lado a lado, **sem a
  justificativa de quem propôs**, e confirma ou recusa com a própria.
  Confirmado, o caso fica "Resolvido" e a pessoa sai dos procurados;
  recusado, volta para a fila. Antes da conferência, quem propôs pode
  **retirar a proposta** com justificativa, e o caso volta para a fila. Propostas
  anteriores (conferidas ou retiradas) aparecem com as duas
  justificativas.
- **Decisão:** "Não resolvido" ou "Encaminhar à perícia", com motivo
  obrigatório (10 a 300 caracteres) que vai para o histórico com o autor. O
  caso sai da fila. Se outra estação decidiu antes, a tela avisa (409).
- **Perícia (US-33):** a aba "Perícia" lista os casos encaminhados, primeiro
  os que ainda não foram enviados. No caso, **"Imprimir guia"** imprime só a
  guia de encaminhamento (ocorrência, decisão com motivo e autor, atributos de
  campo, campos de assinatura); a tela inteira é a guia, e o CSS de impressão
  esconde o resto. Depois a central registra o **envio** (unidade, protocolo,
  data) e, quando o laudo volta, o **resultado**: identificado, ligando a
  pessoa ao cadastro de desaparecidos (que sai como localizado) ou só com o
  nome do laudo; sem identificação, "Não resolvido". Laudo que identifica
  espera **outra pessoa** conferir (RN-10): quem registrou vê só o aviso;
  confirmado, o caso fica "Resolvido"; recusado, o laudo fica listado com a
  justificativa e o registro é refeito. Não há integração com o IML: protocolo e laudo vêm dos
  documentos.
- **Laudo digitalizado:** com o laudo registrado, a central anexa o arquivo
  (PDF, JPG ou PNG, até 20 MB). O navegador envia direto ao Blob privado,
  com token emitido pelo backend, que confere tipo e tamanho no próprio Blob
  antes de gravar. Um arquivo por laudo, sem troca. "Abrir laudo" pede uma
  URL assinada de 10 minutos e abre numa aba nova; abrir vai para a trilha.

- **RNDS:** cada caso resolvido vira um registro de atendimento para a RNDS,
  identificado pelo CPF ou CNS que o cadastro de desaparecidos passa a pedir
  (opcionais, com dígito verificador conferido na tela). A aba "RNDS" mostra
  se a publicação está ligada, a contagem e cada caso: na fila, enviado, sem
  CPF/CNS ou com erro. "Tentar de novo" devolve à fila os parados (por
  exemplo, depois de acrescentar o CPF); "Enviar agora" aparece só com a
  publicação ligada. O envio é do servidor; hoje ela está **desligada**, à
  espera do credenciamento no DATASUS (ver o README do backend).

Manual de quem usa: [`docs/manual-do-usuario.md`](docs/manual-do-usuario.md).
Visão do sistema inteiro: `docs/` do `identificasus-backend`.

## Stack

React 18 · Vite 7 · TypeScript strict · Zod · React Router 7 · Vitest ·
Testing Library · Playwright · dependency-cruiser

Sem PWA e sem modo offline, de propósito (ver `vite.config.ts`): a central
trabalha com rede, e cache de dado de caso numa estação compartilhada seria só
risco.

## Rodar

Requer Node na versão fixada em `.nvmrc` (22+) e o `identificasus-backend`
rodando.

```bash
npm install
npm run dev               # http://localhost:5174 (5173 é do app de campo)
```

O Vite repassa `/api` para `http://localhost:3000`. Se o backend estiver em
outra porta (nesta máquina ele roda na 3001, ver `.env` do backend):

```bash
VITE_API_ALVO=http://localhost:3001 npm run dev
```

### Conta para entrar em desenvolvimento

No backend, `npm run semear-ambiente-local` cria duas contas de teste. A do
console é a de finalidade `ADJUDICACAO` (e-mail e senha no próprio script,
`scripts/semear-ambiente-local.ts`). O **código da estação** é um dos
aparelhos de `db/04_homologacao.sql`, por exemplo `APAR-HOM-0002`.

> **A conta de campo não entra no console.** A finalidade é da conta
> (`mob_usuario.co_finalidade`), e toda rota da regulação exige
> `ADJUDICACAO`. Uma conta `ASSISTENCIAL` recebe "Seu acesso não é da Central
> de Regulação".

| Comando | O que faz |
|---|---|
| `npm run dev` | servidor de desenvolvimento |
| `npm run build` | typecheck + build de produção |
| `npm run typecheck` | checagem de tipos (inclui `e2e/`) |
| `npm run lint` | ESLint |
| `npm run lint:arquitetura` | fronteiras de módulo (dependency-cruiser) |
| `npm test` | testes de unidade (Vitest + Testing Library) |
| `npm run e2e` | testes de interface (Playwright, Chromium, 1366×768) |

## Testes

**Unidade** (`src/**/*.test.ts(x)`), em jsdom:

| Arquivo | Cobre |
|---|---|
| `cabecalhos-de-seguranca.test.ts` | CSP e demais cabeçalhos do `vercel.json`, destino do `/api`, páginas sem script embutido |
| `dominio/prazo.test.ts`, `dominio/datas.test.ts` | texto e cor do prazo, nomes dos estados, horário de Salvador |
| `servicos/sessao.test.ts` | entrar, `sessionStorage`, renovação única, sair sem rede |
| `servicos/api.test.ts` | token no cabeçalho, renovação e repetição no 401, validação Zod |
| `servicos/administracao.test.ts`, `servicos/recuperacao.test.ts` | URLs e corpo dos cadastros e da recuperação de senha, recusas do servidor |
| `rotas.test.tsx` | toda rota classificada (pública, regulação ou administração); senha esquecida abre sem sessão |
| `servicos/regulacao.test.ts` | URLs, código codificado, escore e candidatos descartados pelo esquema do detalhe |
| `servicos/desaparecidos.test.ts` | URLs, PATCH com 204, escore fora de 0 a 100 e resultado desconhecido recusados |
| `servicos/vinculo.test.ts` | URLs da proposta e da conferência, justificativa aparada, situação desconhecida recusada |
| `servicos/rnds.test.ts`, `dominio/documentos.test.ts` | URLs do painel, do envio e do reenvio; situação desconhecida recusada; dígitos de CPF e CNS |
| `servicos/pericia.test.ts` | URLs da lista, do caso, do envio (204) e do laudo; resultado desconhecido recusado |
| `telas/*.test.tsx` | Entrar, RecuperarSenha, Fila, Caso (fotos e decisão), Candidatos (só sob pedido, lado a lado, proposta de vínculo), Vinculo (conferência às cegas, 403 e 404, retirada por quem propôs, propostas anteriores), Desaparecidos (cadastro, correção, situação), Pericias e Pericia (guia, impressão, envio, laudo com e sem identificação, só procurados na lista), Rnds (desligada, sem certificado, reenvio, enviar agora), CPF/CNS no cadastro e admin/: estados de carga, erro, 401, 404 e 409 |
| `componentes/componentes.test.tsx` | `Protegida` e `Moldura` (abas de cada área) |

**Interface** (`e2e/`), com Playwright. O backend é simulado com `page.route`
(`e2e/apoio.ts`), com respostas no formato real da API: os testes não dependem
de API nem de banco no ar.

| Arquivo | Cobre |
|---|---|
| `seguranca.spec.ts` | a versão compilada sob os cabeçalhos de produção; senha e sessão no navegador |
| `acessibilidade.spec.ts` | nome dos controles, contraste e título de cada tela (administração em `administracao.spec.ts`) |
| `entrar-e-sair.spec.ts` | recusa, pedido de entrada, sessão só na aba, volta ao caso depois de entrar, sair |
| `fila-e-caso.spec.ts` | fila, detalhe do caso, caso fora da fila, sessão encerrada, navegação por teclado |
| `candidatos-e-desaparecidos.spec.ts` | comparação só sob pedido, candidato lado a lado (também pelo teclado), cadastro de desaparecido e "localizado", proposta de vínculo, retirada por quem propôs, segunda conferência às cegas (confirmar e recusar) |
| `decisao.spec.ts` | decisão do caso, com motivo, caso já decidido em outra estação e fotos só sob pedido |
| `administracao.spec.ts` | profissionais e aparelhos: cadastro, alteração e revogação |
| `recuperar-senha.spec.ts` | pedido do código, erro e senha nova; política de privacidade sem sessão |
| `rnds.spec.ts` | aba RNDS desligada, caso sem CPF/CNS devolvido à fila, CPF e CNS no cadastro |
| `pericia.spec.ts` | aba Perícia, guia com os dados do caso, envio com protocolo, laudo identificado (espera a segunda conferência; confirmado, resolvido e pessoa localizada) e sem identificação |

> **Dublê de serviço nos testes de tela é função comum, e não `vi.fn` que
> devolve promessa rejeitada.** O Vitest 4 acompanha a promessa devolvida pelo
> `vi.fn`, e a rejeição aparece como "não tratada" mesmo com a tela pegando o
> erro. Ver o comentário em `telas/Caso.test.tsx`.

## CI

`.github/workflows/ci.yml` é o mesmo do `identificasus-app`: roda a cada push
na `main` e em todo pull request, dentro da imagem oficial do Playwright, com o
Node do `.nvmrc`. Typecheck, lint, lint de arquitetura, testes de unidade,
build e testes de interface.

**Para atualizar o Playwright**, mude no mesmo commit a versão de
`@playwright/test` no `package.json` (fixa, sem `^`) e `container.image` e
`VERSAO_DA_IMAGEM` no `ci.yml`. Se divergirem, o CI para com uma mensagem
dizendo isso.

## Estrutura

```
src/
├── dominio/       regras puras: prazo, datas, nomes de estado
├── servicos/      sessão, cliente HTTP, regulação, desaparecidos, vínculo e administração (Zod em toda resposta)
├── componentes/   Moldura (barra do console) e Protegida (exige sessão)
├── telas/         Entrar, RecuperarSenha, Fila, Caso, Candidatos, Vinculo, Desaparecidos, Pericias, Pericia, Rnds; admin/ Profissionais e Aparelhos
└── estilos/       tokens (iguais aos do app de campo: mude nos dois), fonte embutida e CSS global
e2e/               testes de interface e o backend simulado
```

`public/` tem os emblemas do SAMU e a **política de privacidade do app**
(`privacidade.html`), publicada junto com o console porque o Google Play exige
um endereço público.

Em produção (`vercel.json`), `/api` é repassado para o backend na mesma origem:
proxy, e não CORS, como no app. O mesmo arquivo define os cabeçalhos de
segurança: CSP sem script inline, bloqueio de enquadramento, `nosniff`, sem
referência, e câmera e localização negadas.

## Produção

Publicado em **https://identificasus.iabiohub.com** (também em https://identificasus-web.vercel.app) (projeto
`identificasus-web` na Vercel, ligado a este repositório: push na `main`
publica sozinho). Não há variável de ambiente: o endereço do backend está no
`vercel.json`, e o console não guarda segredo nenhum.

O backend escolhe o banco pela finalidade, e a do console é ADJUDICACAO: sem
`DATABASE_URL_ADJUDICACAO` em Production no projeto do backend, toda rota da
regulação responde 500; sem `DATABASE_URL_ADMINISTRACAO`, toda rota do cadastro.
Cada uma usa o próprio usuário de banco (`nri_adjudicacao` e
`nri_administracao`).

As estações entram com o código cadastrado em `mob_dispositivo`. Enquanto a
SMS não manda a lista oficial, vale o de homologação: `APAR-HOM-0005`.

## Regras que o código precisa preservar

**Sessão em `sessionStorage`, nunca em `localStorage`.** A estação da central é
compartilhada por turno. Fechar a aba encerra o acesso no navegador, e quem
senta depois não herda a sessão de quem saiu sem clicar em "Sair". Um teste de
unidade e dois de interface falham se isso mudar.

**"Sair" tira o acesso desta tela já.** A sessão local é apagada antes de
avisar o servidor, e sai mesmo sem rede.

**Telas não falam com a rede direto.** Passam por `servicos/`, onde a resposta
é validada com Zod antes de virar dado de tela (regra `telas-sem-fetch-direto`).
O esquema descarta o que não conhece: um campo de escore que aparecesse na
resposta não chegaria à tela sem alguém mudar o contrato de propósito.

**O domínio é folha.** `dominio/` não importa tela, serviço nem componente
(regra `dominio-e-folha`).

**Redirecionamento só para caminho interno.** O "voltar para onde ia" depois
de entrar aceita só caminho que começa com uma barra e não com duas. Endereço
externo cai na fila.

**Horário da central.** Carimbos do servidor (captura, transição) são gravados
em UTC e exibidos em `America/Bahia`. A data e a hora da ocorrência são as do
registro e aparecem como vieram.
