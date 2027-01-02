# Bolão Manager — Architecture Decision Record (ADR)

**Versão 3.0 · Base de 24/12/2026 aprovada na D.3 · D.7 de 26/12/2026 · Atualização de 01/01/2027**

Substitui a versão 2.1 de 27/11/2026. A [EN](Especificacao_Negocial_EN.md) é normativa e a [SFS](Especificacao_Funcional_SFS.md) define os critérios de aceite. Esta revisão descreve a implementação em `eb48ce5` e o ambiente registrado, sem atestar o estado remoto. Salvo indicação de histórico, risco ou pendência, as decisões estão adotadas.

## 1. Histórico das decisões

| Marco | Decisão e consequência |
| --- | --- |
| ADR v1 e M0 (`32fea04`) | SQLite, Railway e R2 pertencem à proposta substituída. A base inicial não é referência para versões atuais de pacotes. |
| M0.2 e M0.3 (`1ad246d`, `fe36f6b`) | A experiência foi aprovada com dados fictícios antes da persistência. O adaptador demonstrativo continua disponível em desenvolvimento. |
| M1 (`c80f38b`) | PostgreSQL substituiu SQLite sem conversão de dados reais. Driver pg, bloqueio por bolão e sessões persistidas foram adotados. |
| M4.2 (`db8e610`) | Obrigações separaram a compra do débito em caixa. A leitura preserva o legado anterior. |
| M8.2, FUN13 e M9 (`ea5523e`, `3f47980`, `1224f45`) | PWA, corte temporal independente de estado, identidade individual e consultas privadas. |
| FUN16 (`43dd02c`) | A projeção passou a descontar VP. A fórmula anterior fica restrita à interpretação histórica e ao rollback (§17). |

## 2. Arquitetura

Monólito modular em TypeScript estrito. O Fastify serve a aplicação React/Vite e a API `/api` na mesma origem HTTPS. O cliente em `src/client` usa TanStack Query. Os contratos compartilhados e a validação Zod ficam em `src/contracts`. As rotas em `src/server` coordenam autorização e casos de uso. O domínio em `src/domain` calcula planos e efeitos sem depender de React, HTTP ou ORM. Persistência, segurança, configuração e e-mail ficam em `src/infrastructure`.

Um serviço e um PostgreSQL separado permitem que a confirmação financeira seja atômica, sem coordenação distribuída. Não há fila de escritas offline, microsserviços ou cache distribuído. Consultar `.nvmrc`, `package.json` e `package-lock.json` para reprodução das versões. O Dockerfile integra o repositório. A demonstração local dispensa Docker.

## 3. Demonstração e validação

O cliente escolhe o adaptador fictício apenas em desenvolvimento com `VITE_DEMO=1`. Mantém dados reiniciáveis em memória, sem credenciais reais ou banco remoto. Atalhos e telas reutilizam formulários e prévias. O build de produção exclui o adaptador. A aprovação visual da M0.3 não substitui testes de transação, autorização ou persistência. Ver [README](../README.md) e SFS §10.

## 4. Persistência PostgreSQL

Drizzle ORM e node-postgres usam até cinco conexões por processo. O ambiente registrado usa PostgreSQL no Neon com TLS e verificação de identidade. Proteger `DATABASE_URL` e usar conexão direta para migrations, com `MIGRATION_DATABASE_URL` quando distinta. A separação efetiva de papéis continua em avaliação. Desenvolvimento e CI usam bancos isolados, descartáveis quando aplicável.

O modelo inclui administradores, vínculos a bolões, sessões, participantes, jogos e seus snapshots, operações, lançamentos individuais e bancários, obrigações, referências de estorno, PIX, auditoria e idempotência. A composição de um coletivo é recuperada dos lançamentos originais. Identificadores estáveis e `pool_id` delimitam os registros de negócio. Consultas filtram por escopo e chaves estrangeiras compostas impedem vínculos cruzados nas relações protegidas. Nome normalizado e e-mail têm unicidade por bolão. Não há cadastro público.

Centavos são inteiros exatos no domínio e no PostgreSQL, convertidos para inteiros seguros na API. Os saldos derivam dos lançamentos imutáveis. Datas efetivas usam `DATE` e instantes de registro usam `timestamptz`. Datas civis são interpretadas em America/Sao_Paulo.

## 5. Transações e concorrência

O servidor recalcula os efeitos na confirmação. O token da prévia vincula bolão, administrador, revisão, operação e dia local. Alteração desses dados exige nova prévia. Em [runPoolMutation](../src/infrastructure/persistence/transaction.ts), a transação bloqueia a linha do bolão com `FOR UPDATE` e revalida o vínculo administrativo. Isso serializa as escritas do mesmo bolão, com custo de espera sob concorrência.

A chave de idempotência é delimitada por bolão e operação. A mesma chave e o mesmo conteúdo canônico devolvem o resultado gravado. Conteúdo diferente gera conflito. Uma mutação nova revalida as regras sob bloqueio e grava os efeitos, a auditoria e o resultado idempotente na mesma transação. Falha parcial deve reverter o conjunto. As restrições do banco complementam as verificações de elegibilidade, snapshot e limites cumulativos.

### M4.2 — Obrigação financeira por jogo

O histórico imutável de obrigações usa a chave composta bolão, operação e jogo, com chaves estrangeiras que garantem o mesmo bolão. Cada lançamento armazena o delta em centavos. A finalização constitui o custo original. A correção grava o delta para o novo custo. A baixa e o estorno geram deltas opostos por jogo e um único lançamento bancário consolidado por operação. O estorno preserva uma referência à baixa original.

FA é a soma do histórico de obrigações. SB e SC vêm dos respectivos extratos. A baixa e o estorno atualizam o estado do jogo na mesma transação, preservando a data de encerramento e o snapshot. O lock por bolão serializa alterações e o token vincula a prévia à revisão e à seleção. Uma mudança de revisão exige nova prévia. O retorno idempotente reaproveita a confirmação original. Lançamentos bancários legados mantêm o histórico da M4.1. Finalizações antigas sem obrigação aparecem como Baixado e ficam fora dos novos fluxos de baixa e estorno.

## 6. Migrações

Drizzle migrations versionadas, imutáveis após aplicação. Revisar SQL, executar em banco isolado, backup antes de mudanças destrutivas, bloquear deploy se falhar. Não executar migrations concorrentes em cada instância. Separar credenciais de aplicação e migração quando viável. Não usar push de schema indiscriminado em produção.

| Migration | Responsabilidade |
| --- | --- |
| `0000_foundation` | Estrutura inicial e escopo por bolão |
| `0001_immutable_history` | Histórico imutável, proteção contra exclusão e preservação de snapshot |
| `0002_pool_revision` | Revisão para controle das prévias |
| `0003_unique_game_events` | Unicidade de eventos de jogos |
| `0004_game_obligations` | Movimentações de obrigação e estado Baixado |
| `0005_participant_email_unique` | Unicidade de e-mail no bolão |
| `0006_participant_auth` | Códigos, sessões, último acesso e limites |
| `0007_game_forecast` | Previsão não negativa com padrão zero |

Ver [SQL versionado](../drizzle/) e [ordem das migrations](../drizzle/meta/_journal.json). A versão de referência requer as oito migrations. A implantação deve respeitar a compatibilidade de leitura e escrita, inclusive com funcionalidades desativadas.

## 7. Hospedagem e ambientes

A topologia registrada usa um Render Web Service exclusivo e banco Neon separado. O serviço atende em `0.0.0.0` na porta configurada pelo host. A verificação de saúde não expõe dados privados nem substitui a conferência do banco. A publicação registrada da FUN16 foi manual, com implantação automática desativada. Exigir autorização, revisão do SHA, CI, backup prévio e migrations aplicáveis. O registro de uma publicação não comprova a configuração remota atual.

## 8. Segurança

Admin único provisionado por procedimento seguro. Senha com Argon2id, sem senha padrão ou segredo em git. Sessão opaca aleatória, armazenar hash do token no banco, expiração e revogação/logout. Cookie HttpOnly, Secure em produção, SameSite Strict. Proteção CSRF para mutações, validação de origem, rate limit login e erros genéricos. Escopo do bolão derivado de sessão e autorização no servidor em toda consulta/mutação. Testes de isolamento com dois bolões fictícios. HTTPS, CORS restrito, validação Zod, cabeçalhos seguros. Não registrar tokens, senhas, contatos, PIX ou payload financeiro sensível em logs técnicos. Dados reais fora de fixtures, Git e ambientes de teste.

A sessão administrativa expira em oito horas. O login conta tentativas em memória por processo, em janelas de 60 segundos, com até cinco tentativas por IP resolvido, quatro verificações simultâneas e capacidade de 1.000 endereços. Reinícios não preservam esses contadores. O participante usa limites persistentes (§14). O login administrativo, a emissão e a verificação de códigos compartilham o [resolvedor de origem](../src/infrastructure/config/proxy.ts). Cada ação mantém sua própria cota por IP. Pessoas na mesma saída pública de rede podem compartilhar a cota de uma ação.

**TEC04 · decisão de 01/01/2027.** O agente automatizado do suporte oficial do Render informou que não há faixas oficiais de ingresso para configurar na aplicação. Confirmou a passagem do tráfego público do domínio padrão pelo Cloudflare, a inserção de `CF-Connecting-IP`, a rejeição com HTTP 403 quando o cliente público fornece esse campo e sua adequação aos limites por origem. Não houve confirmação humana adicional. O [Render documenta essa proteção](https://render.com/articles/host-pocketbase-on-render) e o [Cloudflare descreve o cabeçalho](https://developers.cloudflare.com/fundamentals/reference/http-headers/). A [rede privada](https://render.com/docs/private-network) contorna essa proteção. O [Web Service Free](https://render.com/docs/free) não recebe tráfego privado.

Nesse cenário, a opção explícita `RENDER_TRUST_CF_CONNECTING_IP=1` seleciona apenas um IPv4 ou IPv6 válido. O resolvedor normaliza IPv6 e converte IPv4 mapeado para IPv4. Na ausência do campo ou diante de valor inválido, múltiplo ou ambíguo, usa a conexão imediata e mantém os limites. Não recorre a `X-Forwarded-For` nesse modo. O Fastify permanece sem `trustProxy` global. Sem configuração, usa a conexão imediata. A aplicação não detecta mudanças de topologia. Reavaliar a confiança antes de alterar plano, domínio, rede ou caminho de ingresso.

## 9. Backup e recuperação

O responsável executa o backup manual M6.1 por ferramenta externa ao Git. O lançador resolve caminhos relativos. O fluxo utiliza PostgreSQL 17, dump lógico cifrado, registro de verificação, restauração isolada e cópias local e no OneDrive pessoal. A sincronização exige conferência independente. O DMG do projeto e o histórico Git têm finalidade distinta do backup do banco. O inventário operacional privado, na pasta superior ao repositório, localiza os utilitários e registra a reversão do ambiente.

O RPO de até 24 horas depende da rotina manual. O RTO de até quatro horas continua sem medição integral (TEC06). Em 01/01/2027, a [TEC01](Operacao_e_Recuperacao.md#tec01) confirmou seis horas de histórico no Neon Free, limitadas a 1 GB de alterações por projeto. Manter a cópia independente da TEC03 para incidentes fora da janela ou perda de acesso ao Neon. Fazer backup antes de carga ou mudança de schema. Usar o utilitário e o checkout compatíveis com a captura, pois o M6.1 compara hashes e datas das migrations com o diário local. Validar em banco separado estrutura, vínculos, contagens, indicadores e login antes de trocar a conexão. Papéis globais, segredos e configuração externa exigem recuperação própria. Ver [procedimento operacional](Operacao_e_Recuperacao.md#recuperação).

**TEC12 e AUD-01 encerradas em 26/12/2026.** O M6.1 compara o journal local, datas e hashes SQL com as sequências conhecidas e verifica estados, coluna e restrição de previsão no PostgreSQL. Nas sequências completas de 0000 até 0004, 0005 ou 0006 usa D = SB − FA − SC. Com 0007 usa D = SB − FA − SC − VP, somando apenas jogos abertos, sem corte por sorteio. Os cálculos usam centavos inteiros. O inventário SQL e a validação pela API local foram adequados juntos.

O formato cifrado foi preservado. Em resumos antigos pós-0007 sem VP, a comparação reproduz a fórmula da época e confere o inventário completo, inclusive hashes das linhas. VP e D são recalculados na restauração. O Python exige o relatório financeiro nas novas execuções da TEC03. Estrutura incompatível ou migration desconhecida interrompe a operação. Avaliar e ensaiar a compatibilidade antes de qualquer evolução do schema. Ver [aceite e reversão](Operacao_e_Recuperacao.md#aceite-da-tec12).

## 10. Testes e observabilidade

Vitest cobre domínio, contratos e integração com PostgreSQL isolado. Playwright cobre a experiência demonstrativa, a API local e a PWA. A CI inclui instalação pelo lockfile, formatação, lint, tipos, testes, build, inspeção de produção e auditorias npm. A suíte PWA exige `npm run test:e2e:pwa` após o build e a verificação de produção. O comando `test:all` sozinho não a inclui. Exercitar também concorrência, estornos, rollback, isolamento e idempotência. Os logs técnicos registram estado HTTP e latência, com erros sanitizados. A auditoria negocial imutável permanece separada. A API envia `Cache-Control: no-store`.

## 11. Evolução e riscos

O isolamento permite evoluir sem habilitar gestão pública de vários bolões. Monitorar partida a frio, contenção, volume da consulta administrativa, limites de conexões, indisponibilidade dos provedores e exposição de dados. A recuperação do serviço completo, regiões dos provedores, retenção de dados, validade do OAuth, ocorrências HTTP 401 do piloto e desativação emergencial permanecem temas de acompanhamento. O último registro da TEC09 indica quatro alertas moderados de desenvolvimento relacionados à PWA. Consultar o [Backlog](Backlog_Evolutivo.md) antes de tomar esses registros históricos como diagnóstico atual.

## 12. M9.0 — Envio de e-mails

A Gmail API é o provedor inicial de envio, com o escopo mínimo `https://www.googleapis.com/auth/gmail.send`. A camada de envio fica no backend, separada da implementação do provedor, para permitir sua substituição futura sem alterar os fluxos que solicitam mensagens. As credenciais OAuth e os tokens ficam exclusivamente no backend em produção. A infraestrutura de e-mail poderá atender à alternativa prevista na [FUN12](Backlog_Evolutivo.md#fun12--lembretes-sobre-jogos-pendentes-de-compra).

O utilitário de autorização da M9.0.2 é mantido localmente, fora do Git. No ensaio local, o cliente OAuth e o Refresh Token foram armazenados no Keychain do macOS.

## 13. M9.1 — Elegibilidade de participantes

A elegibilidade é derivada de `participants.status` e `participants.email`. A M9.1 reutiliza as operações administrativas de cadastro e edição, com validação compartilhada, revalidação no backend e auditoria transacional. O escopo vem da sessão administrativa. Nenhuma consulta pública inclui os endereços.

A migração 0005 cria um índice único de expressão por bolão, inclusive para cadastros inativos. A expressão ignora caixa ASCII e espaços externos, trata valores vazios como ausentes e preserva os endereços existentes. O PostgreSQL arbitra escritas concorrentes. O lock por bolão e a revalidação da prévia continuam no fluxo administrativo. O [procedimento de aplicação](Operacao_e_Recuperacao.md#m91--migração-da-unicidade-de-e-mail) inclui verificação prévia e tratamento manual de conflitos.

A política de autenticação e sessões pertence à M9.2 e está registrada na SFS.

## 14. M9.2 — Autenticação de participantes

A rota pública resolve o bolão a partir de configuração exclusiva do servidor. O mesmo endereço pode existir em outros bolões. O login usa apenas o cadastro elegível no bolão configurado. Sessões e cookies de participantes são separados do contexto administrativo. A sessão opaca usa 32 bytes aleatórios e hash SHA-256, expira em 30 dias sem renovação e exige nova verificação de elegibilidade a cada uso.

A migração 0006 adiciona tabelas de códigos, sessões, último acesso e limites. Chaves estrangeiras compostas associam cada código, sessão e último acesso a um cadastro do mesmo bolão. O código tem seis dígitos, duração de cinco minutos e até cinco tentativas. Um HMAC-SHA-256 com segredo exclusivo do servidor é vinculado ao cadastro e ao vencimento. A linha do participante serializa emissão, validação, consumo e revogação. Consumir o código e criar a sessão formam uma única transação. Alterações cadastrais que afetam a elegibilidade e revogações administrativas invalidam o acesso na mesma transação. O último acesso bem-sucedido e a emissão, validade e revogação de sessões ficam registradas sem tokens em texto aberto. A revogação administrativa também gera um evento de auditoria do bolão.

Os limites de acesso persistem no PostgreSQL e são aplicados antes da consulta ao cadastro, inclusive para endereços desconhecidos. Os identificadores de endereço e IP nos limites são protegidos por HMAC. Solicitações públicas recebem resposta genérica com tempo mínimo, independente do envio. Códigos válidos são consumidos uma única vez. O orçamento por e-mail abrange reenvios. A resolução segue a política da seção 8. Somente o modo alternativo com lista explícita de proxies percorre a cadeia de `X-Forwarded-For` a partir de pares confiáveis.

O backend envia e-mail pela interface de provedor. O adaptador Gmail usa somente `gmail.send`, MIME com texto e HTML, timeout por chamada, cache e renovação do Access Token. O envio ocorre após a confirmação da transação e o provedor não repete uma tentativa de envio. Falhas geram diagnóstico sanitizado e a próxima solicitação explícita depende dos limites normais. O provedor simulado fica restrito aos testes.

## 15. M9.3 — Consultas da área individual

Quatro endpoints de leitura em `/api/participant` atendem `home`, `statement`, `games` e `profile`. Cada consulta usa uma transação somente leitura com snapshot consistente entre a validação da sessão e a leitura. Bolão e participante são derivados do cookie opaco e da elegibilidade cadastral. O frontend não envia IDs de titulares. Extrato e jogos reutilizam os índices por bolão e participante e consultam até 21 linhas para entregar 20 e sinalizar a próxima página, sem contagem integral.

O saldo usa a soma dos lançamentos individuais existentes. A consulta de jogos reutiliza a primeira data elegível da FUN13 e calcula a estimativa de próximos sorteios sobre a contagem original do snapshot. Os DTOs omitem identificadores financeiros e administrativos, dados de terceiros e estados administrativos do jogo. A migração existente permanece suficiente.

A área usa um cliente de consultas em memória dedicado à sessão, com identificador opaco separado do token. Esse identificador impede que uma troca de cookie em outra aba atribua a resposta à sessão anterior. Logout, perda de autorização e troca de contexto descartam o cache privado. A aplicação revalida ao consultar, retornar à aba ou reconectar, sem polling periódico. A PWA precacheia o shell e arquivos públicos.

## 16. M9.4 — Ciclo de vida das sessões na PWA

Eventos de login/logout entre abas da mesma origem usam BroadcastChannel com uma mensagem sem identificadores ou segredos. Cada aba do aplicativo reabre o shell e resolve sua própria sessão. O evento de saída de página oculta a tela anterior e uma restauração por cache de navegação recarrega o shell antes de reapresentar dados. A interface do participante é desmontada ao detectar a perda de conexão e a restauração da conexão revalida sua sessão. A administração preserva na aba atual um formulário já em edição, com confirmação bloqueada offline e sem reenvio automático. O backend continua sendo a autoridade para expiração, revogação e titularidade. Na ausência de BroadcastChannel, a revalidação depende de foco, navegação ou nova requisição.

O service worker gerado pelo Workbox mantém recursos públicos em precache, com fallback de navegação restrito à raiz. A API e os dados privados não integram o cache persistente. O cliente de produção registra `/sw.js` com `updateViaCache: 'none'` e solicita nova verificação ao voltar à aba. Uma versão em espera gera aviso para encerrar a aplicação e as abas, sem ativação forçada durante o uso. A inicialização consulta primeiro a sessão administrativa e, fora de `/administrador`, resolve o acesso individual quando não há administrador autenticado. Os estados de espera, falha e recuperação seguem a SFS §2.

### Compatibilidade da M9

A compatibilidade de rollback da M9.5 é assimétrica. As estruturas da 0006 são aditivas. O índice da 0005 impõe unicidade mesmo para o binário anterior, que pode exibir um erro genérico diante do conflito. Manter o schema e reverter a aplicação preserva movimentações posteriores ao backup. A versão da M9 exige que 0005 e 0006 estejam aplicadas antes de assumir o tráfego, inclusive se o login de participantes estiver desabilitado.

## 17. FUN16 — Projeção financeira e rollback

A migration 0007 acrescenta `games.forecast_cents` como `bigint NOT NULL DEFAULT 0`, com restrição de não negatividade. O valor é atributo do jogo, separado das contribuições e do custo real. O [contrato de projeção](../src/contracts/projection.ts) soma somente jogos em andamento, inclusive após o corte da FUN13. **D = SB − FA − SC − VP**. A prévia subtrai de VP a previsão elegível anterior e soma a previsão elegível após a mudança. A finalização ou o cancelamento retira a previsão do total e mantém o valor no histórico. A API do participante exclui a previsão.

Para a publicação de 27/12/2026, a referência de rollback é `43dd02c`, que mantém VP e o mesmo schema, mas volta a zerar a previsão omitida na edição e não inclui o link da UX13.

**Histórico da FUN16.** O rollback ensaiado para `8f8999f` mantém a 0007 aplicada e preserva os valores existentes. Esse binário ignora VP ao calcular a diferença. Antes de usar o indicador antigo, apurar VP em aberto e descontá-lo uma única vez. Não desfazer a migration nem substituir o banco por uma cópia anterior como rotina de rollback. Ver [registro da FUN16](Backlog_Evolutivo.md#fun16--previsão-de-custos-dos-jogos-em-andamento).

## 18. Auditoria e rastreabilidade da D.2

Os eventos são gravados na transação da mutação com ator, bolão, instante, entidade, referências e detalhes. O histórico protegido pela migration 0001 e os deltas de obrigação da 0004 preservam a origem dos efeitos. A consulta administrativa pagina oito eventos por vez e ordena por instante de registro, revisão financeira decrescente quando disponível e ID. O ID estabiliza a apresentação sem provar causalidade no legado. O snapshot principal não carrega a auditoria.

Na [TEC16](Plano_Implementacao_MVP.md#tec16), aceita em 01/01/2027, a D-01 alinhou a demonstração à invalidação diária da prévia. O [adaptador local](../src/client/demo/source.ts) usa o campo `token` para guardar o dia de Brasília calculado por `localDay` e o compara antes de aplicar a confirmação. A revisão continua verificada separadamente. Esse marcador local não participa da autenticação nem altera o token do servidor.

| Decisão | Implementação observada e consequência |
| --- | --- |
| DN-01 | Atendida na TEC13. O [domínio](../src/domain/bolao.ts) e a [demonstração](../src/client/demo/source.ts) usam `validateReversalDate` em `reverse` e `reverseCollective`. Cada parcela é comparada com `original.date`. O limite superior continua sendo o dia de São Paulo e a baixa mantém sua validação própria. O servidor reaplica a regra na confirmação. Sem alteração de schema ou do histórico. |
| DN-02 | `obligationPlan` usa a data da constituição, exige Finalizado e grava o delta. A [persistência](../src/infrastructure/persistence/bolao.ts) recompõe o custo a partir do evento inicial e das correções. |
| DN-03 | O [contrato](../src/contracts/bolao.ts) aceita ausência de `forecast`. Na TEC14, o domínio e a demonstração usam `operation.forecast ?? before.forecast ?? 0` na edição. O formulário omite o valor inalterado e representa a limpeza por zero. O cadastro mantém o padrão zero. |
| DN-04 | Atendida prospectivamente pela TEC15. A [confirmação](../src/server/bolao.ts) recalcula os efeitos sob bloqueio por bolão. A [persistência](../src/infrastructure/persistence/bolao.ts) devolve a revisão incrementada na mesma transação. O evento imutável recebe `details.financial` no JSONB existente, sem migration ou lançamento de previsão. A [versão 1](../src/contracts/financial-audit.ts) guarda revisão e estados anterior e posterior de SB, FA, SC e VP em centavos. Calcula D = SB − FA − SC − VP para cada estado e os cinco deltas por subtração com inteiros, independentemente de futuras fórmulas operacionais. Preserva os três deltas legados e os estados das entidades. A leitura valida os campos separadamente e mantém os dados disponíveis mesmo com versão desconhecida. |
| DN-05 | Cadastro e encerramento derivam de instantes de registro do jogo. Sorteio e data efetiva são independentes. O filtro de baixa usa o encerramento de jogos finalizados. O extrato usa a data efetiva e a auditoria o instante gravado. A FUN13 reutiliza o corte de São Paulo. Não foram identificados campos adicionais necessários. |
