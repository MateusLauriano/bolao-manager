# Architecture Decision Record (ADR) — Controle de Bolão

**Status:** aprovado para início da implementação  
**Data:** 13 de agosto de 2026  
**Escopo:** decisões técnicas da versão 1; a Especificação Funcional (SFS) é a autoridade para regras de produto.

> Este ADR não define telas, APIs, modelo de banco, SQL ou código. Ele fixa as escolhas e os limites técnicos para a implementação.

## 1. Objetivos técnicos

1. **Simplicidade operacional:** uma única aplicação implantável, um processo de execução e uma fonte de dados transacional.
2. **Baixa manutenção:** dependências maduras, poucas peças de infraestrutura e procedimentos explícitos de backup, restauração e atualização.
3. **Integridade e auditabilidade:** toda operação que altera o estado financeiro deve ser atômica, validada no servidor e preservada no histórico conforme a SFS.
4. **Legibilidade e evolutividade:** TypeScript ponta a ponta, limites claros entre interface, regras de domínio e persistência; regras financeiras não podem ficar espalhadas pela interface.
5. **Boa experiência em notebook e iPhone:** SPA responsiva, acessível, rápida e sem depender de largura de desktop.
6. **Baixo custo:** operar tipicamente em até US$ 5/mês, sem banco gerenciado separado na versão 1.
7. **Portabilidade:** execução local por contêiner e backup lógico independente do provedor de hospedagem.
8. **Recuperabilidade:** perda ou indisponibilidade do servidor não deve tornar os dados irrecuperáveis.

## 2. Arquitetura Geral

### Decisão

Adotar um **monólito modular full-stack**: uma SPA React servida pelo mesmo processo Node.js que executa o backend Fastify. O processo acessa uma única base SQLite em volume persistente. A aplicação será implantada como um único contêiner no Railway, com uma réplica.

```text
iPhone / notebook
       │ HTTPS
       ▼
┌─────────────────────────────────────────────────┐
│ Aplicação única (contêiner Node.js)              │
│  ┌──────────────┐       ┌─────────────────────┐  │
│  │ SPA React    │ JSON  │ Fastify             │  │
│  │ interface    │◄────►│ validação e domínio  │  │
│  └──────────────┘       └─────────┬───────────┘  │
│                                    │ Drizzle ORM │
└────────────────────────────────────┼─────────────┘
                                     ▼
                           SQLite em volume persistente
                                     │
                       backup lógico criptografado diário
                                     ▼
                       armazenamento externo (Cloudflare R2)
```

### Por que esta arquitetura

O volume de dados e de usuários é pequeno, mas as operações financeiras exigem consistência. SQLite fornece transações ACID e elimina custo, rede e administração de um banco separado. Um monólito evita sincronização de tipos, múltiplos deploys e observabilidade distribuída. Uma réplica é deliberada: SQLite em arquivo não deve receber escrita concorrente de múltiplas instâncias.

### Alternativas consideradas

| Alternativa | Vantagens | Desvantagens | Decisão |
|---|---|---|---|
| Monólito React + Fastify + SQLite | Menos infraestrutura, transações locais, baixo custo e fácil execução local | Não escala horizontalmente para escrita | **Escolhida**: atende com folga ao uso individual. |
| SPA estática + backend serverless + banco externo | Deploy independente e escala automática | Banco, conexões e custos adicionais; mais componentes; SQLite não se adequa ao filesystem efêmero | Rejeitada para V1. |
| Backend e frontend em repositórios/serviços separados | Isolamento de deploy | Duplicação de contratos e manutenção sem ganho para um único desenvolvedor | Rejeitada. |
| Aplicação desktop/local somente | Offline pleno e custo zero | Sem acesso web simples entre dispositivos; atualização e backup dependem do computador | Mantida como modo futuro, não como entrega primária. |

## 3. Stack Tecnológica

| Área | Decisão | Justificativa e alternativa descartada |
|---|---|---|
| Linguagem | **TypeScript com modo estrito** | Reduz falhas em valores, estados e contratos. JavaScript puro tem menos proteção para regras financeiras. |
| Frontend | **React 19 + Vite** | Ecossistema maduro, produtividade alta e build simples para SPA. Next.js não agrega valor em uma interface autenticada sem necessidade de SSR. |
| Backend | **Node.js LTS + Fastify** | HTTP rápido, tipável, com validação e logs estruturados simples. Express é mais conhecido, mas exige mais convenções e integrações manuais; NestJS adiciona abstração excessiva. |
| Banco | **SQLite (arquivo único)** | ACID, custo zero, portável, adequado ao volume e à réplica única. PostgreSQL é a rota de crescimento, mas seria infraestrutura desnecessária agora. |
| ORM e migrações | **Drizzle ORM + drizzle-kit** | Tipagem próxima de SQL, migrações versionadas e baixo peso. Prisma é produtivo, porém adiciona engine e abstrações maiores para este caso. |
| Estado | **TanStack Query para estado do servidor; estado local React e parâmetros de URL para estado de interface; sem store global inicialmente** | Evita duplicar dados remotos no cliente e mantém filtros/ordenação compartilháveis. Zustand/Redux só entram se surgir estado cliente verdadeiramente global e duradouro; hoje seriam complexidade prematura. |
| Componentes/estilo | **Tailwind CSS + shadcn/ui (Radix UI)** | Componentes acessíveis e ajustáveis sem runtime visual pesado; bom controle responsivo. MUI acelera protótipos, mas é mais pesado e impõe mais convenções visuais. |
| Roteamento | **TanStack Router** | Rotas tipadas, busca/filtros na URL e integração natural com a stack de consulta. React Router é válido, mas oferece menos tipagem de parâmetros por padrão. |
| Validação | **Zod, compartilhado entre bordas quando fizer sentido** | Uma fonte declarativa para formulário e servidor; a validação do servidor é obrigatória. Validação somente no cliente é insegura e duplicar regras manualmente causa divergência. |
| Formulários | **React Hook Form + adaptador Zod** | Bom desempenho em celular, tratamento consistente de erros e pouco código incidental. Formulários controlados manualmente aumentariam repetição. |
| Testes | **Vitest, Testing Library, Playwright** | Cobrem regras, integração e fluxos reais no navegador com uma pilha rápida e consolidada. |
| Qualidade | **ESLint, Prettier, TypeScript, Husky/lint-staged e GitHub Actions** | Padronizam revisão e impedem regressões básicas antes de integrar. |
| Empacotamento | **Docker multi-stage** | Produz a mesma unidade no notebook e na hospedagem. Dependência do ambiente do provedor dificulta reprodução local. |
| Datas e moeda | **date-fns; inteiros em centavos no domínio; `Intl` para apresentação pt-BR** | Evita imprecisão de ponto flutuante e preserva data/hora local de forma explícita. Bibliotecas monetárias são dispensáveis se valores de domínio nunca forem `number` decimal. |

**Regra transversal:** valores financeiros serão armazenados e calculados como inteiros de centavos. A conversão de entrada e a formatação de saída ocorrem nas bordas; `float`/`double` não é permitido para regra financeira.

## 4. Estrutura do Projeto

O repositório será organizado por responsabilidades e domínios, sem separar frontend e backend em repositórios distintos.

- **Aplicação cliente:** rotas, composição de páginas, componentes reutilizáveis, formulários e adaptadores de consulta. Não contém regra financeira autoritativa.
- **Design system local:** componentes de base, padrões de acessibilidade, tokens de estilo e utilitários de apresentação.
- **Domínio:** casos de uso e regras de negócio de participantes, jogos, movimentações, estornos, auditoria, indicadores e backup. É independente de HTTP, React e ORM e concentra as transações de escrita.
- **Aplicação servidor:** composição HTTP, autenticação de administrador, validação de entrada, serialização de resposta e mapeamento de erros. Encaminha comandos ao domínio; não reimplementa regras.
- **Infraestrutura:** conexão SQLite, repositórios, migrações, relógio, identificadores, logging, armazenamento de backup e configuração de ambiente.
- **Contratos compartilhados:** tipos, esquemas de validação e erros públicos estritamente necessários para cliente e servidor. Não expõe detalhes de persistência.
- **Testes:** espelham as responsabilidades: unidade de domínio, integração de infraestrutura/servidor e ponta a ponta de fluxos.
- **Operação:** Docker, CI, scripts de migração, backup e restauração. Segredos nunca ficam no repositório.

## 5. Estratégia de Persistência

### SQLite

- Um único arquivo SQLite no diretório montado como volume persistente; nenhum dado de produção pode ser escrito no filesystem efêmero do contêiner.
- Ativar modo WAL, integridade referencial e `busy_timeout`. WAL melhora a convivência entre leituras e uma escrita, compatível com o perfil de uso. A aplicação continua com **uma instância** para preservar a premissa de arquivo local.
- Toda alteração de negócio composta deve ocorrer em uma transação. Em especial, operações que criam múltiplas movimentações, histórico ou substituem dados por importação são indivisíveis.
- Indicadores financeiros são calculados a partir de lançamentos válidos; caches ou projeções, se introduzidos no futuro, devem ser reconstruíveis e nunca ser a única verdade.

### Backup e restore

- **Backup lógico exportável:** arquivo JSON versionado, completo e validável, gerado sob demanda conforme a SFS. É o mecanismo de portabilidade e restauração pelo usuário.
- **Backup operacional automático:** uma tarefa diária executa backup consistente do SQLite, verifica sua integridade e envia cópia criptografada para bucket privado Cloudflare R2. Retenção: 35 diários e 12 mensais. O segredo de criptografia fica apenas no cofre de variáveis do Railway e em cópia offline do administrador.
- **Cópia sob controle do usuário:** recomendar exportar o backup lógico após operações relevantes e guardá-lo em armazenamento pessoal confiável. Backup de provedor não substitui essa cópia.
- **Restore lógico:** validar formato, versão, completude e relações antes da confirmação; somente então substituir todo o conjunto dentro de uma transação. Falha em qualquer etapa mantém a base atual intacta, conforme SFS.
- **Recuperação de desastre:** restaurar primeiro o último backup operacional em ambiente isolado, verificar integridade e então promover; para retorno funcional desejado pelo usuário, usar a importação lógica confirmada. Registrar cada restauração/importação no histórico.

### Migrações e versionamento

- O esquema evolui exclusivamente por migrações Drizzle imutáveis e ordenadas, versionadas no Git e aplicadas uma vez na inicialização de release.
- O deploy aborta antes de servir tráfego se uma migração falhar. Em banco pequeno, será feito backup operacional imediatamente antes de cada migração.
- Uma migração publicada não é editada. Correções usam nova migração. Mudanças incompatíveis exigem etapa de compatibilidade e plano de rollback.
- A versão do aplicativo, das migrações e do formato de backup será registrada nos artefatos de backup e nos logs de startup.

## 6. Estratégia de Hospedagem

### Comparação

| Plataforma | Adequação | Vantagens | Limitações relevantes |
|---|---|---|---|
| **Railway** | Alta | Contêiner único, volume persistente, deploy Git simples, variáveis e logs no mesmo lugar | Plano Hobby pago; volume é de uma instância e não substitui backup externo. |
| Render | Média | Fluxo simples e discos persistentes em serviços pagos | Free não preserva disco; disco não permite múltiplas instâncias; banco grátis expira. |
| Fly.io | Média | Volumes, snapshots e boa portabilidade de contêiner | Mais operação (máquinas/regiões/volumes); volumes não replicam automaticamente; custo por recurso. |
| Vercel | Baixa para esta arquitetura | Excelente para SPA estática e UX de deploy | Funções têm filesystem efêmero; exige banco externo, removendo a simplicidade do SQLite. |
| Cloudflare | Média/baixa | Baixo custo para SPA e Workers/D1; R2 excelente para backup | Exigiria adaptar persistência ao modelo D1/Durable Objects e aumenta a especialização da solução. |
| VPS gerenciado | Alta, mas posterior | Controle total e custo previsível | Patches, monitoramento e backup passam a ser responsabilidade operacional direta. |

### Decisão de produção

Usar **Railway Hobby**, um serviço Docker Node.js, **uma réplica**, volume persistente para SQLite e domínio HTTPS. Usar **Cloudflare R2** somente como destino privado de backup externo; não como banco. O código e a infraestrutura ficam no GitHub privado, com deploy automático a partir da branch principal após CI aprovado.

Essa divisão preserva a simplicidade de um único runtime e adiciona apenas uma dependência de recuperação, que é justificável porque volume persistente não protege contra erro operacional, corrupção ou indisponibilidade do provedor.

### Custo esperado

- Railway Hobby: mínimo de **US$ 5/mês**, já convertido em crédito de uso; para este contêiner pequeno e volume reduzido, o objetivo é permanecer nessa faixa.
- Volume Railway: cerca de **US$ 0,15/GB/mês**, cobrado conforme uso; está dentro do crédito enquanto o consumo total não o ultrapassar.
- Cloudflare R2: volume de backup deste produto tende a ser muito pequeno; verificar a tabela vigente antes da contratação. Configurar alerta de orçamento.
- Domínio próprio é opcional; o domínio fornecido pela Railway é suficiente no início.

Os preços são referências de agosto de 2026 e devem ser reconferidos antes da ativação. Railway informa plano Hobby de US$ 5/mês com US$ 5 de uso incluído e armazenamento em volume; Render não disponibiliza disco persistente no plano gratuito; Fly cobra máquina e volume separadamente. [Railway](https://docs.railway.com/pricing/plans), [Render](https://render.com/docs/free), [Fly.io](https://fly.io/docs/about/pricing/).

## 7. Estratégia Offline

### Indisponibilidade do servidor

Na V1, o sistema não aceitará escrita offline no navegador. A SPA exibirá indisponibilidade clara e manterá apenas a última interface carregada como leitura não garantida. Não haverá fila local de operações financeiras: reenviar automaticamente uma contribuição ou estorno após reconexão cria risco de duplicidade e auditoria ambígua.

O usuário poderá recuperar acesso por dois caminhos: aguardar o retorno do servidor ou iniciar uma instância local usando o mesmo contêiner e importar um backup lógico previamente exportado. Portanto, backup regular é requisito operacional, não recurso opcional.

### Execução local futura

O Docker deve aceitar um volume local e variáveis de ambiente equivalentes às de produção. SQLite e o formato de backup não dependem de Railway. O modo local será funcionalmente equivalente, com backup para arquivo local e sem necessidade de R2. É uma rota de continuidade, não sincronização bidirecional com a nuvem.

Uma PWA com cache de assets pode ser adicionada mais tarde para abertura da interface sem rede, mas não muda a regra: operações de escrita aguardam o servidor. Para offline transacional real seriam necessários sincronização, resolução de conflito e identificadores de comando; isso não é proporcional à V1.

## 8. Estratégia de Atualizações

1. Todo trabalho entra por branch curta e pull request, mesmo com um único desenvolvedor.
2. A CI executa formato, lint, checagem de tipos, testes unitários/integração e E2E essencial antes do merge.
3. O merge na branch principal gera imagem imutável e deploy automático no Railway.
4. Antes de migrar, o processo cria/valida um backup operacional. Depois, aplica migrações e executa verificação de saúde e um conjunto mínimo de verificações de integridade.
5. Falha antes de concluir a migração impede promoção. Falha posterior requer rollback de código apenas quando a migração for compatível; se não for, restaura-se o backup e faz-se uma nova correção. Nunca se reverte esquema por adivinhação.
6. Releases recebem versão semântica e notas curtas, inclusive versão mínima de backup suportada.

O banco fica no volume persistente, separado da imagem de deploy. Portanto, redeploy ou rollback de código não pode apagar dados. A única rotina autorizada a substituir dados é a importação/restauração confirmada e auditada.

## 9. Segurança

- **Acesso:** implementar uma barreira de administrador único, fora do escopo funcional de gestão de usuários: senha forte armazenada somente como hash Argon2id em variável de ambiente, sessão opaca em cookie `HttpOnly`, `Secure`, `SameSite=Strict`, expiração curta e logout. Isso protege o acesso público sem introduzir perfis ou permissões de produto.
- **Força bruta e sessão:** rate limit em login e operações sensíveis; rotação do identificador de sessão no login; nenhuma credencial em `localStorage`.
- **API:** HTTPS obrigatório, CORS restrito ao domínio próprio, proteção CSRF para escritas autenticadas, limite de tamanho de corpo, validação Zod em toda entrada e respostas de erro padronizadas. A interface não é fronteira de confiança.
- **Dados:** SQLite no volume privado do runtime; bucket R2 privado; backups criptografados antes do envio; segredos exclusivamente em variáveis do provedor e GitHub Secrets. `.env`, banco, backups e logs não entram no Git.
- **Operações críticas:** transações, confirmação explícita de produto, validação autoritativa do estado atual e idempotência por chave de comando para requisições de escrita. Isso reduz duplicidade por toque repetido, timeout ou retry.
- **Erros:** nunca retornar stack trace, SQL, caminho interno ou segredo ao cliente. Mensagens públicas seguem a SFS; detalhe técnico é registrado no servidor.
- **Dependências:** atualizações de segurança mensais, auditoria de dependências na CI e dependabot/alternativa equivalente com revisão humana.

## 10. Logging

- Usar **Pino** no servidor, em JSON estruturado. Cada evento contém timestamp UTC, nível, versão, ambiente, `requestId`, rota/método, status e duração; comandos de negócio incluem tipo e identificadores não sensíveis.
- Registrar como `info` inícios/conclusões de comandos e backup; `warn` para validações de segurança, rate limit e falhas recuperáveis; `error` para falhas inesperadas.
- Nunca registrar senha, cookie, token, conteúdo integral de backup, dados de sessão ou detalhes financeiros desnecessários.
- Os logs de infraestrutura não substituem o histórico de auditoria da SFS: o histórico é registro de negócio imutável; logs são diagnóstico técnico e possuem retenção limitada.
- Centralizar falhas não tratadas em **Sentry** (plano gratuito, se disponível na implantação), com source maps privados, filtro de dados sensíveis e alerta por e-mail. Se não for adotado inicialmente, manter adaptador de observabilidade para adicioná-lo sem alterar domínio.
- Criar procedimento de suporte: usar `requestId` para correlacionar erro relatado com log, verificar saúde, espaço do volume, sucesso do último backup e integridade da base, nessa ordem.

## 11. Testes

| Camada | Ferramenta | Cobertura prioritária |
|---|---|---|
| Unitários | Vitest | Cálculos em centavos, transições de estado, saldo estornável, normalização de nomes, indicadores e geração de texto do WhatsApp. Sem banco ou HTTP. |
| Integração | Vitest + SQLite temporário | Transações de casos de uso, integridade de relações, importação atômica, migrações, repositórios, validação HTTP e autenticação. |
| Interface | Testing Library | Componentes acessíveis, estados de carregamento/erro/vazio, formulários e mensagens públicas. Sem testar detalhes internos de implementação. |
| Ponta a ponta | Playwright | Fluxos críticos no navegador: participante, contribuição, jogo, estorno, inativação, backup/importação, auditoria e proteção de acesso; executar em viewport desktop e iPhone. |

Regras financeiras e cenários de aceite da SFS são testes obrigatórios de regressão. O padrão mínimo de merge é: lint, tipos e testes unitários/integração verdes; E2E crítico verde na CI. Não será adotada meta cega de cobertura percentual: cobertura de decisões e casos extremos da SFS é mais útil que linhas executadas.

## 12. Convenções de Código

- **Nomes:** inglês no código, português apenas em textos de produto. `camelCase` para variáveis/funções, `PascalCase` para tipos/componentes/classes, `UPPER_SNAKE_CASE` para constantes de ambiente. Nomes devem expor intenção (`calculateContributionBalance`), não abreviações opacas.
- **Pastas:** organizar primeiro por domínio e responsabilidade; coesionar cada caso de uso com seus tipos, validações e testes. Evitar pastas genéricas de crescimento ilimitado como `utils` ou `helpers`.
- **Componentes:** um componente por arquivo, `PascalCase`; páginas só compõem interface e coordenam dados. Componentes reutilizáveis não conhecem domínio financeiro.
- **Hooks:** prefixo `use`; um hook tem responsabilidade única e não esconde escrita de dados sem ação explícita do chamador.
- **Serviços/casos de uso:** verbos no infinitivo em inglês, dependências recebidas por injeção simples; regras de domínio não importam React, Fastify ou Drizzle.
- **Tipagem:** `strict: true`; proibido `any`; usar `unknown` e validação; tipos de domínio explícitos; não expor entidade de persistência diretamente para a UI.
- **Erros:** erros de domínio previsíveis e tipados; mapeamento central para mensagens públicas. Exceções inesperadas são logadas uma vez na borda.
- **Comentários:** explicar motivo, restrição ou decisão não óbvia; não narrar o que o código já torna evidente. Decisões duradouras referenciam este ADR ou uma decisão complementar.
- **Organização:** funções curtas e puras quando possível; escrita passa por caso de uso transacional; imports por alias estável; formatação/lint automáticos e sem debates manuais de estilo.

## 13. Escalabilidade e evolução

A evolução deve preservar o domínio e trocar somente as bordas necessárias.

| Evolução | Caminho previsto sem reescrita |
|---|---|
| Autenticação e múltiplos usuários | Substituir a barreira de administrador por identidade e autorização no módulo de acesso; adicionar ator ao histórico. Casos de uso continuam sendo o ponto de validação. |
| Mais tipos de loteria | Introduzir políticas/configurações de jogo no domínio e tipos discriminados, mantendo o núcleo de movimentações e auditoria. Não criar condicionais espalhadas por telas. |
| Relatórios e estatísticas | Criar consultas de leitura/projeções derivadas das movimentações imutáveis. Consultas complexas podem ganhar índices ou read model sem alterar a verdade financeira. |
| Notificações | Emitir eventos de domínio após transação confirmada e tratá-los por adaptadores assíncronos (e-mail/push/WhatsApp assistido). Nunca enviar antes do commit. |
| Mais volume/concorrência | Migrar SQLite para PostgreSQL por trás dos repositórios, mover backup para serviço gerenciado e escalar backend horizontalmente. A troca é deliberada quando houver múltiplos escritores ou necessidade real de alta disponibilidade. |

SQLite não é uma limitação relevante para a V1; é uma decisão consciente de adequação. A fronteira de repositório e o domínio independente do ORM evitam que uma futura migração de banco obrigue reescrever interface e regras.

## 14. Riscos Arquiteturais

| Risco | Impacto | Mitigação |
|---|---|---|
| Perda/corrupção do volume SQLite | Perda de dados | Backup diário externo criptografado, exportação lógica manual, teste periódico de restauração e verificação de integridade. |
| Escritas duplicadas por rede instável ou toque repetido | Saldo incorreto | Confirmação, desabilitação de envio durante processamento, chave de idempotência e transação no servidor. |
| Migração defeituosa | Indisponibilidade ou incompatibilidade de dados | Migração revisada/testada, backup prévio, deploy abortável e plano de rollback. |
| Exposição pública sem controle de acesso | Alteração indevida de dados | Barreira de administrador, HTTPS, rate limit, sessão segura e segredos fora do código. |
| Confundir backup de plataforma com recuperação completa | Falsa sensação de segurança | Cópia externa, retenção definida e exercício trimestral de restore. |
| Crescimento de regra financeira na UI | Divergência e regressão | Domínio autoritativo, testes de cálculo e validação do servidor. |
| Dependência de plano/preço de fornecedor | Aumento de custo ou indisponibilidade | Docker, SQLite e backup lógico portáveis; revisar custo trimestralmente; possibilidade de migrar para VPS. |
| Offline com fila de comandos | Duplicidade/conflito de auditoria | Não suportar escrita offline na V1; introduzir somente com desenho formal de sincronização. |
| Logs com dados sensíveis | Exposição de privacidade | Redação de campos, revisão de logging e retenção curta. |

## 15. Decisões Arquiteturais — contrato de implementação

1. Implementar como monólito modular React + Fastify em TypeScript estrito.
2. Servir SPA e backend pelo mesmo contêiner Docker e domínio HTTPS.
3. Usar SQLite em volume persistente, uma única réplica e modo WAL.
4. Usar Drizzle ORM e migrações imutáveis, ordenadas e versionadas no Git.
5. Executar toda escrita financeira/operacional em transação no domínio.
6. Armazenar e calcular valores financeiros como inteiros em centavos; formatar com `Intl` pt-BR.
7. Usar React 19, Vite, Tailwind CSS, shadcn/ui e Radix UI na interface.
8. Usar TanStack Router; manter filtros e ordenação relevantes na URL.
9. Usar TanStack Query para estado do servidor; não adotar store global na V1.
10. Usar Zod para validar entrada e React Hook Form para formulários; o servidor é a autoridade de validação.
11. Não implementar escrita offline nem fila local de comandos na V1.
12. Usar backup lógico JSON completo/versionado para exportação e importação atômica conforme SFS.
13. Criar backup operacional diário, verificado, criptografado e armazenado externamente no Cloudflare R2, com retenção 35 diária/12 mensal.
14. Hospedar no Railway Hobby, com uma instância Node.js, volume persistente e deploy pelo GitHub; reservar Cloudflare R2 para backup.
15. Separar a imagem da aplicação do volume de dados; deploy/rollback de código não pode apagar banco.
16. Exigir CI antes do merge e deploy automatizado após aprovação; fazer backup antes de migração.
17. Proteger o produto com acesso de administrador único, Argon2id, sessão em cookie seguro, HTTPS, rate limit e proteção CSRF.
18. Aplicar chaves de idempotência às escritas para impedir duplicidade por retry.
19. Usar Pino para logs estruturados e Sentry/adaptador equivalente para exceções, sem registrar segredos ou backup.
20. Usar Vitest, Testing Library e Playwright; transformar regras e critérios de aceite da SFS em regressão automatizada.
21. Manter regras de domínio independentes de React, Fastify, Drizzle e provedor de hospedagem.
22. Organizar código por domínio e responsabilidade; proibir `any`, lógica financeira autoritativa no cliente e edição de migração já publicada.

## Autoavaliação

A arquitetura é propositalmente conservadora: privilegia consistência, portabilidade e manutenção de uma pessoa acima de escala distribuída. Seu ponto fraco principal é a disponibilidade de uma única instância SQLite: uma falha do host interrompe o serviço até a recuperação, embora os backups preservem os dados. Para o uso individual, o custo e a complexidade de alta disponibilidade não se justificam.

Também há dependência de dois provedores (Railway e R2), introduzida exclusivamente para recuperação. Ela é aceitável porque ambos são substituíveis: o contêiner, o arquivo SQLite e o backup lógico permitem migração para outro host. As melhorias que merecem reavaliação quando o uso crescer são autenticação por identidade, PostgreSQL para múltiplos escritores, monitoramento com alertas e uma estratégia offline formal. Nenhuma delas deve ser antecipada sem evidência de necessidade.
