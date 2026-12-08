# Backlog evolutivo

Este documento é a fonte oficial do backlog do Controle de Bolão. As definições de alto nível de FUN03 a FUN12 e os identificadores TEC01 a TEC08 foram recuperados do histórico de planejamento no ChatGPT e confirmados pelo proprietário. A reconciliação com o histórico versionado do Git confirmou as entregas e recuperou pendências operacionais. As evoluções planejadas precisam de detalhamento antes da implementação.

## Funcionalidades concluídas

| ID    | Entrega                                  |
| ----- | ---------------------------------------- |
| FUN01 | Área individual do participante          |
| FUN02 | Autenticação de participantes por e-mail |
| FUN13 | Próximos sorteios                        |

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

## Pendências técnicas

| ID    | Pendência                                                                                                                                                                                                                                                                                                                                                       |
| ----- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| TEC01 | Confirmar a retenção nativa efetivamente disponível no Neon.                                                                                                                                                                                                                                                                                                    |
| TEC02 | Automatizar a geração e a verificação do backup criptografado. O procedimento manual em AES-256-GCM já foi validado.                                                                                                                                                                                                                                            |
| TEC03 | Armazenar uma cópia criptografada em destino independente do Mac e validar a recuperação a partir dela.                                                                                                                                                                                                                                                         |
| TEC04 | Validar a identificação segura do IP de origem no Render e a separação dos limites de autenticação. Com a lista de proxies confiáveis vazia, o IP do proxy pode agrupar acessos legítimos. Os limites padrão são 20 solicitações de código e 60 verificações por IP por hora. Distribuir os primeiros acessos enquanto persistir esse risco de disponibilidade. |
| TEC05 | Avaliar autenticação em duas etapas para a administração.                                                                                                                                                                                                                                                                                                       |
| TEC06 | Medir o tempo completo de recuperação do serviço, incluindo acesso à cópia, restauração, reconfiguração e validação.                                                                                                                                                                                                                                            |
| TEC07 | Monitorar os limites dos planos gratuitos do Render e do Neon e reavaliar a disponibilidade se o uso mudar.                                                                                                                                                                                                                                                     |
| TEC08 | Avaliar desempenho e escalabilidade conforme o uso, incluindo inicialização a frio e impacto da concorrência.                                                                                                                                                                                                                                                   |

### Pendências técnicas sem identificador histórico recuperado

- **HTTP 401 no piloto:** investigar as oito respostas observadas na M9.5.8. A causa permanece indeterminada. Se ocorrer novamente, correlacionar horário, rota e contexto de autenticação sem registrar segredos.
- **Sessões após desativação emergencial:** validar o bloqueio enquanto o acesso estiver desabilitado e o comportamento de sessões e códigos anteriores após reativação. Verificar quando é necessária revogação persistente.
- **OAuth e ocorrências no uso real:** acompanhar a validade do refresh token e tratar falhas de entrega, autenticação, sessão e PWA. Registrar horário, funcionalidade e sintoma sem endereços, códigos, tokens ou dados financeiros.
- **Privacidade:** definir retenção e descarte de cadastros, dados financeiros e backups e o atendimento a pedidos de titulares.
- **Infraestrutura:** documentar as regiões ativas do Render e do Neon.
- **Banco de dados:** avaliar a separação dos papéis de aplicação e migração conforme a ADR.

### Vulnerabilidades residuais na cadeia de build da PWA

- **`glob` 11.1.0 via `workbox-build`.** Os avisos de severidade moderada tratam de varredura de arquivos que pode continuar após cancelamento e de exclusões absolutas que podem falhar para determinados diretórios de build. Os efeitos possíveis são consumo excessivo de recursos ou inclusão indevida de arquivos no artefato. As regras de seleção e os caminhos do build do projeto são definidos no repositório. [GHSA-3g3m-2fjr-6pw4](https://github.com/advisories/GHSA-3g3m-2fjr-6pw4) e [GHSA-c6wh-w8c3-cv3g](https://github.com/advisories/GHSA-c6wh-w8c3-cv3g).
- **`minimatch` 10.2.6 via `glob` do Workbox.** Os avisos moderados tratam de consumo excessivo de recursos ao processar certos padrões e de correspondência incorreta de padrões escapados. O uso identificado está nas ferramentas de build, com padrões de cache definidos no projeto. O `minimatch` de produção é resolvido separadamente. [GHSA-g3hv-75wg-m249](https://github.com/advisories/GHSA-g3hv-75wg-m249) e [GHSA-c859-jr93-m5j4](https://github.com/advisories/GHSA-c859-jr93-m5j4).
- **`workbox-build` e `vite-plugin-pwa`.** A auditoria atribui severidade moderada a ambos pela cadeia acima. Planejar uma atualização compatível do Workbox e validar precache, inicialização offline, isolamento da API do cache e atualização do service worker. O downgrade do plugin sugerido pelo npm exige revisão de compatibilidade e fica fora da correção direcionada.
- **`minimatch` 11.0.9 via `typescript-eslint`.** A cópia de desenvolvimento mantém o aviso baixo sobre interferência no cache de correspondência de padrões. Acompanhar na atualização das ferramentas de análise estática. [GHSA-3924-r96c-gp9w](https://github.com/advisories/GHSA-3924-r96c-gp9w).

O [guia operacional](Operacao_e_Recuperacao.md) mantém os procedimentos vigentes de backup, recuperação e desativação emergencial.
