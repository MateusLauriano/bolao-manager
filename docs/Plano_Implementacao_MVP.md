# Bolão Manager --- Plano de Implementação do MVP

Versão 1.1 \| 27/11/2026

## 1. Objetivo e método

Chegar ao MVP com mínimo retrabalho e consumo de Codex. EN v2.1 define negócio; SFS v2.1 define aceite; ADR v2.1 define arquitetura. ChatGPT consolida requisitos, administrador valida, Codex implementa/testa/versiona. Uma rodada por milestone ou conjunto coeso; relatórios curtos. Não rediscutir decisões aprovadas; parar apenas diante de impedimento material. Não prometer prazo fixo.

## 2. M0 --- concluída

Baseline commit 32fea0480714e6c8d9ba8c77a16fd49f15785c82, push origin/main, 29 arquivos, auditorias zero e testes aprovados conforme relatório. Preservar histórico. Identidade Git automática a ajustar futuramente; Docker ainda não comprovado.

## 3. M0.1 --- documentação

Copiar quatro Markdown para docs/, revisar diff, registrar commit documental separado. Verificar estado do repositório e não incluir arquivos pessoais. Saída: documentos versionados e consistentes; pendências explicitadas.

## 4. M0.2 --- protótipo local

Reutilizar React/Vite, componentes e contratos. Implementar navegação, fixtures fictícias e adaptador mock reiniciável. Telas e fluxos RF90, incluindo confirmações, bloqueios, erros e WhatsApp. Usar cenários positivos/negativos/zero, ativos/inativos, jogos abertos/finalizados/cancelados. Nenhuma conexão Neon, deploy Render, migration ou autenticação real. Simulação de operações suficiente para UX, sem construir segundo backend. Aceite: npm run dev, testes e build aprovados, instruções de acesso local Mac/iPhone (mesma rede confiável), modo demo visível. Entregar URL local e roteiro de validação. Não avançar M1.

## 5. M0.3 --- gate humano

Administrador aprovou a experiência geral para o MVP e solicitou ações rápidas no dashboard com seletor pesquisável de participantes ativos. Aprovou devolução superior ao saldo com alerta se o resultado for negativo, bloqueio de datas efetivas futuras, estorno coletivo exclusivamente integral e correções pontuais por ajustes individuais e lançamentos bancários conforme necessário. Implementar os atalhos com os formulários existentes, consolidar as regras na documentação e verificar os fluxos em desktop e iPhone. A M1 fica fora do escopo desta entrega.

## 6. M1 --- fundação PostgreSQL e segurança

Remover SQLite, configurar Drizzle/pg e migrations, modelo tenant-aware, sessão/admin, autorização, idempotência, transações e auditoria. PostgreSQL local/descartável e CI isolado; sem Neon remoto ainda. Testes de isolamento, login, rollback e concorrência. Aceite: schema reproduzível, acesso protegido, nenhuma dependência SQLite em runtime, CI verde.

## 7. M2 --- participantes e financeiro

RF10--32, RF50--52, extratos e auditoria: cadastro, edição, inativação, reativação, recebimento, devolução, ajustes, estornos, crédito coletivo, caixa. Integrar UI com API real. Testar matriz financeira, centavos, limites, concorrência, idempotência. Aceite: todos os cenários SFS aprovados em PostgreSQL.

## 8. M3 --- jogos

RF40--46: snapshot, cobrança, edição limitada, finalização, cancelamento e estimativas. Integrar UI. Testar transições, bloqueios, novos ativos, rollback e corrida com inativação. Aceite: exemplos financeiros SFS reproduzidos.

## 9. M4 --- experiência integrada

RF60--72, histórico, configurações, WhatsApp, responsividade. Substituir mock por API em todos fluxos reais; demo não disponível em produção. E2E desktop/iPhone, estados vazios, erros, acessibilidade básica. Gate local: administrador aprova aplicação integrada com dados fictícios, testes e segurança aprovados antes de criar recursos remotos.

### M4.1 — Validação mobile

Experiência mobile aprovada no commit `0434ce55c8c26689ec915f88350e497557cd32cd`.

### M4.2 — Obrigações financeiras e baixa de jogos

Separar constituição de obrigações e liquidação bancária. Implementar FA, D = SB − FA − SC, correção de custo, baixa consolidada e estorno integral, com histórico imutável e quatro estados de jogo. Integrar dashboard, jogos, financeiro, estornos e auditoria preservando a experiência mobile e o WhatsApp. Atualizar fixtures locais pelo procedimento seguro e validar a matriz da EN, transações, concorrência, isolamento, persistência, desktop e iPhone. Rodar verificações, auditorias e CI antes da M5.

## 10. M5 --- ambiente online e recuperação

Usar contas Render/Neon existentes, criar recursos exclusivos do bolão. Verificar planos, custos, região, retenção, limites e estratégia de migrations. Configurar segredos, HTTPS, health, deploy GitHub, backup e ensaio de restauração. Dados exclusivamente fictícios. Testar login, autorização, operações, reinício do serviço e persistência. Gate online: aprovação explícita, recuperação comprovada e ausência de bloqueios críticos.

## 11. M6 --- carga real

Backup prévio; limpar ambiente fictício por procedimento controlado, provisionar administrador/bolão definitivos. CSV real fora do Git; prévia e carga atômica, saldo bancário inicial separado. Jogos realizados antes da implantação e pendentes de pagamento podem ser importados como Finalizados, constituindo FA sem cobrar participantes nem gerar saída bancária, pois os efeitos anteriores já integram os saldos iniciais. Conferir participantes, saldos individuais, SC, SB, FA e D com controle anterior. Registrar data de corte, evitar dupla contabilização. Aprovação do administrador antes de abandonar controle anterior.

## 12. Definição de concluído

Cada milestone: escopo implementado, testes pertinentes aprovados, formatação/lint/typecheck/build, auditoria de dependências avaliada, diff revisado, sem segredos ou dados reais, commit identificável e push quando autorizado. Relatório: alterações, testes, riscos, hash, próximos passos. Não publicar automaticamente antes dos gates. Não ampliar escopo futuro.

## 13. Próximo prompt --- M0.1 e M0.2

Após copiar os quatro arquivos para docs/, instruir Codex:

> Leia EN, SFS, ADR e Plano de Implementação em docs/. Confirme baseline M0 e estado Git. Registre os quatro documentos em commit separado após revisar diff. Implemente exclusivamente M0.2: protótipo navegável local React/Vite com dados fictícios reiniciáveis, contratos compartilhados e adaptador mock substituível, conforme RF90. Reutilize estrutura existente. Simule os fluxos essenciais e confirmações sem implementar backend financeiro definitivo. Não conecte Neon, não publique Render, não crie recursos remotos, não migre SQLite nesta etapa. Não use dados reais. Execute verificações e testes pertinentes; faça commit separado do protótipo e push se não houver impedimentos. Informe comandos para rodar localmente, URL, telas, roteiro de teste, resultados, hashes e pendências. Pare ao final de M0.2 para validação humana. Economize tokens; não repita os documentos.

## 14. Pendências controladas

Inspeção do código real; planos e backup dos provedores; configuração Git; Docker caso utilizado. Nenhuma dessas pendências autoriza antecipar deploy ou dados reais.

- **M6.2 · Identificação segura do IP no Render.** Configurar o Fastify para resolver o IP do cliente pela cadeia de proxies confiáveis da implantação e validar o isolamento dos contadores de autenticação. O limite atual pode agrupar clientes pelo IP do proxy e indisponibilizar temporariamente o login. Para o uso pessoal com um único administrador, esse risco de disponibilidade pode ser aceito temporariamente. A implementação fica para uma etapa posterior.

## 15. Encerramento do MVP

MVP concluído e aceito pelo proprietário em 28/11/2026. A carga inicial foi conciliada no banco publicado e conferida visualmente. A restauração do primeiro backup criptografado da base real confirmou as proteções do banco e o acesso autenticado em ambiente local isolado.

A [documentação de operação e recuperação](Operacao_e_Recuperacao.md) reúne o aceite das etapas, a frequência recomendada de backup e as melhorias futuras.

## 16. M9.1 — Gestão administrativa de acesso

Base local da M9.0 em `21df48d`. Implementar situação derivada, filtro e edição auditada do e-mail, com unicidade por bolão no PostgreSQL e preservação dos cadastros. Validar autorização, concorrência, estados e responsividade com dados fictícios locais. A aplicação da migração em outro ambiente depende de aprovação e segue o procedimento operacional.

A M9.2 implementará a autenticação conforme o contrato da SFS. Login, códigos, sessões, área individual e a integração Gmail no backend ficam fora da M9.1.

## 17. M9.2 — Autenticação por e-mail e sessões

Base na M9.1 aprovada em `9d2e9f4`. Implementar código por e-mail, sessão de participante, revogação administrativa e tela protegida provisória. Exercitar o provedor simulado, o PostgreSQL descartável e os navegadores locais com dados fictícios. A visão funcional do participante pertence à M9.3.

A migração 0006 acompanha a publicação consolidada M9.5. O acesso permanece desabilitado até configuração explícita do ambiente e validação da cadeia de proxies e do remetente. Aplique o procedimento de backup e pré-verificação antes da publicação.

## 18. M9.3 — Área individual do participante

Base na M9.2 em `c786116`. Entregar Início, Extrato, Jogos e Perfil, autorizados pela sessão de participante. Reaproveitar a FUN13, as regras de estimativa e os índices existentes. Validar isolamento, troca de contexto, paginação, responsividade e cache da PWA com dados fictícios locais. A M9.3 não exige migração adicional. A publicação permanece consolidada na M9.5.

O proprietário concluiu e aprovou a validação visual e de usabilidade da M9.3 em 30/11/2026, sem solicitar ajustes. A revisão do commit `1279c80` confirmou a ausência de novas migrações e de mudanças nas regras financeiras. As auditorias npm online registraram zero ocorrências de produção e os quatro achados moderados já conhecidos na cadeia de desenvolvimento da PWA. A publicação segue consolidada na M9.5.

## 19. M9.4 — Revisão integrada

Base em `92c2f20`. Validar autorização, ciclo de vida de sessões e PWA, atualizar os textos legais e ensaiar com dados fictícios o volume esperado e a compatibilidade com o schema migrado. Entregar a lista de verificações da M9.5 sem executar nenhuma operação em produção. A escolha do SHA de publicação depende da aprovação e integração da M9.4.

## 20. M9.6 — Encerramento por decisão negocial

O proprietário dispensou o período formal de acompanhamento e os testes previstos para a M9.6. A etapa foi encerrada por decisão negocial, com base nos testes da M9.5.8. Ocorrências e oportunidades identificadas no uso real entram no backlog evolutivo.

## 21. M9.7 — Liberação geral tecnicamente concluída

O acesso individual está disponível em produção no SHA `1224f45` para participantes ativos com e-mail cadastrado. A M9.5.8 confirmou entrega de código, login, persistência de sessão, isolamento visual entre dois titulares, extrato, jogos, cópia da chave PIX e sessão e saída na PWA do iPhone. A liberação geral foi aprovada sem alteração de aplicação ou infraestrutura.

O responsável pelo bolão cadastrará os demais e-mails confirmados com seus titulares e comunicará a liberação em grupos, conforme a disponibilidade do serviço. Essas atividades operacionais podem continuar após o encerramento da etapa.

**Milestone M9 encerrada.** FUN01 (área individual) e FUN02 (autenticação por e-mail) estão concluídas. A M9.6 foi encerrada por decisão negocial, com o acompanhamento formal e os testes previstos dispensados. As pendências técnicas permanecem no [backlog operacional](Operacao_e_Recuperacao.md#backlog-e-riscos-residuais).
