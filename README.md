# Bolão Manager

Aplicação para administrar participantes, contribuições, jogos, obrigações e caixa de um bolão. A administração registra as operações e os participantes consultam os próprios dados. O aplicativo não realiza apostas nem transfere dinheiro.

**Situação em 01/01/2027.** MVP em uso, PWA implantada, acesso individual por código de e-mail via Gmail API e previsão de custos (FUN16) entregues. Após a FUN16 (`43dd02c`, documentada em `9613092`), o proprietário validou a [TEC14 e a UX13 em produção](docs/Plano_Implementacao_MVP.md#publicação-de-27122026) na revisão `d10cc48`. Em 28/12, o proprietário aceitou a [TEC13 em produção](docs/Plano_Implementacao_MVP.md#publicação-de-28122026) na revisão `651320c`, que valida a cronologia dos estornos. Em 29/12, o proprietário aceitou a [TEC15 em produção](docs/Plano_Implementacao_MVP.md#publicação-de-29122026) em `eb48ce5`. O histórico administrativo mostra os cinco indicadores antes e depois de cada nova confirmação financeira e suas variações. Registros anteriores preservam apenas as informações disponíveis. Em 01/01/2027, o proprietário aceitou a [TEC16](docs/Plano_Implementacao_MVP.md#tec16), com cobertura automatizada das datas e correção exclusiva da demonstração, sem novo deploy. Na sequência, o proprietário aceitou a [TEC04 e o encerramento da AUD-16](docs/Plano_Implementacao_MVP.md#tec04) em produção na revisão `e80002f`, após ativação controlada e acesso por Wi-Fi e rede móvel. A fórmula vigente é **D = SB − FA − SC − VP**. A TEC12 e a AUD-01 foram encerradas em 26/12/2026 após recuperação independente com VP positivo.

## Por onde começar

| Documento | Quando consultar |
| --- | --- |
| [Especificação Negocial 3.0](docs/Especificacao_Negocial_EN.md) | Regras, glossário, permissões e impactos financeiros |
| [Especificação Funcional 3.0](docs/Especificacao_Funcional_SFS.md) | Fluxos, contratos, filtros e critérios de aceite |
| [Decisões de arquitetura 3.0](docs/Architecture_Decision_Record_ADR.md) | Persistência, segurança, PWA, compatibilidade e rollback |
| [Plano de implementação](docs/Plano_Implementacao_MVP.md) | Cronologia, aprovações e planejamento histórico |
| [Backlog Evolutivo](docs/Backlog_Evolutivo.md) | Fonte única de demandas, prioridades e pendências |
| [Operação e Recuperação](docs/Operacao_e_Recuperacao.md) | Publicação, configuração protegida, backups e restauração |

## Arquitetura e organização

O monólito TypeScript usa React, Vite e TanStack Query em `src/client`. Fastify serve a aplicação e a API de mesma origem em `src/server`. As regras ficam em `src/domain`, os contratos Zod em `src/contracts` e os adaptadores em `src/infrastructure`. PostgreSQL com Drizzle e pg mantém transações isoladas por bolão. As migrations versionadas ficam em `drizzle/`. A implantação registrada usa Render e Neon. O envio de códigos via Gmail API fica exclusivamente no servidor.

No ambiente operacional, `bolao-manager/` é o repositório dentro da raiz privada do projeto. O arquivo `Inventario-Operacional.md` fica ao lado dessa pasta, fora do Git, junto às referências de backup e recuperação. Um clone não inclui esses ativos. Não copiar credenciais, backups ou dados reais para o repositório.

## Preparação

Execute os comandos na raiz do repositório que contém `package.json`. Use Node 24.13.0 conforme `.nvmrc`, npm 11 e `npm ci`. Com nvm, selecione a versão com `nvm use`. A demonstração em memória dispensa banco. A validação persistente no Mac requer PostgreSQL 17 e os testes de navegador usam Chromium e WebKit.

## Demonstração local

Execute `npm run dev:demo`, abra [localhost:5173](http://localhost:5173) e clique em
**Entrar como administrador**. A demonstração roda sem PostgreSQL e usa dados fictícios em memória.
**Reiniciar dados** ou recarregar a página restaura o cenário original. O build de produção exclui
o adaptador demonstrativo.

No iPhone, na mesma rede confiável do Mac, abra o endereço **Network** mostrado pelo Vite.
Se o navegador bloquear a área de transferência, selecione e copie o texto manualmente.

## Validação do MVP com dados fictícios

No Mac, use Node 24, npm 11 e PostgreSQL 17 instalado pelo Homebrew. Execute na raiz:

```sh
npm ci
npm run local:validation -- up
```

Abra [localhost:5174](http://localhost:5174). Use o login `admin-ficticio` e guarde a senha
aleatória exibida na primeira preparação. O banco exclusivo é criado em um diretório privado
sob `/private/tmp`, acessível ao PostgreSQL apenas por socket Unix. O cenário inclui participantes
com saldos diferentes, jogos em andamento, finalizados, baixados e cancelados,
correção de custo, baixa, estorno, caixa e PIX fictício.

Para testar no iPhone, encerre a sessão de terminal com Ctrl+C e execute na mesma rede Wi-Fi
confiável:

```sh
bolao_ip=$(ipconfig getifaddr en0)
npm run local:validation -- up "http://${bolao_ip}:5174"
```

Se `en0` não for a interface Wi-Fi, obtenha o IPv4 em **Ajustes do Sistema › Wi-Fi › Detalhes**.
Abra o endereço impresso tanto no Mac quanto no Safari do iPhone. A validação na rede local usa
HTTP. Se o navegador bloquear a cópia automática, a aplicação seleciona o texto para cópia manual.

Ctrl+C encerra os servidores da sessão. Execute `up` novamente para reutilizar o mesmo banco,
a senha e os dados persistidos. Confira o dashboard, ajuste um participante, registre um lançamento
e gere a mensagem. Reinicie com `up` e verifique extratos, jogos, PIX e histórico.

Para voltar ao cenário inicial, encerre `up` antes de executar:

```sh
npm run local:validation -- reset
```

O reset substitui o cluster fictício e emite uma nova senha. O procedimento gera sua própria
conexão e só substitui um cluster de validação privado, identificado e parado. Ele recusa
`NODE_ENV=production`. Se o macOS já limpou o diretório temporário e o script informar um cluster
inválido, confirme que o caminho registrado em `.bolao-validation` deixou de existir, remova
apenas esse arquivo e rode `up` novamente.

Para desenvolvimento com outro banco local fictício, configure `DATABASE_URL` e `APP_ORIGIN`,
aplique `npm run db:migrate`, provisione o administrador com `npm run db:provision` e rode
`npm run dev`. Mantenha URLs e senhas fora do Git. Use `MIGRATION_DATABASE_URL` se a conta de
migração for distinta. Para alterações de schema, gere e revise as novas migrações e seus
metadados em `drizzle/`.

## Verificações

A integração exige `TEST_DATABASE_URL` apontando para o banco `postgres` de **outra instância
descartável** em loopback. O usuário precisa de `CREATEDB`. A suíte cria e remove seu próprio
banco de nome aleatório. No GitHub Actions, a instância é um serviço PostgreSQL do runner.

A referência da CI é o [workflow Quality](.github/workflows/quality.yml). `npm test` cobre unitários e integração. `npm run test:all` acrescenta E2E demonstrativo e E2E com API local. Ele **não inclui** a suíte PWA, o build, a inspeção de produção, as verificações estáticas, o controle de migrations ou as auditorias. O roteiro abaixo reproduz as verificações com um banco local descartável. Na CI, o PostgreSQL é um serviço do runner e a instalação dos navegadores inclui dependências do sistema.

```sh
export PATH="/opt/homebrew/opt/postgresql@17/bin:$PATH"
bolao_test_dir=$(mktemp -d /tmp/bolao-test.XXXXXX)
initdb -D "$bolao_test_dir/data" -U bolao_test --auth=trust
pg_ctl -D "$bolao_test_dir/data" -l "$bolao_test_dir/server.log" \
  -o "-h 127.0.0.1 -p 55437 -k $bolao_test_dir" -w start
export TEST_DATABASE_URL=postgresql://bolao_test@127.0.0.1:55437/postgres
npm run format:check && npm run lint && npm run typecheck
npm test
npx playwright install chromium webkit
npm run test:e2e
npm run test:e2e:real
VITE_DEMO=1 npm run build
npm run test:production
npm run test:e2e:pwa
npm exec drizzle-kit check
# Opcional, execute o benchmark separado das outras suítes.
LOG_LEVEL=silent npm run test:performance
npm audit --omit=dev --audit-level=high
npm audit --audit-level=high
pg_ctl -D "$bolao_test_dir/data" -w stop
```

A suíte `npm run test:e2e:pwa` utiliza o build de produção e valida abertura, atualização, páginas legais, cache e sessões privadas. O benchmark opcional fica fora da CI. Em caso de falha, interrompa a sequência e encerre apenas a instância descartável criada para esse teste.

Os valores são calculados em centavos com inteiros exatos. A API usa inteiros seguros no JSON e
limita cada entrada informada a 100.000.000.000 centavos. Saldos e lançamentos resultantes também
precisam caber no intervalo dos inteiros seguros. Os saldos são derivados dos lançamentos.

### Medição local da M4

O roteiro `npm run test:performance` cria uma base descartável por cenário, com 50 participantes.
Mede HTTP real em loopback, incluindo leitura e análise do JSON. A consulta, o recebimento e o
WhatsApp têm 20 amostras após três aquecimentos. As etapas de escrita são prévia e confirmação,
sem a consulta de atualização posterior. Crédito coletivo e cadastro de jogo têm cinco
amostras cada. Os volumes representam os lançamentos existentes no início de cada cenário.

| Lançamentos | Consulta p50/p95 (ms) | Resposta sem gzip → com gzip | Recebimento prévia / confirmação p95 (ms) | Crédito coletivo p95 (ms) | Cadastro de jogo p95 (ms) | WhatsApp p95 (ms) |
| ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 1.000 | 10 / 13 | 272 → 31 kB | 12 / 11 | 14 / 24 | 11 / 21 | 8 / 11 |
| 10.000 | 71 / 90 | 2,56 → 0,28 MB | 55 / 63 | 50 / 55 | 56 / 52 | 54 / 56 |
| 50.000 | 378 / 552 | 12,72 → 1,38 MB | 348 / 330 | 262 / 323 | 276 / 290 | 362 / 399 |

Os números são de uma execução local. A compressão reduziu a transferência em cerca de 89% no
maior cenário. Antes dela, a consulta de 50.000 lançamentos teve p95 de 454 ms no loopback. O custo
de consultar e processar o conjunto completo permanece. O roteiro não mede renderização do
navegador nem latência de Wi-Fi.

## Publicação e recuperação

Antes de publicar, conferir autorização, SHA, resultado da CI, backup e compatibilidade das migrations conforme a [ADR](docs/Architecture_Decision_Record_ADR.md) e o [guia operacional](docs/Operacao_e_Recuperacao.md). Os roteiros de implantação inicial da M9 são históricos. Não reaplicar etapas concluídas como rotina.

O proprietário executa e confere o [backup operacional](docs/Operacao_e_Recuperacao.md#backup-operacional). Na [recuperação](docs/Operacao_e_Recuperacao.md#recuperação), usar ferramenta e checkout compatíveis com a cópia, restaurar em destino separado e conferir integridade e acesso. O M6.1 seleciona a fórmula pelas migrations e pela estrutura recuperada. Proteja o relatório financeiro e valide a compatibilidade antes de migrations futuras. A TEC06 abrange a retomada em banco persistente desde ambiente limpo. A validação local não mede todo o tempo de recuperação do serviço.

## Páginas públicas

A M9.0.1 adiciona a Política de Privacidade em `/privacidade` e os Termos de Uso em
`/termos`. Os links ficam abaixo do formulário de login. As páginas usam o mesmo HTML
de entrada da aplicação e são acessíveis diretamente pelo Fastify em produção, sem consultar
a sessão. O service worker mantém o fallback offline restrito à raiz `/`. As páginas legais
são acessadas pela rede.

A integração de e-mail e o acesso individual já foram implantados. Manter a URL pública de privacidade no cadastro OAuth e revisar os textos legais e o escopo de envio ao alterar a integração. As credenciais ficam no ambiente protegido do backend. A prévia local abaixo usa código fictício, sem envio real.

A administração precisa confirmar os critérios de retenção e descarte para cadastros,
registros financeiros e backups e definir o procedimento para pedidos de titulares. A Política de
Privacidade identifica a administração do bolão como responsável operacional pelo aplicativo e
registra a existência de backups criptografados, conforme o [procedimento operacional da
M6.7](docs/Operacao_e_Recuperacao.md#backup-operacional). A documentação de implantação ainda
precisa registrar as regiões ativas do Render e do Neon. Na revisão da integração, confira o escopo
efetivo do OAuth e as práticas de armazenamento e descarte dos dados da integração.

### Prévia local do extrato do participante

Com Node 24 e uma instância PostgreSQL descartável em loopback, execute
`TEST_DATABASE_URL=postgresql://USUARIO@127.0.0.1:PORTA/postgres npm run local:participant`.
Abra a origem impressa no terminal (por padrão, `http://127.0.0.1:5173`). Use
`navegador@example.test`, `pendente@example.test` ou `zerado@example.test` para
ver saldo positivo, negativo ou zero. O código de login fictício aparece no terminal.
O roteiro cria uma base de teste separada e a remove ao encerrar normalmente.

Para conferir no iPhone na mesma rede privada, acrescente
`PARTICIPANT_PREVIEW_ORIGIN=http://IP_PRIVADO_DO_MAC:5173` ao comando. Em HTTP na
rede local, o navegador pode oferecer a seleção manual da chave PIX.
