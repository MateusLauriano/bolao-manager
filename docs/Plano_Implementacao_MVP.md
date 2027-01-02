# Bolão Manager — Plano de implementação e histórico de entregas

**Atualização de 01/01/2027 · Base D.7 de 26/12/2026 · Revisão publicada `e80002f`**

O MVP foi aceito em 28/11/2026. O proprietário confirmou o início da utilização real em 30/11/2026 (M7). Após a FUN16 em `43dd02c` e as revisões documentais `9613092` e `8f3b8b3`, a TEC14 e a UX13 foram publicadas e aceitas em `d10cc48`. A TEC13 foi publicada e aceita em `651320c` em 28/12/2026. Após o registro documental `8d8f461`, a TEC15 foi publicada e aceita em `eb48ce5` em 29/12/2026. Em 01/01/2027, o proprietário aceitou a [TEC04](#tec04) em produção na revisão `e80002f`.

A [EN](Especificacao_Negocial_EN.md) rege o negócio, a [SFS](Especificacao_Funcional_SFS.md) define o aceite e a [ADR](Architecture_Decision_Record_ADR.md) registra as decisões técnicas. As três versões 3.0 foram aprovadas na D.3. Para estados, prioridades e critérios de novas demandas, consultar apenas o [Backlog Evolutivo](Backlog_Evolutivo.md). O [guia operacional](Operacao_e_Recuperacao.md) registra as verificações de implantação e recuperação.

## Cronologia do produto

As datas de integração são referências do Git. Datas de aceite e publicação dependem de registros operacionais ou confirmação do administrador. Um merge isolado não comprova implantação.

| Marco | Situação | Entrega e evidência |
| --- | --- | --- |
| M0 e M0.1 | Concluídos | Em 26/11/2026, fundação técnica e primeira consolidação dos quatro documentos em `32fea04` e `f505d4f`. |
| M0.2 e M0.3 | Concluídos | Protótipo local reiniciável em 26/11 e aprovação da experiência com ações rápidas em 27/11. Revisões `1ad246d` e `fe36f6b`. |
| M1 | Concluído | Em 27/11, PostgreSQL, autenticação administrativa, transações e isolamento em `c80f38b`. A proposta SQLite/Railway/R2 foi substituída. |
| M2 | Concluído | Participantes, movimentações, crédito coletivo, caixa, estornos e auditoria em `d3e6efc`. |
| M3 | Concluído | Jogos, cobrança, composição original, estimativas e transições em `fbc8a3b`. |
| M4 e M4.1 | Concluídos | Integração das consultas, WhatsApp e experiência mobile em `88df480` e `0434ce5`. |
| M4.2 | Concluído | Obrigações, correções, baixa consolidada e estorno integral em `db8e610`. A finalização passou a constituir FA separadamente do pagamento. |
| M5 | Concluído | Publicação inicial em Render e Neon com dados fictícios, confirmada no encerramento do MVP em `2877f4a`. |
| M6.1–M6.7 | Concluídos | Em 28/11, ensaio de restauração, controles de acesso, limpeza controlada, provisionamento, carga, conferência visual e recuperação da base real. Ver [aceite do MVP](Operacao_e_Recuperacao.md#encerramento-do-mvp). |
| M7 | Concluído | Início da utilização real em 30/11/2026, conforme confirmação expressa do proprietário (AUD-21). |
| M8.1 | Entrega mobile identificada | A SFS registra os padrões mobile da M8.1. O refinamento em `a2b3a14` de 28/11 tem testes de interface. A relação individual com UX01–UX07 não está comprovada. |
| M8.2 | Concluído | PWA integrada em `ea5523e` (`9ee6637`). O uso instalado no iPhone foi validado na M9.5.8. A revisão local `84a18ca` preparou reversão e não comprova sua execução. |
| FUN13 | Concluída | Em 30/11, `cbc7a2d` e `3f47980` separaram próximos sorteios do estado administrativo. O corte das 21h em São Paulo não liquida obrigações nem encerra jogos. |
| M9.0–M9.1 | Concluídos | Textos legais, autorização local de e-mail e elegibilidade por cadastro em `2f2eacb`, `21df48d` e `9d2e9f4`. |
| M9.2–M9.4 | Concluídos | Autenticação por código, área privada e revisão de segurança e PWA em `c786116`, `92c2f20` e `1224f45`. Validação visual da M9.3 aprovada em 30/11 (`c951502`). |
| M9.5 e M9.5.8 | Concluídos | Publicação consolidada de `1224f45`. O piloto confirmou entrega pelo Gmail, login, persistência, isolamento entre titulares, extrato, jogos, PIX e saída na PWA. |
| M9.6 | Dispensado | O proprietário dispensou acompanhamento formal e testes adicionais com base no piloto. Esses testes não contam como executados. |
| M9.7 | Conclusão técnica | Liberação geral aprovada. O cadastro dos demais e-mails e a comunicação aos titulares são atividades operacionais, sem comprovação de adesão integral. Encerramento de FUN01 e FUN02 registrado em `50f0235` em 01/12. |

## Evoluções após a M9

| Data de 2026 | Marco | Resultado |
| --- | --- | --- |
| 01/12 | Consolidação do backlog | Registro versionado em `062e1f3`. |
| 08/12 | UX08 e segurança | Identificação amigável no extrato aprovada em produção em `7b36c4e`. Correções de dependências em `b7fa1f9` e registro da TEC09. |
| 13/12 | UX09–UX12 | Extrato inicial e períodos em `761c086`. Layout dos filtros e máscara monetária em `01a9ac8`. Ambas as publicações foram aprovadas, incluindo os oito itens de UX11 e UX12. O Início separado da M9.3 foi substituído pelo extrato como entrada. |
| 22/12 | TEC03 e TEC11 | Recuperação independente pelo OneDrive aprovada em `b1dc107`. Dependências corrigidas em `8f8999f`, com aceite registrado em `a5f66c0`. TEC09 permaneceu aberta. |
| 22–23/12 | FUN16 | Requisito registrado em `c8cd6ee`, implementado em `6760d07` e publicado em `43dd02c`. Aceite em 23/12, documentado em `9613092`. |
| 27/12 | TEC14 e UX13 | Preservação da previsão omitida e link do aplicativo no WhatsApp. [Publicação e aceite](#publicação-de-27122026). |
| 28/12 | TEC13 | Cronologia dos estornos. DN-01 atendida e AUD-11 encerrada. [Publicação e aceite](#publicação-de-28122026). |
| 29/12 | TEC15 | Rastreabilidade financeira prospectiva. DN-04 atendida e AUD-13 encerrada. [Publicação e aceite](#publicação-de-29122026). |

**Fórmula vigente desde a FUN16** — D = SB − FA − SC − VP. VP soma os custos previstos dos jogos em andamento, inclusive após o corte da FUN13. Finalizar retira a previsão e constitui FA pelo custo real. Cancelar retira a previsão e devolve a cobrança. A fórmula **histórica** da M4.2, D = SB − FA − SC, foi substituída. O M6.1 aplica a regra correspondente à estrutura desde a TEC12.

## Organização e consolidação até 26/12/2026

- **A e B concluídas.** Salvaguarda, organização conservadora e validação do ambiente e da recuperação.
- **C.1 a C.3 aprovadas.** Imagem criptografada verificada por download independente, migração para a raiz local de Projetos, troca do workspace e do alias de backup, ensaio isolado e quarentena reversível. O repositório é a subpasta `bolao-manager`. O inventário externo preserva os caminhos e a reversão. C.4 adiada para revisão em 23/01/2027, sem exclusão automática.
- **D.1 a D.3 aprovadas.** Auditoria, cinco decisões negociais e consolidação das especificações e da arquitetura. A aprovação documental não implementa as adequações pendentes.
- **D.4 aprovada.** AUD-20 e AUD-21 tratadas documentalmente por aceitação expressa das lacunas. UX01 a UX07 concluídas em 30/11/2026 com ressalva de rastreabilidade histórica. Os escopos individuais permanecem desconhecidos. A confirmação não recupera as evidências originais.
- **D.5 aprovada.** Manual operacional e inventário consolidados. A TEC06 inclui recuperação persistente desde ambiente limpo, retomada e medição integral.
- **D.6 aprovada em 26/12/2026.** TEC12 e AUD-01 encerradas. M6.1 e Python atualizados fora do Git, lançador preservado. [Validação operacional](Operacao_e_Recuperacao.md#aceite-da-tec12) com VP positivo e recuperação pelo OneDrive.
- **D.7 e D.8.** No registro original, a revisão documental e o checkpoint privado aguardavam aprovação antes da nova salvaguarda. O proprietário confirmou o encerramento do ciclo em 26/12/2026. A consolidação documental está em `8f3b8b3`.

## Publicação de 27/12/2026

O proprietário aprovou a validação funcional local das duas evoluções e autorizou o versionamento e a publicação conjunta.

- **[TEC14](https://github.com/MateusLauriano/bolao-manager/commit/51fbf450192ab375137659ae6bb7591011d68e50).** Regressão reproduzida antes da correção. Com a omissão real de `forecast`, VP caiu de R$ 55,00 para R$ 20,00. Após a correção, VP permaneceu em R$ 55,00 e D não variou. Os testes cobriram limpeza, zero, substituição, prévia, persistência, auditoria, bloqueio e histórico após encerramento.
- **[UX13](https://github.com/MateusLauriano/bolao-manager/commit/d10cc485a485efba7be09747c06287b9343ea153).** Texto e link na mesma linha após uma linha em branco. Comparação textual com e sem pendências e verificação da cópia. Nenhuma mensagem enviada pelo WhatsApp.
- **Qualidade.** Passaram 118 testes locais com dados fictícios (45 unitários, 33 de integração, 28 E2E de demonstração e 12 E2E com API local), formatação, lint, tipos, build e Drizzle Check. O [Quality da main](https://github.com/MateusLauriano/bolao-manager/actions/runs/52154170485) passou para o SHA publicado em 3min57s, incluindo PWA e auditorias de dependências.
- **Salvaguarda.** O proprietário confirmou o backup preventivo com dois arquivos validados por SHA-256. Revisão anterior e referência de rollback desta publicação: `43dd02c3d03c612919781dc8f13b5fd035e4d0eb`. Nenhuma migration ou alteração de configuração em produção.
- **[Deploy manual no Render](https://dashboard.render.com/web/srv-dc4vd249v7es738io9k0/deploys/dep-dcolt97lk1mc73fb3qk0).** Auto-Deploy desativado. Em horário de Brasília (UTC−3), início às 15:53:25, servidor iniciado às 15:54:03 e revisão `d10cc485a485efba7be09747c06287b9343ea153` Live às 15:54:05. Às 15:54:15, `GET /api/health` retornou HTTP 200 e `{"status":"ok"}`. Nenhuma falha observada.
- **Aceite em produção.** O proprietário confirmou formalmente a validação funcional das duas evoluções, sem necessidade de movimentações artificiais. TEC14 e UX13 concluídas. A TEC14 atende à DN-03 e encerra o apontamento AUD-12.

## Publicação de 28/12/2026

- **[TEC13 · 651320c](https://github.com/MateusLauriano/bolao-manager/commit/651320cf2d6f444dfc43503f85923d4985a912bb).** Antes da correção, nove dos dez casos da matriz de domínio aceitavam datas anteriores ao original. A baixa já as rejeitava. Os dez passaram após a correção, incluindo os limites inclusivos e a virada do dia em Brasília.
- **Testes e aceite local.** Passaram 130 testes com dados fictícios (55 unitários, 35 de integração, 28 E2E de demonstração e 12 E2E com API local). Foram verificadas parcelas fora de ordem, preservação dos originais, compensações e rejeições sem efeitos parciais. Na validação funcional local, a conferência manual da baixa limitou-se ao seletor de datas. A operação completa teve cobertura automatizada. Aceite técnico e funcional local em 28/12/2026.
- **Preparação.** [Quality da main](https://github.com/MateusLauriano/bolao-manager/actions/runs/52403251533) aprovado em 3min07s. O proprietário confirmou o backup preventivo com dois arquivos validados por SHA-256 e autorizou a publicação. Revisão anterior e referência de rollback: `d10cc485a485efba7be09747c06287b9343ea153`.
- **[Deploy manual no Render](https://dashboard.render.com/web/srv-dc4vd249v7es738io9k0/deploys/dep-dcpeliijnfac73d1865g).** Auto-Deploy desativado. Em horário de Brasília (UTC−3), início às 20:03:38, servidor iniciado às 20:04:13 e revisão `651320cf2d6f444dfc43503f85923d4985a912bb` Live às 20:04:15. Às 20:04:26, `GET /api/health` retornou HTTP 200 e `{"status":"ok"}`. Sem migrations, mudanças de configuração ou correções retroativas.
- **Aceite em produção.** O proprietário aprovou formalmente a TEC13 com base nos 130 testes, na validação local e na conferência da integridade dos indicadores e do seletor de datas do estorno individual em produção. Não foram efetivadas movimentações artificiais. TEC13 concluída, DN-01 integralmente atendida e AUD-11 encerrada.

## Publicação de 29/12/2026

- **[TEC15 · eb48ce5](https://github.com/MateusLauriano/bolao-manager/commit/eb48ce5ede89c02c94da64207ff6b5fd03d984d9).** A confirmação registra a revisão causal e os estados financeiros no JSONB imutável. O histórico administrativo apresenta os quinze valores com fórmula versionada. As regras financeiras, prévias e registros anteriores foram preservados, sem migration ou reconstrução.
- **Validação local.** Passaram 132 testes com dados fictícios (55 unitários, 37 de integração, 28 E2E de demonstração e 12 E2E com API local). A matriz cobriu as 21 operações financeiras, edições sucessivas, retroatividade, instantes coincidentes, precisão, concorrência, idempotência, atomicidade e legado. O proprietário aprovou a validação funcional local e a interface em desktop e iPhone simulado. Os achados do diagnóstico preventivo ficaram na TEC08 do [Backlog](Backlog_Evolutivo.md), sem mudança de prioridade.
- **Recuperação e rollback isolados.** Em PostgreSQL 17.12, a captura por snapshot com `pg_dump` e restauração por `pg_restore` preservaram os cinco saldos, a resposta da API e os seis eventos fictícios, quatro com evidência nova. O SHA-256 dos eventos ordenados por ID foi idêntico na origem e na cópia (`5515b9e0a673a9d7d91ad5a9a6087f06a6eb9089289859c1a250c12a69a4866a`). O servidor `651320c` leu e gravou na cópia. Na retomada, a TEC15 reconheceu o evento parcial e gravou a revisão 8.
- **Versionamento e preparação.** Os hashes dos dez arquivos coincidiram com os do aceite local. Commit com `[skip render]` enviado à main. [Quality](https://github.com/MateusLauriano/bolao-manager/actions/runs/52636381219) aprovado em 3min55s. O proprietário confirmou o backup preventivo com dois arquivos conferidos por SHA-256. Referência de rollback: `651320cf2d6f444dfc43503f85923d4985a912bb`.
- **[Deploy manual no Render](https://dashboard.render.com/web/srv-dc4vd249v7es738io9k0/deploys/dep-dcq4651ksfps73fstc3g).** Auto-Deploy desativado. Em Brasília (UTC−3), início às 20:32:36, servidor iniciado às 20:33:11 e revisão `eb48ce5ede89c02c94da64207ff6b5fd03d984d9` Live às 20:33:16. Duração de 40 segundos. `GET /api/health` retornou HTTP 200 e `{"status":"ok"}`.
- **Aceite formal em produção em 29/12/2026.** O proprietário validou o funcionamento geral, a integridade dos indicadores, a compatibilidade com o histórico anterior e a usabilidade no Mac e no iPhone. Não foram realizadas movimentações artificiais em produção. A nova evidência financeira ainda não foi conferida manualmente em uma movimentação real. O proprietário aceitou expressamente esse limite, considerando também os testes, a validação local e o diagnóstico de desempenho. Eventuais divergências futuras serão tratadas separadamente. TEC15 concluída, DN-04 atendida prospectivamente e AUD-13 encerrada.

## TEC16

**Aceite técnico e funcional em 01/01/2027.** O proprietário aprovou a validação automatizada das 37 verificações e dispensou novos testes manuais. A base documental foi `f9fff60`. Os testes da TEC16 estão em `2d93dfa` e a correção D-01 em `e0aea73`.

| Critério encerrado | Cobertura aceita | Evidências |
| --- | --- | --- |
| IMP-05 · DN-02 | 12 de 12. Correções antes, no dia e depois da constituição, hoje e futuro. O custo de 2000 centavos passou para 2200 e 1800, com deltas de +200 e −400. A baixa bloqueou a correção e o estorno preservou a constituição original. | [Integração](../src/server/bolao.integration.test.ts#L71) e [calendário](../src/domain/bolao.unit.test.ts#L225) |
| IMP-06 · DN-05 | 25 de 25. Em dezembro de 2026, cadastro em 02, despesa em 08, finalização em 10, baixa em 11, sorteio em 12 e estorno em 13. A seleção para baixa usou o dia 10. A demonstração registrou baixa e estorno no dia 14 às 12h e 13h de Brasília. A API foi conferida contra o relógio próprio do PostgreSQL. | [Cenário completo](../e2e/demo.spec.ts#L524), [consultas](../src/client/demo/consultations.unit.test.ts), [API](../src/server/bolao.integration.test.ts#L158), [PostgreSQL](../src/infrastructure/persistence/postgres.integration.test.ts#L398) e [FUN13](../src/contracts/upcoming-draws.unit.test.ts) |

**D-01 · Apenas demonstração.** O [teste de regressão](../src/client/demo/source.unit.test.ts) falhou antes da correção. A confirmação agora rejeita a prévia do dia anterior em Brasília sem alterar estado financeiro, revisão ou auditoria. Após nova prévia, o estorno foi registrado uma única vez.

**Validação local.** Com dados fictícios, a suíte principal passou de 132 para 149 testes aprovados (67 unitários, 40 de integração, 30 E2E de demonstração e 12 E2E com API local). Os cinco testes adicionais da PWA passaram. Em UTC e America/Sao_Paulo passaram os mesmos 51 unitários e sete de integração selecionados em cada fuso. A D-01 também passou em ambos os fusos no Chromium. Formatação, lint, tipos, build e inspeção local de produção aprovados.

**Dispensa de deploy.** Os 42 arquivos compilados localmente coincidiram byte a byte com o build local de `eb48ce5`. O build de produção exclui o adaptador demonstrativo. O Render indicava Auto-Deploy desativado e `eb48ce5` Live. Produção mantida em `eb48ce5` e rollback em `651320c`, sem mudança de regras, backend, migrations, dados ou configuração operacional.

## TEC04

**Publicação e aceite de 01/01/2027.** O [commit da TEC04](https://github.com/MateusLauriano/bolao-manager/commit/e80002f93650903be9cf45bc1812c31c5cf11393) centralizou a identificação de origem para as cotas de autenticação. A [ADR](Architecture_Decision_Record_ADR.md#8-segurança) registra as condições de confiança e o [manual](Operacao_e_Recuperacao.md#origem-das-requisições-e-reversão-da-tec04) orienta a reversão.

- **Validação local.** A matriz V01 a V15 foi aprovada. Após a adequação ao Render, passaram os 170 testes locais, incluindo 25 nos dois arquivos específicos, 98 nos demais arquivos do Vitest e 47 de ponta a ponta (30 de interface, 12 com backend local e 5 de PWA). A cobertura com endereços sintéticos verificou a separação de origens e cotas, o retorno à conexão imediata e a saúde sem consumo de cotas. Build e [Quality 53226046776](https://github.com/MateusLauriano/bolao-manager/actions/runs/53226046776) aprovados. Os achados moderados foram incorporados à TEC09.
- **Publicação conservadora.** O proprietário confirmou o backup preventivo e a conferência dos dois arquivos por SHA-256. O deploy manual pelo SHA `e80002f93650903be9cf45bc1812c31c5cf11393` incluiu os commits acumulados aprovados desde `eb48ce5`, sem migrations. As três variáveis de confiança estavam ausentes. O proprietário aceitou o funcionamento antes da ativação.
- **Ativação controlada.** A inclusão exclusiva de `RENDER_TRUST_CF_CONNECTING_IP=1` por **Save and deploy** reutilizou o build. O mesmo SHA permaneceu Live, com Auto-Deploy desativado e sem aviso de conflito. Nas duas etapas, `GET /api/health` retornou HTTP 200 e `{"status":"ok"}`. A referência de rollback é `eb48ce5ede89c02c94da64207ff6b5fd03d984d9`.
- **Aceite com ressalva.** O proprietário confirmou o acesso por Wi-Fi e rede móvel após a ativação. A separação efetiva das chaves de IP em produção não foi observada diretamente. Considerando os testes locais, as garantias de ingresso, a configuração conferida e a validação funcional, o proprietário dispensou instrumentação adicional e aprovou o encerramento da TEC04 e da AUD-16.

## TEC01

Em 01/01/2027 (Brasília), o proprietário aceitou o [diagnóstico de retenção do Neon Free](Operacao_e_Recuperacao.md#tec01). A consulta das 22h34 confirmou a janela máxima gratuita de seis horas, sujeita ao limite de histórico. Encerramento documental sem restauração, alteração operacional, contratação ou deploy. Produção mantida em `e80002f`. A AUD-08 continua parcial até a validação integral prevista na TEC06.

## Matriz final da auditoria

Em 26/12/2026, havia 23 apontamentos concluídos e cinco parciais. Com o encerramento da AUD-12 em 27/12/2026, passaram a 24 concluídos e quatro parciais. Com o encerramento da AUD-11 em 28/12/2026, havia 25 concluídos e três parciais. Com o encerramento da AUD-13 em 29/12/2026, havia 26 concluídos e dois parciais (AUD-08 e AUD-16). Com o encerramento da AUD-16 em 01/01/2027, há 27 concluídos e um parcial (AUD-08) entre os 28 apontamentos. Nenhuma divergência crítica aberta. O encerramento documental não atesta testes ausentes nem implementa adequações. O [Backlog](Backlog_Evolutivo.md) rege as demandas.

| ID | Apontamento | Situação | Tratamento ou ressalva |
| --- | --- | --- | --- |
| AUD-01 | Fórmula anterior no M6.1 | Concluído | TEC12, D.6 aprovada em 26/12/2026 |
| AUD-02 | Fórmula antiga no Plano | Concluído | D.4 |
| AUD-03 | Arquitetura financeira incompleta | Concluído | D.3 |
| AUD-04 | Compatibilidade entre versões e backups | Concluído | Manual D.5 e ensaios D.6. Reavaliar migrations futuras |
| AUD-05 | Implantação da M9 apresentada como futura | Concluído | D.5 documental |
| AUD-06 | Acesso individual classificado como futuro | Concluído | D.3 |
| AUD-07 | Publicação de UX08, UX11 e UX12 | Concluído | D.4 |
| AUD-08 | Recuperação integral sem roteiro completo | Parcial | Roteiro D.5. TEC06 pendente, inclusive banco persistente e RTO |
| AUD-09 | Data mínima da correção de custo | Concluído | D.3 documental. Cobertura da DN-02 confirmada pela TEC16 (IMP-05) |
| AUD-10 | Encerramento administrativo e despesa | Concluído | D.3 documental. Cobertura da DN-05 confirmada pela TEC16 (IMP-06) |
| AUD-11 | Cronologia dos estornos | Concluído | TEC13 e DN-01, aceite em produção em `651320c` em 28/12/2026 |
| AUD-12 | Omissão da previsão de custo | Concluído | TEC14 e DN-03, aceite em produção em `d10cc48` |
| AUD-13 | Auditoria de VP e D | Concluído | TEC15 e DN-04, aceite prospectivo em produção em `eb48ce5` em 29/12/2026 |
| AUD-14 | Finalizações legadas sem obrigação | Concluído | D.3, exceção histórica preservada |
| AUD-15 | Duração da sessão administrativa | Concluído | D.3 |
| AUD-16 | Identificação do IP | Concluído | [TEC04](#tec04), aceite em Wi-Fi e rede móvel. Separação das chaves de IP em produção sem observação direta. Proprietário dispensou instrumentação adicional. |
| AUD-17 | Decisões adotadas descritas como propostas | Concluído | D.3 |
| AUD-18 | Ciclo de vida da PWA | Concluído | D.3 |
| AUD-19 | Suíte PWA ausente no README | Concluído | D.4 |
| AUD-20 | Rastreabilidade de UX01 a UX07 | Concluído | Ressalva documental aceita na D.4. Escopos individuais não recuperados |
| AUD-21 | Cronologia incompleta do Plano | Concluído | D.4 documental. M7 confirmada pelo proprietário em referência a 30/11/2026 |
| AUD-22 | Carga inicial reutilizável | Concluído | D.5 documental. Intervenção única |
| AUD-23 | Versões documentais desatualizadas | Concluído | D.3 |
| AUD-24 | Prompt antigo do protótipo | Concluído | D.4 |
| AUD-25 | Gmail apresentado como recurso futuro | Concluído | D.4 |
| AUD-26 | Limites e formatos dos campos | Concluído | D.3 |
| AUD-27 | Verificação dos manifestos | Concluído | D.5 documental. Escopo de cada fotografia preservado |
| AUD-28 | Encerramento da C.3 e inventário externo | Concluído | README D.4 e inventário D.5 |

## Planejamento original preservado

A [versão 1.1 no histórico Git](https://github.com/MateusLauriano/bolao-manager/blob/96130920001f2f9f749d1fe57583d48d0d979011/docs/Plano_Implementacao_MVP.md) preserva integralmente a redação anterior. Para leitura local, usar `git show 9613092:docs/Plano_Implementacao_MVP.md`. Os comandos de início do protótipo foram cumpridos e perderam vigência.

O planejamento dividia a entrega em rodadas coesas com revisão humana. Primeiro, documentação e simulação reiniciável com dados fictícios, sem serviços remotos. Depois, persistência protegida, regras de participantes e jogos, integração, testes de concorrência e aprovação em desktop e iPhone. A publicação fictícia precedia a autorização para carga real.

A carga previa CSV privado, validação prévia, abertura individual e bancária independentes, importação de jogos anteriores pendentes sem cobrança duplicada e conciliação com o controle anterior. Foi uma intervenção única. A definição de concluído exigia testes pertinentes, formatação, lint, tipos, build, avaliação de dependências, revisão do diff, ausência de segredos e evidência identificável. Publicações e envios ao remoto dependiam de autorização.
