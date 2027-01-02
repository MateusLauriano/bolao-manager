# Backlog evolutivo

**Controle de Bolão · Base D.7 de 26/12/2026 · Atualização de 01/01/2027**

Fonte oficial única para o estado das evoluções. Os prefixos FUN, UX e TEC indicam funcionalidade, usabilidade e técnica. O proprietário confirmou o planejamento original de FUN03 a FUN12 e os identificadores TEC01 a TEC08. O [Plano](Plano_Implementacao_MVP.md) registra a trajetória e a [SFS](Especificacao_Funcional_SFS.md) detalha o aceite. As evidências de publicação são históricas. A conferência desta revisão usou o Git local e as confirmações do administrador.

## Como interpretar o registro

- **Avaliação** indica proposta sem autorização de implementação. **Planejamento** indica autorização apenas para detalhar.
- **Pendente** indica regra aprovada ou ação técnica já registrada que aguarda atendimento. A aprovação do registro não libera execução. **Em implementação** exige trabalho iniciado.
- **Implementada** significa que falta validar ou publicar. **Concluída** requer evidência de conclusão, com publicação quando aplicável. **Cancelada** ou **substituída** preserva a decisão e a referência sucessora, se houver.
- **ND** significa informação não documentada. Não se deduz prioridade de uma entrega, nem data de aceite da data de um commit. Dependências e critérios preliminares das propostas orientam o detalhamento, sem compromisso de entrega.

## Registro de funcionalidades

| ID    | Objetivo                                     | Situação     | Prioridade | Dependência, aceite ou evidência                                                                                                                           |
| ----- | -------------------------------------------- | ------------ | ---------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| FUN01 | Área individual do participante              | Concluída    | ND         | FUN02 e snapshot. Somente saldo, extrato, jogos e perfil próprios e PIX do bolão. `92c2f20`, publicação `1224f45`, piloto M9.5.8 e encerramento `50f0235`. |
| FUN02 | Autenticação por e-mail                      | Concluída    | ND         | Migrations 0005 e 0006 e Gmail. Código único, expiração, sessões e revogação. `c786116`, publicação `1224f45` e encerramento `50f0235`.                    |
| FUN03 | Automatizar envio pelo WhatsApp              | Avaliação    | ND         | Definir canal, consentimento, destinatários e tratamento de falhas. Hoje a cópia é manual.                                                                 |
| FUN04 | Integrar Open Finance                        | Avaliação    | ND         | Delimitar autorização, conciliação e prevenção de duplicidade.                                                                                             |
| FUN05 | Oferecer relatórios gerenciais               | Avaliação    | ND         | Definir recortes e reconciliar totais com as fontes financeiras.                                                                                           |
| FUN06 | Ampliar gráficos e indicadores               | Avaliação    | ND         | Definir métricas e conferir valores contra a EN.                                                                                                           |
| FUN07 | Exportar dados                               | Avaliação    | ND         | Definir formatos, filtros e autorização de acesso.                                                                                                         |
| FUN08 | Anexar comprovantes                          | Avaliação    | ND         | Definir armazenamento, vínculo, visibilidade e retenção.                                                                                                   |
| FUN09 | Gerir múltiplos bolões                       | Avaliação    | ND         | Validar seleção e isolamento entre bolões.                                                                                                                 |
| FUN10 | Permitir múltiplos administradores           | Avaliação    | ND         | Definir vínculos, permissões e identificação do autor.                                                                                                     |
| FUN11 | Automatizar pagamentos                       | Avaliação    | ND         | Detalhar autorizações, confirmação e reconciliação.                                                                                                        |
| FUN12 | Lembrar o administrador de compras pendentes | Avaliação    | ND         | Estado Em andamento. Ver objetivo independente abaixo e relação com FUN15.4.                                                                               |
| FUN13 | Selecionar próximos sorteios                 | Concluída    | ND         | Excluir cancelados, corte às 21h de São Paulo sem mudar o estado. `cbc7a2d` e `3f47980`, integrados em 30/11/2026. Data de aceite isolado ND.              |
| FUN14 | Monitorar adoção da área privada             | Avaliação    | ND         | FUN01 e FUN02. Separar ausência de e-mail, ausência de acesso e último acesso.                                                                             |
| FUN15 | Oferecer notificações Web Push               | Planejamento | ND         | Diagnóstico técnico prévio e autorização específica para implementar. Ver fases abaixo.                                                                    |
| FUN16 | Projetar custos dos jogos em andamento       | Concluída    | Alta       | Migration 0007 e UX12. Publicação `43dd02c`, aceite em 23/12/2026. Ver registro detalhado.                                                                 |

FUN01 e FUN02 tiveram encerramento registrado em 01/12/2026. A data individual de aceite não foi inferida. FUN13 consta como concluída no histórico do backlog e integra a versão publicada da M9. Não foi identificada uma publicação exclusiva da FUN13.

### FUN16 — Previsão de custos dos jogos em andamento

**Concluída em 23/12/2026.** Requisitos aprovados em 22/12/2026. A validação técnica em produção foi aprovada. O administrador aprovou integralmente a validação funcional em produção.

- **Publicação.** O [PR #2](https://github.com/MateusLauriano/bolao-manager/pull/2) passou pelo [Quality do PR](https://github.com/MateusLauriano/bolao-manager/actions/runs/51449647917) e pelo [Quality da main](https://github.com/MateusLauriano/bolao-manager/actions/runs/51450395427), com 121 testes automatizados aprovados. O [deploy manual no Render](https://dashboard.render.com/web/srv-dc4vd249v7es738io9k0/deploys/dep-dcm600s9v7es73at24ag) publicou o commit `43dd02c3d03c612919781dc8f13b5fd035e4d0eb` com Auto-Deploy desativado.
- **Migration e conciliação.** A migration `0007_game_forecast` foi aplicada com sucesso em produção. Os 11 jogos existentes receberam previsão zero. A reconciliação integral dos indicadores financeiros, dos 39 saldos individuais, das baixas e do histórico não apresentou divergências.
- **Rollback.** A leitura e a escrita da versão `8f8999f76f229bb157c442ec54ca7000e101ae52` foram validadas em uma restauração isolada com a migration aplicada. A versão anterior preserva as previsões, mas ignora o total previsto em aberto ao calcular a diferença. Em caso de rollback, manter a migration e descontar esse total antes de usar a diferença para decisões financeiras.
- **Recuperação.** Os backups pré e pós-migração foram restaurados e validados. O atalho Backup Bolão e o M6.1 funcionaram com as oito migrations. Os hashes SHA-256 conferiram nas cópias locais e do OneDrive. A conciliação com VP positivo foi comprovada posteriormente na TEC12 em 26/12/2026.
- **Aceite.** Foram verificados o indicador e seu detalhamento, a autenticação dos dois perfis, o isolamento das previsões nas telas e na API dos participantes e o funcionamento da PWA.

#### Requisitos aprovados

**Prioridade:** Alta.\
**Escopo:** Exclusivamente administrativo. Nenhuma informação sobre a previsão deve aparecer na área dos participantes.

- **Cadastro:** acrescentar o campo monetário opcional “Valor previsto do jogo”, com a máscara da UX12. No cadastro, assumir zero quando o campo não for preenchido. A edição só é permitida em andamento. A preservação por omissão na edição foi aprovada depois, na DN-03, e entregue pela TEC14 em 27/12/2026.
- **Regras financeiras:** o valor previsto não gera lançamentos financeiros nem altera o saldo bancário, o saldo dos participantes ou a fatura em aberto. Preservar todas as regras de cobrança de contribuições. A previsão é independente do custo real, da contribuição individual e da quantidade de participantes.
- **Dashboard administrativo:** exibir o indicador clicável “Jogos previstos” com a soma dos valores previstos exclusivamente dos jogos com status administrativo “Em andamento”, independentemente da data do sorteio. Ao clicar, o administrador pode consultar os jogos que compõem o total.
- **Diferença:** saldo bancário − fatura em aberto − saldo dos participantes − Jogos previstos.
- **Finalização e cancelamento:** retirar a previsão do cálculo em ambos os casos. Na finalização, considerar exclusivamente o custo real informado para o jogo.
- **Histórico:** preservar o valor previsto no histórico do jogo, inclusive após finalização, baixa ou cancelamento.

### FUN12 — Lembretes sobre jogos pendentes de compra

Notificar exclusivamente o administrador sobre jogos em andamento cuja compra ou finalização ainda esteja pendente. A preferência inicial é WhatsApp, com e-mail como alternativa. Horários e frequência serão definidos no detalhamento. O gatilho usa a situação administrativa do jogo. A FUN13 classifica sorteios pelo corte temporal e continua independente desse gatilho.

### FUN14 — Monitoramento da adoção

Proposta em avaliação. Oferecer à administração indicadores de adesão e filtros que identifiquem quem já acessou e quando. Distinguir cadastros sem e-mail daqueles com e-mail que nunca acessaram. A consulta individual de último acesso já existente é um insumo. Definir população, períodos e tratamento de inativos antes de aprovar o escopo.

### FUN15 — Notificações Web Push

Somente o planejamento e o detalhamento foram aprovados. Usar Web Push nativo com VAPID, sem custo recorrente adicional e sem manter o Render ativo artificialmente. O diagnóstico deve verificar a PWA e os dispositivos suportados, segurança das chaves, persistência e expiração das inscrições, isolamento por perfil e bolão, agendamento, suspensão dos serviços e limites dos planos gratuitos. Confirmar a viabilidade na infraestrutura existente antes de solicitar implementação.

A adesão é voluntária, revogável e compatível com vários dispositivos. Preservar a privacidade do conteúdo. Falha ou atraso na entrega não pode interromper nem reverter uma operação financeira.

| Fase preliminar                                | Dependência e critério para detalhamento                                                                 |
| ---------------------------------------------- | -------------------------------------------------------------------------------------------------------- |
| FUN15.1 — Infraestrutura e inscrições          | Avaliar permissão, cadastro, gestão e revogação por dispositivo, titular e perfil.                       |
| FUN15.2 — Notificações administrativas manuais | Sobre FUN15.1, definir autorização, seleção de destinatários e conteúdo seguro.                          |
| FUN15.3 — Notificações associadas a eventos    | Sobre FUN15.1, separar o resultado financeiro da entrega e evitar duplicidades.                          |
| FUN15.4 — Notificações programadas             | Avaliar agendamento compatível com suspensão e integração opcional com FUN12, que continua independente. |

## Registro de usabilidade

**D.4 aprovada · AUD-20 tratada documentalmente.** Por exceção ao critério geral, o proprietário confirmou a conclusão de UX01 a UX07 em 30/11/2026 e aceitou a ressalva de rastreabilidade histórica. Não foram recuperados com segurança os títulos, escopos individuais ou evidências originais. ND preserva essa lacuna.

| ID   | Objetivo                                           | Situação  | Prioridade | Dependência, implementação e publicação aprovada                            |
| ---- | -------------------------------------------------- | --------- | ---------- | --------------------------------------------------------------------------- |
| UX01 | ND                                                 | Concluída | ND         | 30/11/2026 · Ressalva histórica AUD-20.                                     |
| UX02 | ND                                                 | Concluída | ND         | 30/11/2026 · Ressalva histórica AUD-20.                                     |
| UX03 | ND                                                 | Concluída | ND         | 30/11/2026 · Ressalva histórica AUD-20.                                     |
| UX04 | ND                                                 | Concluída | ND         | 30/11/2026 · Ressalva histórica AUD-20.                                     |
| UX05 | ND                                                 | Concluída | ND         | 30/11/2026 · Ressalva histórica AUD-20.                                     |
| UX06 | ND                                                 | Concluída | ND         | 30/11/2026 · Ressalva histórica AUD-20.                                     |
| UX07 | ND                                                 | Concluída | ND         | 30/11/2026 · Ressalva histórica AUD-20.                                     |
| UX08 | Identificação amigável no extrato administrativo   | Concluída | ND         | Vínculos existentes, `60e7dee` → `7b36c4e`, 08/12/2026.                     |
| UX09 | Abrir a área privada no extrato                    | Concluída | ND         | FUN01, `c9cd2ae` → `761c086`, 13/12/2026.                                   |
| UX10 | Padronizar filtros de data                         | Concluída | ND         | Consultas administrativas e individuais, `c9cd2ae` → `761c086`, 13/12/2026. |
| UX11 | Padronizar visualmente os períodos                 | Concluída | ND         | UX10, `7a9008c` → `01a9ac8`, 13/12/2026.                                    |
| UX12 | Padronizar a máscara monetária                     | Concluída | ND         | Contrato em centavos, `7a9008c` → `01a9ac8`, 13/12/2026.                    |
| UX13 | Incluir link do aplicativo na mensagem de WhatsApp | Concluída | ND         | Aceite em produção em 27/12/2026, `d10cc48`.                                |

O administrador confirmou as validações em produção acima, incluindo aprovação expressa dos oito itens do checklist de UX11 e UX12. O histórico Git confirma a inclusão de cada revisão de implementação na respectiva revisão publicada. O aceite de UX09 e UX10 também está registrado em `25f61c7`.

### UX08 — Identificação amigável no extrato financeiro administrativo

**Diagnóstico anterior à UX08.** O extrato Financeiro lista os lançamentos bancários, identificados pela ausência de `personId`. A resposta administrativa já traz os cadastros (inclusive inativos), jogos e lançamentos do bolão. Cada recebimento ou devolução bancária aponta, por `originalId`, para o lançamento individual correspondente, que contém o `personId`. Nos estornos, `originalId` aponta para o lançamento original da mesma conta. Créditos coletivos e seus estornos compartilham o `collectiveId`. As baixas e seus estornos expõem `gameIds` a partir dos registros de obrigação, e lançamentos legados de jogo podem trazer `gameId`. Antes da entrega, os detalhes mostravam principalmente UUIDs, com links nomeados para jogos em baixas quando o cadastro está disponível.

**Comportamento aprovado.** Gerar o contexto de exibição na área administrativa a partir dos dados já carregados. Preservar a descrição original, o tipo, a data e o valor. Acrescentar o contexto junto à descrição e evitar repeti-lo nos detalhes. Quando a própria descrição já identificar claramente a mesma entidade, evitar uma segunda menção equivalente.

| Lançamento                          | Na linha do extrato                                                                                                                             | Em Registro e referências                                                                                |
| ----------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------- |
| Recebimento e devolução             | Nome atual do participante, resolvido pelo lançamento individual vinculado, inclusive se o cadastro estiver inativo                             | Data e hora do registro e referência ao lançamento individual                                            |
| Estorno                             | Tipo da operação original e nome do participante quando houver vínculo individual. Estorno puramente bancário exibe apenas o contexto da origem | Lançamento original identificado por descrição, data e valor                                             |
| Crédito coletivo e estorno coletivo | Quantidade de beneficiários originais, apurada pelos lançamentos individuais do crédito original agrupados por `collectiveId`                   | Nomes dos beneficiários sob expansão e referência ao crédito original no estorno                         |
| Baixa de jogos e seu estorno        | Nome para um jogo ou quantidade para vários, usando também `gameId` quando houver apenas o vínculo legado                                       | Links com nomes dos jogos, sem repetir o nome exibido na linha, e referência à baixa original no estorno |

Manter os UUIDs disponíveis em uma seção recolhível de identificadores técnicos, com rótulos por referência disponível, incluindo lançamento, operação, origem, coletivo e jogos. Para referências sem correspondência, usar indicação discreta de indisponibilidade nos detalhes e manter o UUID para rastreabilidade. Resolver apenas vínculos existentes, sem deduzir identidades pelo texto, pela data ou pelo valor. Os nomes refletem o cadastro atual.

**Desempenho e isolamento.** Criar índices em memória por ID e por coletivo, uma vez por conjunto de dados carregado, evitando varrer o histórico para cada linha. A solução dispensa consultas adicionais, alterações no contrato da API e migração ou preenchimento retroativo. A validação deve medir o tempo de montagem e renderização com histórico representativo e confirmar que o volume da resposta e a contagem de consultas permanecem iguais. Restringir o contexto à interface administrativa. A área individual autenticada usa uma consulta separada, limitada ao bolão e ao participante da sessão. Preservar essa consulta e sua resposta, bem como descrições armazenadas, registros, saldos e regras financeiras.

**Aceite.** Validar lançamentos históricos e novos, inclusive participante renomeado ou inativo, vínculo ausente, estornos parciais, coletivo com alteração posterior no cadastro de ativos e baixa de um ou vários jogos. Conferir no iPhone e no desktop que nomes e descrições longos quebram linha sem esconder o valor ou as ações, e que os detalhes e UUIDs podem ser consultados sem rolagem horizontal. Verificar também a apresentação na consulta administrativa de estornos e a paridade dos vínculos na demonstração, que simula as movimentações com dados locais.

### UX09 — Extrato como tela inicial do participante

Após autenticação e na abertura com sessão válida, abrir Meu extrato com saldo, situação financeira e acesso à chave PIX acima dos lançamentos. A navegação tem Extrato, Jogos e Perfil. Jogos reúne próximos sorteios da FUN13 e histórico individual. Preservar acesso e cópia do PIX, paginação, filtros, ordenação e isolamento dos dados individuais.

### UX10 — Padronização dos filtros de data

Inicializar e restaurar os períodos de consulta com a data local de hoje em America/Sao_Paulo e a data de 30 dias corridos antes, com ambas as extremidades inclusivas. Preservar edições manuais em atualizações de dados e renderizações. A regra atende Meu extrato, Financeiro, extrato no detalhe de Participantes, histórico de Estornos, lista administrativa de Jogos (sorteio, cadastro ou encerramento) e seleção de jogos para baixa financeira (finalização).

### UX11 — Padronização visual dos filtros de período

Aplicar um layout compartilhado às seis consultas da UX10, com datas lado a lado quando couberem, filtros complementares alinhados e ação secundária para restaurar somente as datas.

### UX12 — Padronização da máscara monetária

Aplicar uma máscara compartilhada aos campos monetários, com digitação em centavos, formatação pt-BR imediata, edição e colagem. Preservar os limites existentes e a conversão exata em centavos inteiros.

### UX13 — Inclusão do link do aplicativo na mensagem de WhatsApp

Após a situação dos pagamentos, inserir uma linha em branco, o texto e o link juntos na última linha, conforme aprovado no aceite funcional.

`Consulte seu saldo e extrato no aplicativo: https://bolao-manager.onrender.com`

As demais regras de geração e a cópia manual foram preservadas. [Publicação e aceite com a TEC14](Plano_Implementacao_MVP.md#publicação-de-27122026).

## Registro técnico

| ID    | Objetivo                                       | Situação  | Prioridade | Dependência, aceite ou evidência                                                                                                                                                                                             |
| ----- | ---------------------------------------------- | --------- | ---------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| TEC01 | Confirmar retenção nativa do Neon              | Concluída | ND         | Aceita em 01/01/2027. [Neon Free](Operacao_e_Recuperacao.md#tec01) com seis horas de histórico, limitado a 1 GB de alterações.                                                                                               |
| TEC02 | Automatizar integralmente o backup             | Avaliação | ND         | M6.1 e TEC03. Incluir geração, verificação e armazenamento independente cifrado.                                                                                                                                             |
| TEC03 | Cópia independente e recuperação pelo OneDrive | Concluída | ND         | M6.1 e atalho externo. Download e restauração aprovados em 22/12/2026, registro `b1dc107`.                                                                                                                                   |
| TEC04 | Validar IP real e separação de limites         | Concluída | ND         | AUD-16 encerrada em 01/01/2027. Acesso por Wi-Fi e rede móvel aceito em `e80002f`. Mantidos os limites de 20 emissões e 60 verificações por IP por hora. [Ressalva sobre as chaves de IP](Plano_Implementacao_MVP.md#tec04). |
| TEC05 | Avaliar segundo fator administrativo           | Avaliação | ND         | Examinar proteção do login, recuperação e continuidade do acesso.                                                                                                                                                            |
| TEC06 | Ensaiar e medir a recuperação integral         | Pendente  | ND         | AUD-08. Partir de ambiente limpo, recuperar em banco persistente de substituição, validar a retomada operacional e medir o RTO completo contra a meta de quatro horas.                                                       |
| TEC07 | Monitorar planos gratuitos                     | Pendente  | ND         | Reavaliar disponibilidade e limites de Render e Neon conforme o uso.                                                                                                                                                         |
| TEC08 | Avaliar desempenho e escalabilidade            | Pendente  | ND         | Medir partida a frio, volume e concorrência em cenários representativos.                                                                                                                                                     |
| TEC09 | Corrigir achados de produção e do build da PWA | Pendente  | ND         | Reavaliar dependências de produção e build. Repetir auditorias e validar arquivos estáticos, instalação, cache e atualização.                                                                                                |
| TEC10 | Avaliar backup pela interface administrativa   | Avaliação | Baixa      | Geração e download cifrado. A recuperação permanece externa.                                                                                                                                                                 |
| TEC11 | Corrigir dependências vulneráveis              | Concluída | Alta       | Publicação `8f8999f`, aceite em 22/12/2026, registro `a5f66c0`. TEC09 permanece aberta.                                                                                                                                      |
| TEC12 | Adequar a conciliação M6.1 à FUN16             | Concluída | Crítica    | IMP-01 e AUD-01 encerradas na D.6 em 26/12/2026. [Aceite](Operacao_e_Recuperacao.md#aceite-da-tec12).                                                                                                                        |
| TEC13 | Validar cronologia dos estornos                | Concluída | Alta       | IMP-02, DN-01 e AUD-11. Publicação e aceite em produção em 28/12/2026, `651320c`.                                                                                                                                            |
| TEC14 | Preservar previsão omitida na edição           | Concluída | Alta       | IMP-03, DN-03 e AUD-12. Correção da FUN16 em `51fbf45`, publicada e aceita em `d10cc48` em 27/12/2026.                                                                                                                       |
| TEC15 | Garantir rastreabilidade financeira            | Concluída | Alta       | IMP-04, DN-04 e AUD-13. Publicação e aceite em produção em 29/12/2026, `eb48ce5`.                                                                                                                                            |
| TEC16 | Conferir cobertura automatizada das datas      | Concluída | Média      | IMP-05 e IMP-06 concluídas em 01/01/2027. Aceite automatizado, sem deploy.                                                                                                                                                   |

### TEC08 — Achados preventivos da TEC15 em 29/12/2026

A TEC08 continua pendente, com prioridade ND, sem implementação iniciada. O diagnóstico da TEC15 comparou `651320c` e `eb48ce5` em PostgreSQL 17 local descartável com 1.000, 10.000 e 50.000 eventos bancários fictícios, cache aquecido e 40 medições por cenário e versão. A evidência acrescentou cerca de 355 bytes físicos por evento e 1,6 KB por resposta de oito eventos. Só o Histórico consultou a auditoria. A expansão não gerou outra requisição.

Com 50.000 eventos, as medianas passaram de 3,68 para 3,92 ms na primeira página e de 13,44 para 27,06 ms na última. O índice existente foi aproveitado com ordenação incremental. Avaliar a contagem integral, o custo de `OFFSET` e do desempate pela revisão, a adequação do índice e a montagem sob demanda dos detalhes recolhidos (128 para 520 elementos descendentes em oito eventos). Avaliar também o crescimento do snapshot operacional completo, partida a frio, concorrência, transferência e consumo das franquias do Render e Neon. Os ensaios não mediram produção nem faturamento. Nenhuma otimização foi exigida para a publicação da TEC15.

### Critérios das demandas da auditoria

Os IDs TEC12 a TEC16 foram atribuídos na D.4. O registro não autoriza alterações técnicas.

- **TEC12 concluída.** Sete cenários e nove restaurações fictícias aprovados. Em produção, o backup com VP positivo foi conciliado sem divergência nos cinco indicadores. Recuperação independente pelo OneDrive aprovada. Ferramentas e evidências privadas fora do Git.
- **TEC13 concluída.** Prévia e confirmação exigem data entre a data efetiva original e hoje em Brasília, inclusive. Cada parcela individual ou bancária usa a mesma referência original. A regra inclui o estorno coletivo e preserva a validação da baixa. Rejeições não geram compensações. Histórico preservado. [Testes, publicação e aceite](Plano_Implementacao_MVP.md#publicação-de-28122026).
- **TEC14 concluída.** A omissão no cadastro assume zero. Na edição, a omissão preserva o valor anterior, a limpeza ou o zero explícito zeram a previsão e um novo valor válido a substitui. A edição permanece bloqueada após o encerramento. [Testes e aceite](Plano_Implementacao_MVP.md#publicação-de-27122026).
- **TEC15 concluída.** A revisão causal e a evidência versionada permitem demonstrar antes, depois e variação dos cinco indicadores a cada nova confirmação financeira. Legado preservado sem reconstrução. [Testes, publicação e limites do aceite](Plano_Implementacao_MVP.md#publicação-de-29122026).
- **TEC16 concluída em 01/01/2027.** O proprietário aprovou as 37 verificações e dispensou testes manuais adicionais. [Evidências e justificativa da dispensa de deploy](Plano_Implementacao_MVP.md#tec16).
  - **IMP-05 concluída.** As 12 verificações da DN-02 cobrem limites da data efetiva, constituição original, correções sucessivas, deltas, bloqueio durante a baixa e restabelecimento após estorno.
  - **IMP-06 concluída.** As 25 verificações da DN-05 distinguem datas administrativas, sorteio, seleção para baixa, extratos, corte da FUN13 e instantes de auditoria.

## Demandas técnicas concluídas

### TEC03 — Cópia independente e recuperação pelo OneDrive pessoal

**Concluída e aprovada pelo administrador em 22/12/2026.** O atalho `Backup Bolão.command` na Mesa do MacBook reutiliza o mecanismo M6.1 e preserva o original local. A restauração isolada da cópia baixada do OneDrive foi validada sem divergências, sem alterações na produção ou na infraestrutura e sem custo adicional. Consulte o [registro de aceite](Operacao_e_Recuperacao.md#aceite-da-tec03).

### TEC11 — Correção de vulnerabilidades e atualização de dependências

**Concluída e aprovada pelo administrador em 22/12/2026.** Prioridade alta. O administrador aprovou os seis itens do checklist de validação funcional em produção.

- **Correções.** A atualização do ambiente de testes para `jsdom` 27.4.0 permitiu usar [`parse5` 8.1.1](https://github.com/advisories/GHSA-wp8c-jm64-5g84). O lockfile passou a resolver [`semver` 7.8.6 no Fastify e 6.3.2 no Babel](https://github.com/advisories/GHSA-rfgr-cjwv-66j6). A atualização de [`minimatch` para 11.0.22](https://github.com/advisories/GHSA-3924-r96c-gp9w) corrigiu o apontamento na cadeia do `typescript-eslint`.
- **Auditorias.** A auditoria de produção passou de uma vulnerabilidade moderada para zero. A completa passou de duas altas e cinco moderadas para zero altas, zero críticas e quatro moderadas nas dependências de build da PWA. A [TEC09](#tec09--vulnerabilidades-residuais-na-cadeia-de-build-da-pwa) permanece aberta para esses quatro apontamentos.
- **Qualidade.** Os 119 testes automatizados passaram. O GitHub Actions Quality aprovou integralmente o [PR #1](https://github.com/MateusLauriano/bolao-manager/actions/runs/51213029158) e a [`main` após o merge](https://github.com/MateusLauriano/bolao-manager/actions/runs/51213882049).
- **Produção.** O [deploy manual no Render](https://dashboard.render.com/web/srv-dc4vd249v7es738io9k0/deploys/dep-dclht8mc6qcc73dbptag) do commit `8f8999f76f229bb157c442ec54ca7000e101ae52` atingiu o estado Live. O endpoint `/api/health` respondeu com HTTP 200. A intervenção preservou as regras financeiras, a autenticação, as permissões e o banco de dados, sem migrations.

## Pendências técnicas sem identificador histórico recuperado

As seis ações abaixo permanecem pendentes, com prioridade não documentada.

- **HTTP 401 no piloto:** investigar as oito respostas observadas na M9.5.8. A causa permanece indeterminada. Se ocorrer novamente, correlacionar horário, rota e contexto de autenticação sem registrar segredos.
- **Sessões após desativação emergencial:** validar o bloqueio enquanto o acesso estiver desabilitado e o comportamento de sessões e códigos anteriores após reativação. Verificar quando é necessária revogação persistente.
- **OAuth e ocorrências no uso real:** acompanhar a validade do refresh token e tratar falhas de entrega, autenticação, sessão e PWA. Registrar horário, funcionalidade e sintoma sem endereços, códigos, tokens ou dados financeiros.
- **Privacidade:** definir retenção e descarte de cadastros, dados financeiros e backups e o atendimento a pedidos de titulares.
- **Infraestrutura:** documentar as regiões ativas do Render e do Neon.
- **Banco de dados:** avaliar a separação dos papéis de aplicação e migração conforme a ADR.

## TEC09 — Vulnerabilidades residuais na cadeia de build da PWA

**Pendente · prioridade ND.** Em 01/01/2027, o proprietário ampliou o escopo para incluir as dependências de produção, preservando a ordem do backlog. A implementação não foi iniciada.

| Auditoria registrada durante a TEC04 | Moderadas | Altas | Críticas |
| ------------------------------------ | --------: | ----: | -------: |
| Produção (`npm audit --omit=dev`)    |         4 |     0 |        0 |
| Completa (`npm audit`)               |         6 |     0 |        0 |

Os quatro apontamentos em produção abrangem `@fastify/static`, `glob`, `minimatch` e `@isaacs/nonrecursive-glob-match`. A auditoria completa inclui esses quatro e acrescenta `workbox-build` e `vite-plugin-pwa`. O critério `--audit-level=high` permite a aprovação do Quality com avisos moderados. O npm indicou uma troca incompatível de versão de `@fastify/static` na correção forçada. Nenhuma correção foi aplicada na TEC04. Na retomada, conferir o lockfile e a compatibilidade do serviço de arquivos estáticos com o Fastify.

**Histórico do build da PWA.** Na auditoria anterior, permaneceram quatro apontamentos moderados em `glob`, `minimatch`, `workbox-build` e `vite-plugin-pwa`. O Workbox 7.4.1 ainda exige `glob` ^11.0.1, sem correção nessa linha. O plugin 2.0.0 mantém essa cadeia.

- **`glob` 11.1.0 via `workbox-build`.** Os avisos de severidade moderada tratam de varredura de arquivos que pode continuar após cancelamento e de exclusões absolutas que podem falhar para determinados diretórios de build. Os efeitos possíveis são consumo excessivo de recursos ou inclusão indevida de arquivos no artefato. As regras de seleção e os caminhos do build do projeto são definidos no repositório. [GHSA-3g3m-2fjr-6pw4](https://github.com/advisories/GHSA-3g3m-2fjr-6pw4) e [GHSA-c6wh-w8c3-cv3g](https://github.com/advisories/GHSA-c6wh-w8c3-cv3g).
- **`minimatch` 10.2.6 via `glob` do Workbox.** Os avisos moderados tratam de consumo excessivo de recursos ao processar certos padrões e de correspondência incorreta de padrões escapados. O uso identificado está nas ferramentas de build, com padrões de cache definidos no projeto. O `minimatch` de produção é resolvido separadamente. [GHSA-g3hv-75wg-m249](https://github.com/advisories/GHSA-g3hv-75wg-m249) e [GHSA-c859-jr93-m5j4](https://github.com/advisories/GHSA-c859-jr93-m5j4).
- **`workbox-build` e `vite-plugin-pwa`.** A auditoria atribui severidade moderada a ambos pela cadeia acima. Planejar uma atualização compatível do Workbox e validar precache, inicialização offline, isolamento da API do cache e atualização do service worker. O downgrade do plugin sugerido pelo npm exige revisão de compatibilidade e fica fora da correção direcionada.
- **`minimatch` 11.0.9 via `typescript-eslint`.** A TEC11 atualizou essa cópia para 11.0.22 e eliminou o aviso de interferência no cache na auditoria da TEC11. A cadeia do Workbox continua pendente. [GHSA-3924-r96c-gp9w](https://github.com/advisories/GHSA-3924-r96c-gp9w).

O [guia operacional](Operacao_e_Recuperacao.md) mantém os procedimentos vigentes de backup, recuperação e desativação emergencial.

## Distribuição em 01/01/2027

| Categoria | Concluídas | Pendentes | Avaliação | Planejamento |  Total |
| --------- | ---------: | --------: | --------: | -----------: | -----: |
| FUN       |          4 |         0 |        11 |            1 |     16 |
| UX        |         13 |         0 |         0 |            0 |     13 |
| TEC       |          9 |         4 |         3 |            0 |     16 |
| **Total** |     **26** |     **4** |    **14** |        **1** | **45** |

Em 27/12, após a inclusão da UX13 e o encerramento da TEC14 e da UX13, havia 21 concluídas e 9 pendentes. Em 28/12, a TEC13 passou de pendente a concluída. Em 29/12, a conclusão da TEC15 elevou o total de 22 para 23 concluídas e reduziu as pendentes de 8 para 7. Em 01/01/2027, a TEC16 elevou o total para 24 concluídas e reduziu as pendentes para 6. Na mesma data, a TEC04 elevou o total para 25 concluídas e reduziu as pendentes para 5. Com a TEC01, também em 01/01/2027, passaram a 26 concluídas e 4 pendentes. As sete ressalvas históricas de UX01 a UX07 permanecem. Nenhuma demanda está em implementação ou aguarda validação ou publicação. Por prioridade, há 1 crítica, 5 altas, 1 média, 1 baixa e 37 sem classificação documentada. As fases da FUN15 e as seis pendências sem ID não entram separadamente na contagem.

### Histórico da revisão D.7 de 26/12/2026

44 demandas numeradas. Por categoria, 16 FUN, 12 UX e 16 TEC. Por situação, 19 concluídas (sete com ressalva histórica), 10 pendentes, 14 em avaliação e 1 com planejamento autorizado. Nenhuma registrada em implementação, implementada aguardando validação ou publicação, cancelada ou substituída. Por prioridade, 1 crítica já concluída, 5 altas, 1 média, 1 baixa e 36 sem classificação documentada.

As quatro fases de FUN15 não contam em separado. As seis pendências técnicas sem ID histórico permanecem separadas e fora dos totais para evitar atribuições e duplicidades.
