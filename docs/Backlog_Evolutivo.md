# Backlog evolutivo

Este documento é a fonte oficial do backlog do Controle de Bolão. As definições de alto nível de FUN03 a FUN12 e os identificadores TEC01 a TEC08 foram recuperados do histórico de planejamento no ChatGPT e confirmados pelo proprietário. A reconciliação com o histórico versionado do Git confirmou as entregas e recuperou pendências operacionais. As evoluções planejadas precisam de detalhamento antes da implementação.

## Funcionalidades concluídas

| ID    | Entrega                                   |
| ----- | ----------------------------------------- |
| FUN01 | Área individual do participante           |
| FUN02 | Autenticação de participantes por e-mail  |
| FUN13 | Próximos sorteios                         |
| FUN16 | Previsão de custos dos jogos em andamento |

### FUN16 — Previsão de custos dos jogos em andamento

**Concluída em 23/12/2026.** Requisitos aprovados em 22/12/2026. A validação técnica em produção foi aprovada. O administrador aprovou integralmente a validação funcional em produção.

- **Publicação.** O [PR #2](https://github.com/MateusLauriano/bolao-manager/pull/2) passou pelo [Quality do PR](https://github.com/MateusLauriano/bolao-manager/actions/runs/51449647917) e pelo [Quality da main](https://github.com/MateusLauriano/bolao-manager/actions/runs/51450395427), com 121 testes automatizados aprovados. O [deploy manual no Render](https://dashboard.render.com/web/srv-dc4vd249v7es738io9k0/deploys/dep-dcm600s9v7es73at24ag) publicou o commit `43dd02c3d03c612919781dc8f13b5fd035e4d0eb` com Auto-Deploy desativado.
- **Migration e conciliação.** A migration `0007_game_forecast` foi aplicada com sucesso em produção. Os 11 jogos existentes receberam previsão zero. A reconciliação integral dos indicadores financeiros, dos 39 saldos individuais, das baixas e do histórico não apresentou divergências.
- **Rollback.** A leitura e a escrita da versão `8f8999f76f229bb157c442ec54ca7000e101ae52` foram validadas em uma restauração isolada com a migration aplicada. A versão anterior preserva as previsões, mas ignora o total previsto em aberto ao calcular a diferença. Em caso de rollback, manter a migration e descontar esse total antes de usar a diferença para decisões financeiras.
- **Recuperação.** Os backups pré e pós-migração foram restaurados e validados. O atalho Backup Bolão e o M6.1 funcionaram com as oito migrations. Os hashes SHA-256 conferiram nas cópias locais e do OneDrive.
- **Aceite.** Foram verificados o indicador e seu detalhamento, a autenticação dos dois perfis, o isolamento das previsões nas telas e na API dos participantes e o funcionamento da PWA.

#### Requisitos aprovados

**Prioridade:** Alta.\
**Escopo:** Exclusivamente administrativo. Nenhuma informação sobre a previsão deve aparecer na área dos participantes.

- **Cadastro:** acrescentar o campo monetário opcional “Valor previsto do jogo”, com a máscara da UX12. Assumir zero quando o campo não for preenchido e permitir sua edição enquanto o jogo estiver em andamento.
- **Regras financeiras:** o valor previsto não gera lançamentos financeiros nem altera o saldo bancário, o saldo dos participantes ou a fatura em aberto. Preservar todas as regras de cobrança de contribuições. A previsão é independente do custo real, da contribuição individual e da quantidade de participantes.
- **Dashboard administrativo:** exibir o indicador clicável “Jogos previstos” com a soma dos valores previstos exclusivamente dos jogos com status administrativo “Em andamento”, independentemente da data do sorteio. Ao clicar, o administrador pode consultar os jogos que compõem o total.
- **Diferença:** saldo bancário − fatura em aberto − saldo dos participantes − Jogos previstos.
- **Finalização e cancelamento:** retirar a previsão do cálculo em ambos os casos. Na finalização, considerar exclusivamente o custo real informado para o jogo.
- **Histórico:** preservar o valor previsto no histórico do jogo, inclusive após finalização, baixa ou cancelamento.

## Evoluções funcionais planejadas

| ID    | Evolução                                                               |
| ----- | ---------------------------------------------------------------------- |
| FUN03 | Envio automático de mensagens pelo WhatsApp                            |
| FUN04 | Integração com Open Finance                                            |
| FUN05 | Relatórios gerenciais                                                  |
| FUN06 | Gráficos e indicadores                                                 |
| FUN07 | Exportação de dados                                                    |
| FUN08 | Anexos e comprovantes                                                  |
| FUN09 | Gestão de múltiplos bolões                                             |
| FUN10 | Múltiplos administradores                                              |
| FUN11 | Automatização de pagamentos                                            |
| FUN12 | Lembretes automáticos ao administrador sobre jogos pendentes de compra |

### FUN12 — Lembretes sobre jogos pendentes de compra

Notificar exclusivamente o administrador sobre jogos em andamento cuja compra ou finalização ainda esteja pendente. A preferência inicial é WhatsApp, com e-mail como alternativa. Horários e frequência serão definidos no detalhamento. O gatilho usa a situação administrativa do jogo. A FUN13 classifica sorteios pelo corte temporal e continua independente desse gatilho.

## Melhorias de experiência e usabilidade

| ID   | Melhoria                                                    | Situação                                                                  |
| ---- | ----------------------------------------------------------- | ------------------------------------------------------------------------- |
| UX08 | Identificação amigável no extrato financeiro administrativo | Validação visual aprovada. Publicação manual pendente.                    |
| UX09 | Extrato como tela inicial do participante                   | Concluída em 13/12/2026. Validação em produção aprovada.                  |
| UX10 | Padronização dos filtros de data                            | Concluída em 13/12/2026. Validação em produção aprovada.                  |
| UX11 | Padronização visual dos filtros de período                  | Validação funcional e visual aprovada. Aguardando publicação em produção. |
| UX12 | Padronização da máscara monetária                           | Validação funcional e visual aprovada. Aguardando publicação em produção. |

### UX08 — Identificação amigável no extrato financeiro administrativo

**Diagnóstico.** O extrato Financeiro lista os lançamentos bancários, identificados pela ausência de `personId`. A resposta administrativa já traz os cadastros (inclusive inativos), jogos e lançamentos do bolão. Cada recebimento ou devolução bancária aponta, por `originalId`, para o lançamento individual correspondente, que contém o `personId`. Nos estornos, `originalId` aponta para o lançamento original da mesma conta. Créditos coletivos e seus estornos compartilham o `collectiveId`. As baixas e seus estornos expõem `gameIds` a partir dos registros de obrigação, e lançamentos legados de jogo podem trazer `gameId`. Hoje, os detalhes mostram principalmente UUIDs, com links nomeados para jogos em baixas quando o cadastro está disponível.

**Proposta.** Gerar o contexto de exibição na área administrativa a partir dos dados já carregados. Preservar a descrição original, o tipo, a data e o valor. Acrescentar o contexto junto à descrição e evitar repeti-lo nos detalhes. Quando a própria descrição já identificar claramente a mesma entidade, evitar uma segunda menção equivalente.

| Lançamento                          | Na linha do extrato                                                                                                                             | Em Registro e referências                                                                                |
| ----------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------- |
| Recebimento e devolução             | Nome atual do participante, resolvido pelo lançamento individual vinculado, inclusive se o cadastro estiver inativo                             | Data e hora do registro e referência ao lançamento individual                                            |
| Estorno                             | Tipo da operação original e nome do participante quando houver vínculo individual. Estorno puramente bancário exibe apenas o contexto da origem | Lançamento original identificado por descrição, data e valor                                             |
| Crédito coletivo e estorno coletivo | Quantidade de beneficiários originais, apurada pelos lançamentos individuais do crédito original agrupados por `collectiveId`                   | Nomes dos beneficiários sob expansão e referência ao crédito original no estorno                         |
| Baixa de jogos e seu estorno        | Nome para um jogo ou quantidade para vários, usando também `gameId` quando houver apenas o vínculo legado                                       | Links com nomes dos jogos, sem repetir o nome exibido na linha, e referência à baixa original no estorno |

Manter os UUIDs disponíveis em uma seção recolhível de identificadores técnicos, com rótulos por referência disponível, incluindo lançamento, operação, origem, coletivo e jogos. Para referências sem correspondência, usar indicação discreta de indisponibilidade nos detalhes e manter o UUID para rastreabilidade. Resolver apenas vínculos existentes, sem deduzir identidades pelo texto, pela data ou pelo valor. Os nomes refletem o cadastro atual.

**Desempenho e isolamento.** Criar índices em memória por ID e por coletivo, uma vez por conjunto de dados carregado, evitando varrer o histórico para cada linha. A proposta dispensa consultas adicionais, alterações no contrato da API e migração ou preenchimento retroativo. A validação deve medir o tempo de montagem e renderização com histórico representativo e confirmar que o volume da resposta e a contagem de consultas permanecem iguais. Restringir o contexto à interface administrativa. A área individual autenticada usa uma consulta separada, limitada ao bolão e ao participante da sessão. Preservar essa consulta e sua resposta, bem como descrições armazenadas, registros, saldos e regras financeiras.

**Aceite.** Validar lançamentos históricos e novos, inclusive participante renomeado ou inativo, vínculo ausente, estornos parciais, coletivo com alteração posterior no cadastro de ativos e baixa de um ou vários jogos. Conferir no iPhone e no desktop que nomes e descrições longos quebram linha sem esconder o valor ou as ações, e que os detalhes e UUIDs podem ser consultados sem rolagem horizontal. Verificar também a apresentação na consulta administrativa de estornos e a paridade dos vínculos na demonstração, que simula as movimentações com dados locais.

### UX09 — Extrato como tela inicial do participante

Após autenticação e na abertura com sessão válida, abrir Meu extrato com saldo, situação financeira e acesso à chave PIX acima dos lançamentos. A navegação tem Extrato, Jogos e Perfil. Jogos reúne próximos sorteios da FUN13 e histórico individual. Preservar acesso e cópia do PIX, paginação, filtros, ordenação e isolamento dos dados individuais.

### UX10 — Padronização dos filtros de data

Inicializar e restaurar os períodos de consulta com a data local de hoje em America/Sao_Paulo e a data de 30 dias corridos antes, com ambas as extremidades inclusivas. Preservar edições manuais em atualizações de dados e renderizações. A regra atende Meu extrato, Financeiro, extrato no detalhe de Participantes, histórico de Estornos, lista administrativa de Jogos (sorteio, cadastro ou encerramento) e seleção de jogos para baixa financeira (finalização).

### UX11 — Padronização visual dos filtros de período

Aplicar um layout compartilhado às seis consultas da UX10, com datas lado a lado quando couberem, filtros complementares alinhados e ação secundária para restaurar somente as datas.

### UX12 — Padronização da máscara monetária

Aplicar uma máscara compartilhada aos campos monetários, com digitação em centavos, formatação pt-BR imediata, edição e colagem. Preservar os limites existentes e a conversão exata em centavos inteiros.

## Demandas técnicas concluídas

### TEC03 — Cópia independente e recuperação pelo OneDrive pessoal

**Concluída e aprovada pelo administrador em 22/12/2026.** O atalho `Backup Bolão.command` na Mesa do MacBook reutiliza o mecanismo M6.1 e preserva o original local. A recuperação integral da cópia baixada do OneDrive foi validada sem divergências, sem alterações na produção ou na infraestrutura e sem custo adicional. Consulte o [registro de aceite](Operacao_e_Recuperacao.md#aceite-da-tec03).

### TEC11 — Correção de vulnerabilidades e atualização de dependências

**Concluída e aprovada pelo administrador em 22/12/2026.** Prioridade alta. O administrador aprovou os seis itens do checklist de validação funcional em produção.

- **Correções.** A atualização do ambiente de testes para `jsdom` 27.4.0 permitiu usar [`parse5` 8.1.1](https://github.com/advisories/GHSA-wp8c-jm64-5g84). O lockfile passou a resolver [`semver` 7.8.6 no Fastify e 6.3.2 no Babel](https://github.com/advisories/GHSA-rfgr-cjwv-66j6). A atualização de [`minimatch` para 11.0.22](https://github.com/advisories/GHSA-3924-r96c-gp9w) corrigiu o apontamento na cadeia do `typescript-eslint`.
- **Auditorias.** A auditoria de produção passou de uma vulnerabilidade moderada para zero. A completa passou de duas altas e cinco moderadas para zero altas, zero críticas e quatro moderadas nas dependências de build da PWA. A [TEC09](#tec09--vulnerabilidades-residuais-na-cadeia-de-build-da-pwa) permanece aberta para esses quatro apontamentos.
- **Qualidade.** Os 119 testes automatizados passaram. O GitHub Actions Quality aprovou integralmente o [PR #1](https://github.com/MateusLauriano/bolao-manager/actions/runs/51213029158) e a [`main` após o merge](https://github.com/MateusLauriano/bolao-manager/actions/runs/51213882049).
- **Produção.** O [deploy manual no Render](https://dashboard.render.com/web/srv-dc4vd249v7es738io9k0/deploys/dep-dclht8mc6qcc73dbptag) do commit `8f8999f76f229bb157c442ec54ca7000e101ae52` atingiu o estado Live. O endpoint `/api/health` respondeu com HTTP 200. A intervenção preservou as regras financeiras, a autenticação, as permissões e o banco de dados, sem migrations.

## Pendências técnicas

| ID    | Pendência                                                                                                                                                                                                                                                                                                                                                       |
| ----- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| TEC01 | Confirmar a retenção nativa efetivamente disponível no Neon.                                                                                                                                                                                                                                                                                                    |
| TEC02 | Evolução futura — automatizar integralmente a geração, a verificação e o armazenamento independente do backup criptografado.                                                                                                                                                                                                                                    |
| TEC04 | Validar a identificação segura do IP de origem no Render e a separação dos limites de autenticação. Com a lista de proxies confiáveis vazia, o IP do proxy pode agrupar acessos legítimos. Os limites padrão são 20 solicitações de código e 60 verificações por IP por hora. Distribuir os primeiros acessos enquanto persistir esse risco de disponibilidade. |
| TEC05 | Avaliar autenticação em duas etapas para a administração.                                                                                                                                                                                                                                                                                                       |
| TEC06 | Medir o tempo completo de recuperação do serviço, incluindo acesso à cópia, restauração, reconfiguração e validação.                                                                                                                                                                                                                                            |
| TEC07 | Monitorar os limites dos planos gratuitos do Render e do Neon e reavaliar a disponibilidade se o uso mudar.                                                                                                                                                                                                                                                     |
| TEC08 | Avaliar desempenho e escalabilidade conforme o uso, incluindo inicialização a frio e impacto da concorrência.                                                                                                                                                                                                                                                   |
| TEC09 | Atualizar a cadeia de build da PWA para tratar os achados moderados remanescentes da auditoria npm.                                                                                                                                                                                                                                                             |
| TEC10 | Evolução futura de baixa prioridade — avaliar a integração da geração e do download do backup criptografado à interface administrativa. A recuperação permanece externa.                                                                                                                                                                                        |

### Pendências técnicas sem identificador histórico recuperado

- **HTTP 401 no piloto:** investigar as oito respostas observadas na M9.5.8. A causa permanece indeterminada. Se ocorrer novamente, correlacionar horário, rota e contexto de autenticação sem registrar segredos.
- **Sessões após desativação emergencial:** validar o bloqueio enquanto o acesso estiver desabilitado e o comportamento de sessões e códigos anteriores após reativação. Verificar quando é necessária revogação persistente.
- **OAuth e ocorrências no uso real:** acompanhar a validade do refresh token e tratar falhas de entrega, autenticação, sessão e PWA. Registrar horário, funcionalidade e sintoma sem endereços, códigos, tokens ou dados financeiros.
- **Privacidade:** definir retenção e descarte de cadastros, dados financeiros e backups e o atendimento a pedidos de titulares.
- **Infraestrutura:** documentar as regiões ativas do Render e do Neon.
- **Banco de dados:** avaliar a separação dos papéis de aplicação e migração conforme a ADR.

### TEC09 — Vulnerabilidades residuais na cadeia de build da PWA

**Aberta.** Permanecem quatro apontamentos moderados em `glob`, `minimatch`, `workbox-build` e `vite-plugin-pwa`. O Workbox 7.4.1 ainda exige `glob` ^11.0.1, sem correção nessa linha. O plugin 2.0.0 mantém essa cadeia.

- **`glob` 11.1.0 via `workbox-build`.** Os avisos de severidade moderada tratam de varredura de arquivos que pode continuar após cancelamento e de exclusões absolutas que podem falhar para determinados diretórios de build. Os efeitos possíveis são consumo excessivo de recursos ou inclusão indevida de arquivos no artefato. As regras de seleção e os caminhos do build do projeto são definidos no repositório. [GHSA-3g3m-2fjr-6pw4](https://github.com/advisories/GHSA-3g3m-2fjr-6pw4) e [GHSA-c6wh-w8c3-cv3g](https://github.com/advisories/GHSA-c6wh-w8c3-cv3g).
- **`minimatch` 10.2.6 via `glob` do Workbox.** Os avisos moderados tratam de consumo excessivo de recursos ao processar certos padrões e de correspondência incorreta de padrões escapados. O uso identificado está nas ferramentas de build, com padrões de cache definidos no projeto. O `minimatch` de produção é resolvido separadamente. [GHSA-g3hv-75wg-m249](https://github.com/advisories/GHSA-g3hv-75wg-m249) e [GHSA-c859-jr93-m5j4](https://github.com/advisories/GHSA-c859-jr93-m5j4).
- **`workbox-build` e `vite-plugin-pwa`.** A auditoria atribui severidade moderada a ambos pela cadeia acima. Planejar uma atualização compatível do Workbox e validar precache, inicialização offline, isolamento da API do cache e atualização do service worker. O downgrade do plugin sugerido pelo npm exige revisão de compatibilidade e fica fora da correção direcionada.
- **`minimatch` 11.0.9 via `typescript-eslint`.** A TEC11 atualizou essa cópia para 11.0.22 e eliminou o aviso de interferência no cache na auditoria da TEC11. A cadeia do Workbox continua pendente. [GHSA-3924-r96c-gp9w](https://github.com/advisories/GHSA-3924-r96c-gp9w).

O [guia operacional](Operacao_e_Recuperacao.md) mantém os procedimentos vigentes de backup, recuperação e desativação emergencial.
