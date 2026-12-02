# Architecture Decision Record (ADR) --- Bolão Manager

Versão 2.1 \| 27/11/2026 \| Decisões de arquitetura consolidadas Substitui ADR v1 (SQLite/Railway/R2). EN e SFS v2.1 são referências funcionais.

## 1. Contexto e baseline

M0 concluída conforme relatório do Codex: commit 32fea0480714e6c8d9ba8c77a16fd49f15785c82 em origin/main, árvore limpa, testes e auditorias npm aprovados. Node 24.13.0; @fastify/static 11.0.0, drizzle-orm 0.45.4, zod 4.6.7, vitest 5.1.2 reportados. Verificar package.json/lockfile reais antes de modificar; não atualizar indiscriminadamente. Docker não validado localmente anteriormente. Identidade Git automática: configurar futuramente sem reescrever histórico.

## 2. Arquitetura

Monólito modular TypeScript strict: React/Vite SPA servida pelo Fastify no mesmo serviço Render, API /api, HTTPS e mesma origem. PostgreSQL Neon separado. Domínio independente de HTTP, React e ORM; casos de uso orquestram transações; infraestrutura implementa repositórios; contratos Zod compartilhados. Sem microsserviços, filas ou cache distribuído no MVP. Preservar estrutura existente src/client, src/server, src/contracts, src/infrastructure e testes; adaptar conforme inspeção do repositório. UI Tailwind/shadcn/Radix, TanStack Query, Router e RHF conforme necessidade e dependências existentes; Pino, date-fns/Intl pt-BR. GitHub Actions, Vitest, Testing Library, Playwright. Dockerfile mantido como opção reproduzível, não obrigatório para protótipo.

## 3. Protótipo antes da persistência

M0.2 usa interface definitiva com adaptador de dados fictícios local e contratos compartilhados. Simulações mínimas para UX, sem duplicar regras de domínio completas. Modo demo explícito, reinício de fixtures, sem acesso a banco remoto ou credenciais. Separar adaptadores mock/API; produção não pode habilitar mock inadvertidamente. Na M0.3, o administrador aprovou a experiência do protótipo. Os atalhos do dashboard reutilizam os formulários e a prévia do mesmo adaptador. As regras financeiras aprovadas na EN e SFS incluem alerta para devolução com saldo resultante negativo, bloqueio de data efetiva futura e estorno coletivo apenas integral. Correções pontuais usam ajustes individuais e lançamentos bancários conforme necessário. Nenhuma publicação Render/Neon até validação local integrada.

## 4. Persistência PostgreSQL

Remover better-sqlite3 e adaptador SQLite em M1; não migrar dados inexistentes. Drizzle PostgreSQL com driver node-postgres (proposta técnica), pool limitado e TLS conforme Neon. DATABASE_URL em segredo; conexão direta separada para migrations quando necessário. Desenvolvimento/testes em PostgreSQL local ou ambiente descartável isolado; CI com serviço PostgreSQL, nunca produção. Modelo lógico: administradores, bolões, vínculo administrador/bolão, sessões, participantes, jogos, snapshot jogo-participante, operações financeiras, lançamentos individuais, lançamentos bancários, movimentações de obrigações por jogo, beneficiários de crédito coletivo, referências de estorno, eventos de auditoria, configurações PIX e chaves de idempotência. IDs estáveis; tenant_id/bolao_id obrigatório em entidades de negócio, FKs compostas quando necessário para impedir referências cruzadas. Unicidade de nome normalizado por bolão. Sem cadastro público no MVP. Centavos em BIGINT ou equivalente inteiro seguro, limites explícitos e serialização sem perda; datas efetivas DATE, registros timestamptz. Saldos derivados de lançamentos imutáveis; não manter saldo mutável como fonte de verdade. Índices por bolão, participante, jogo, data e estado.

## 5. Transações e concorrência

Uma transação por caso de uso financeiro, incluindo auditoria e idempotência. Serializar mutações do mesmo bolão mediante lock transacional na linha do bolão (proposta simples para MVP); revalidar estado, snapshot e limites dentro da transação. Constraints para unicidade, valores e referências; estornos cumulativos verificados sob lock. Prévia desatualizada retorna conflito. Não confiar em valores calculados pelo cliente. Testar rollback e concorrência real PostgreSQL.

### M4.2 — Obrigação financeira por jogo

O histórico imutável de obrigações usa a chave composta bolão, operação e jogo, com chaves estrangeiras que garantem o mesmo bolão. Cada lançamento armazena o delta em centavos. A finalização constitui o custo original. A correção grava o delta para o novo custo. A baixa e o estorno geram deltas opostos por jogo e um único lançamento bancário consolidado por operação. O estorno preserva uma referência à baixa original.

FA é a soma do histórico de obrigações; SB e SC vêm dos respectivos extratos. A baixa e o estorno atualizam o estado do jogo na mesma transação, preservando a data de encerramento e o snapshot. O lock por bolão serializa alterações e o token vincula a prévia à revisão e à seleção. Uma mudança de revisão exige nova prévia. O retorno idempotente reaproveita a confirmação original. Lançamentos bancários legados mantêm o histórico da M4.1. Finalizações antigas sem obrigação aparecem como Baixado e ficam fora dos novos fluxos de baixa e estorno.

## 6. Migrações

Drizzle migrations versionadas, imutáveis após aplicação. Revisar SQL, executar em banco isolado, backup antes de mudanças destrutivas, bloquear deploy se falhar. Não executar migrations concorrentes em cada instância. Separar credenciais de aplicação e migração quando viável. Não usar push de schema indiscriminado em produção.

## 7. Hospedagem e ambientes

Render Web Service exclusivo do Bolão Manager; Neon projeto/banco exclusivo, sem compartilhar banco ou segredos do financeiro existente. Usar contas já disponíveis. Serviço único serve build estático e API, bind 0.0.0.0 e PORT fornecida pelo host; health check sem dados sensíveis, readiness de banco conforme necessidade. GitHub main protegido por verificações; deploy somente após aprovação local, CI e migrations. Configurar região próxima entre serviços. Não pressupor plano gratuito, preço, retenção, disponibilidade de pre-deploy ou limites: verificar na M5 antes de contratar. Sem recursos remotos antes do gate local.

## 8. Segurança

Admin único provisionado por procedimento seguro; senha com Argon2id, sem senha padrão ou segredo em git. Sessão opaca aleatória, armazenar hash do token no banco, expiração e revogação/logout; cookie HttpOnly, Secure em produção, SameSite Strict; proteção CSRF para mutações, validação de origem, rate limit login e erros genéricos. Escopo do bolão derivado de sessão e autorização no servidor em toda consulta/mutação; testes de isolamento com dois bolões fictícios. HTTPS, CORS restrito, validação Zod, cabeçalhos seguros. Não registrar tokens, senhas, contatos, PIX ou payload financeiro sensível em logs técnicos. Dados reais fora de fixtures, Git e ambientes de teste.

## 9. Backup e recuperação

Backup nativo Neon conforme retenção efetivamente contratada; complementar com pg_dump criptografado em armazenamento independente se necessário. Sem telas ou JSON customizado. Proposta de objetivo inicial: RPO até 24h, RTO até 4h, sujeitos à validação de custo e teste. Documentar frequência, retenção, responsáveis, credenciais e procedimento. Restaurar em banco separado, verificar schema, contagens, saldos, referências e login antes de trocar conexão. Backup pré-migração e pré-carga. Não afirmar recuperação garantida sem ensaio.

## 10. Testes e observabilidade

Unitários domínio, integração PostgreSQL real isolado, contratos HTTP, E2E desktop e iPhone. Testar autorização, idempotência, rollback, concorrência, centavos, estados e estornos. CI: npm ci, format:check, lint, typecheck, testes, build, E2E e npm audit de produção/total; avaliar achados, bloquear críticos/altos não resolvidos. Pino estruturado com request ID, status, latência e erros sanitizados; auditoria negocial separada e imutável. Sem Sentry obrigatório.

## 11. Evolução e riscos

Isolamento por bolão desde M1, sem implementar multiusuário público. Sem escrita offline. Riscos: cold start, limites de pool, indisponibilidade de provedor, restauração não testada, erros de concorrência e exposição de dados. Mitigar com pool limitado, transações, testes, backup, mensagens de indisponibilidade e segredos isolados. Render/Neon substituíveis via adaptadores e PostgreSQL padrão. Decisões técnicas propostas nesta ADR: driver pg, lock por bolão, sessão persistida, objetivos RPO/RTO; validar na implementação. Custos, retenção e recursos comerciais não verificados nesta revisão.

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

Os limites de acesso persistem no PostgreSQL e são aplicados antes da consulta ao cadastro, inclusive para endereços desconhecidos. Os identificadores de endereço e IP nos limites são protegidos por HMAC. Solicitações públicas recebem resposta genérica com tempo mínimo, independente do envio. Códigos válidos são consumidos uma única vez. O orçamento por e-mail abrange reenvios. A resolução de IP segue a cadeia apenas a partir de pares confiáveis configurados explicitamente.

O backend envia e-mail pela interface de provedor. O adaptador Gmail usa somente `gmail.send`, MIME com texto e HTML, timeout por chamada, cache e renovação do Access Token. O envio ocorre após a confirmação da transação e o provedor não repete uma tentativa de envio. Falhas geram diagnóstico sanitizado e a próxima solicitação explícita depende dos limites normais. O provedor simulado fica restrito aos testes.

## 15. M9.3 — Consultas da área individual

Quatro endpoints de leitura em `/api/participant` atendem `home`, `statement`, `games` e `profile`. Cada consulta usa uma transação somente leitura com snapshot consistente entre a validação da sessão e a leitura. Bolão e participante são derivados do cookie opaco e da elegibilidade cadastral. O frontend não envia IDs de titulares. Extrato e jogos reutilizam os índices por bolão e participante e consultam até 21 linhas para entregar 20 e sinalizar a próxima página, sem contagem integral.

O saldo usa a soma dos lançamentos individuais existentes. A consulta de jogos reutiliza a primeira data elegível da FUN13 e calcula a estimativa de próximos sorteios sobre a contagem original do snapshot. Os DTOs omitem identificadores financeiros e administrativos, dados de terceiros e estados administrativos do jogo. A migração existente permanece suficiente.

A área usa um cliente de consultas em memória dedicado à sessão, com identificador opaco separado do token. Esse identificador impede que uma troca de cookie em outra aba atribua a resposta à sessão anterior. Logout, perda de autorização e troca de contexto descartam o cache privado. A aplicação revalida ao consultar, retornar à aba ou reconectar, sem polling periódico. A PWA precacheia o shell e arquivos públicos.

## 16. M9.4 — Ciclo de vida das sessões na PWA

Eventos de login/logout entre abas da mesma origem usam BroadcastChannel com uma mensagem sem identificadores ou segredos. Cada aba do aplicativo reabre o shell e resolve sua própria sessão. O evento de saída de página oculta a tela anterior e uma restauração por cache de navegação recarrega o shell antes de reapresentar dados. A interface do participante é desmontada ao detectar a perda de conexão e a restauração da conexão revalida sua sessão. A administração preserva na aba atual um formulário já em edição, com confirmação bloqueada offline e sem reenvio automático. O backend continua sendo a autoridade para expiração, revogação e titularidade. Na ausência de BroadcastChannel, a revalidação depende de foco, navegação ou nova requisição.

A compatibilidade de rollback da M9.5 é assimétrica. As estruturas da 0006 são aditivas. O índice da 0005 impõe unicidade mesmo para o binário anterior, que pode exibir um erro genérico diante do conflito. Manter o schema e reverter a aplicação preserva movimentações posteriores ao backup. A versão atual exige que 0005 e 0006 estejam aplicadas antes de assumir o tráfego, inclusive se o login de participantes estiver desabilitado.
