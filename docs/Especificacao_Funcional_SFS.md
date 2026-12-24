# Bolão Manager --- Especificação Funcional (SFS)

Versão 2.1 \| 27/11/2026 \| Substitui SFS v1 Referência normativa: Especificacao_Negocial_EN.md. ADR define implementação. Divergências devem ser resolvidas antes de implementar o fluxo afetado.

## 1. Requisitos gerais e contratos

RF01: autenticação obrigatória para dados e mutações; um administrador e bolão provisionados; escopo do bolão derivado da sessão, nunca confiado ao cliente. RF02: dinheiro em centavos inteiros, BRL, valores de entrada positivos salvo abertura assinada e previsão de jogo, que admite zero; datas efetivas YYYY-MM-DD, registro UTC, exibição America/Sao_Paulo. Rejeitar data efetiva futura para movimentações financeiras; sorteio pode ser futuro ou passado. RF03: contratos Zod compartilhados, erros de validação por campo, conflito de estado, não autenticado e indisponibilidade distinguíveis. Sem detalhes internos ao usuário. RF04: mutações financeiras transacionais, idempotência por bolão/operação/chave; mesma chave e conteúdo retorna resultado anterior, conteúdo diferente gera conflito. Confirmação exibe efeitos; servidor revalida elegibilidade e rejeita prévia desatualizada, sem cobranças parciais. RF05: consultas com carregamento, vazio, erro e tentativa novamente; sem confirmação falsa ou fila offline. Atualizar consultas afetadas após sucesso.

## 2. Participantes (RF10--RF15)

Cadastro nome 2--100 caracteres, normalizar espaços e caixa para unicidade no bolão; telefone/e-mail opcionais, validar formato quando preenchidos. Criar ativo, SI zero. Editar somente nome/contatos. Listar nome, estado, saldo, contatos; pesquisa parcial sem distinção de caixa, filtros todos/ativo/inativo/negativo/positivo/zero, ordenação nome/saldo. Detalhe com extrato e ações. Inativar somente ativo, SI=0 e nenhum jogo aberto vinculado; retornar motivos e jogos pendentes. Reativar somente inativo; sem lançamentos ou inclusão retroativa. Nunca excluir. Aceite: duplicidade rejeitada; saldo +1 ou −1 centavo bloqueia; saldo zero com jogo aberto bloqueia; zero sem jogo permite; reativação preserva histórico.

### M9.1 — Gestão administrativa de acesso

Manter a lista compacta e os padrões mobile-first da M8.1. Combinar o filtro de acesso com a pesquisa e os filtros existentes. No detalhe, exibir o e-mail cadastrado e a situação derivada **Habilitado**, **Não habilitado** ou **Bloqueado**. Reutilizar a edição cadastral para incluir, alterar ou remover o endereço. Informar que a elegibilidade é automática e que a autenticação de participantes ainda está indisponível.

O backend aplica as regras da EN e exige sessão administrativa no bolão para leitura e escrita de contatos. O banco protege a unicidade mesmo com concorrência. O aceite cobre os três estados, inclusão, alteração e remoção, rejeição de duplicidade com inativos e reutilização do endereço em outro bolão.

### M9.2 — Contrato de autenticação

- Alterar ou remover o e-mail invalida todas as sessões e códigos de autenticação existentes.
- Inativar invalida todas as sessões e códigos existentes. Reativar exige nova autenticação.
- O administrador pode revogar todas as sessões de um participante sem impedir novas autenticações.
- Cada participante pode usar múltiplos dispositivos. Cada sessão expira 30 dias após a emissão, com validade fixa.
- O backend verifica a elegibilidade ao autenticar e durante o uso de sessões existentes.

Quando o acesso estiver configurado, a entrada principal solicita o e-mail cadastrado. O formulário administrativo tem rota própria. A confirmação aceita seis dígitos, colagem e preenchimento de código no iPhone e exibe a espera de 60 segundos antes de reenviar. A tela protegida provisória identifica o participante e permite sair do dispositivo. Uma sessão de participante não autoriza acesso administrativo.

O código expira em cinco minutos, admite cinco tentativas e só pode ser usado uma vez. Um reenvio substitui o código anterior. O servidor aplica o orçamento de tentativas por e-mail entre emissões e os limites por IP e volume global. Solicitações públicas têm respostas genéricas sem indicação da situação cadastral.

A administração consulta o último acesso bem-sucedido, a quantidade de sessões válidas e pode revogar todas as sessões e códigos pendentes. O envio usa remetente Controle de Bolão, assunto **Seu código de acesso ao Controle de Bolão**, HTML e texto simples. A mensagem destaca a validade e orienta a não compartilhar o código e a ignorar solicitações não reconhecidas.

### M9.3 — Área do participante

A navegação Extrato, Jogos e Perfil fica na barra inferior em telas pequenas e abaixo do cabeçalho em telas maiores. O Extrato abre após autenticação e na abertura com sessão válida. Acima dos lançamentos, exibe saldo atual, situação financeira e acesso à chave PIX do próprio bolão quando configurada. Permite copiá-la, com seleção manual se a área de transferência estiver indisponível.

O extrato exibe data efetiva, descrição, tipo e valor assinado do participante. As datas do filtro são inclusivas. A ordenação usa data efetiva decrescente, instante de registro decrescente e um identificador interno como desempate. Extrato e jogos usam páginas de até 20 itens.

Os filtros de consulta por período abrem com hoje menos 30 dias corridos até hoje, calculados em America/Sao_Paulo. Restaurar período recalcula as datas e preserva os demais critérios de consulta. As edições manuais permanecem durante atualizações de dados e renderizações. As datas ficam lado a lado quando houver largura disponível. A ação secundária Restaurar período fica abaixo dos campos de consulta. A regra vale para Meu extrato e, na administração, para Financeiro, extrato no detalhe de Participantes, histórico de Estornos, lista de Jogos e seleção de jogos para baixa financeira.

Jogos tem as visões Próximos sorteios e Histórico individual, ambas limitadas ao snapshot de participação. A FUN13 define o corte temporal. O histórico inclui os cancelados, com identificação explícita, e os jogos cujo sorteio passou. A contribuição é o valor original do snapshot. A estimativa individual, apresentada nos próximos sorteios, usa a divisão aprovada do prêmio estimado. As situações financeiras e administrativas dos jogos ficam restritas à administração.

Perfil exibe nome, e-mail, orientação para correções pelo administrador, os links legais e a opção de sair. O backend valida a sessão em cada consulta. Ao receber uma recusa de sessão, o cliente descarta dados privados e volta à autenticação. Consultas privadas usam `Cache-Control: no-store` e permanecem fora de caches persistentes.

### M9.4 — Aceite de sessão e PWA

Com uma sessão válida, a inicialização distingue administração, participante e acesso público. Rejeitar sessão expirada, revogada ou de outro contexto. Após login ou logout, as demais abas da mesma origem revalidam as credenciais. Ao restaurar uma página do histórico do navegador, ocultar a tela anterior e consultar novamente a sessão. Na inicialização offline e durante a perda de conexão da área do participante, apresentar somente o shell público e retomar a inicialização ao reconectar. Preservar formulários administrativos já abertos em memória, bloqueando confirmação offline e sem reenviar automaticamente. Verificar atualização do service worker, cold start e ausência de respostas privadas no Cache Storage, localStorage e IndexedDB.

## 3. Financeiro individual (RF20--RF25)

Formulário tipo recebimento/devolução/ajuste positivo/ajuste negativo, valor, descrição, data efetiva. Exibir SI antes/depois e efeitos no caixa. Ativo obrigatório. Conforme EN: recebimento (+SI,+SB), devolução (−SI,−SB), ajuste (+/−SI,0 SB). SC derivado; D = SB − FA − SC − VP. Permitir devolução superior ao SI e exibir alerta explícito na prévia sempre que o saldo resultante for negativo. Não editar/excluir. Estorno individual vinculado a recebimento, devolução ou ajuste, valor positivo até saldo estornável, motivo, data; inverso dos efeitos originais, ativo obrigatório, sem estorno de estorno. Cobrança de jogo só revertida por cancelamento. Abertura corrigida por ajuste, não por edição. Aceite: recebimento 50 sobre SI −10 resulta 40, SB e SC +50; devolução 50 inverte e alerta se o SI resultante for negativo; ajuste +10 altera SC mas não SB; estorno parcial 20 de 100 deixa 80, novo estorno 81 rejeitado; falha no segundo lançamento reverte tudo.

## 4. Crédito coletivo (RF30--RF32)

Formulário descrição/data/valor individual; prévia lista ou quantidade de ativos, total, efeitos. Na confirmação validar conjunto de ativos; persistir operação, beneficiários e lançamentos individuais e bancário agregado em uma transação. Sem vínculo com jogo. Pelo menos um ativo, administrador excluído. Estorno integral uma vez, motivo/data, mesmos beneficiários; bloquear se algum inativo, indicar reativação. O MVP admite exclusivamente estorno integral do coletivo. Correções pontuais usam ajustes individuais e, se necessário, lançamentos bancários, conforme EN §5. Aceite: 38 ativos × 1000 centavos = 38000 em SB e SC; inativo não recebe; novo ativo posterior não participa do estorno; falha parcial reverte tudo; repetição não duplica.

## 5. Jogos (RF40--RF46)

Cadastro descrição 2--140 caracteres, sorteio obrigatório, prêmio e contribuição positivos. Prévia quantidade de ativos, cobrança total e estimativa. Confirmar cria jogo Em andamento, snapshot de IDs e contribuição, débito individual para cada ativo, sem lançamento bancário. Nenhum ativo: rejeitar. No cadastro e na edição, aplicar a máscara UX12 ao campo opcional “Valor previsto do jogo”. Aceitar centavos inteiros não negativos e assumir zero em branco. Somente em andamento, permitir editar descrição, sorteio, prêmio e previsão. Preservar snapshot e contribuição, auditar as alterações e não gerar lançamentos pela previsão. Finalizar somente em andamento, com custo real positivo e data efetiva da despesa. Deixar o custo real inicialmente em branco. Constituir obrigação, mudar para Finalizado e auditar, sem gerar lançamento bancário. Cancelar somente em andamento, verificar todos vinculados ativos, estornar integralmente cobranças originais e mudar estado; sem caixa. Data automática da confirmação para cadastro/cancelamento. Bloquear edição cadastral após encerramento. Lista por estado e períodos inclusivos de cadastro/encerramento/sorteio, recente primeiro. Detalhe administrativo mostra snapshot, cobrança, previsão histórica, custo real original e vigente, situação financeira, correções e referências de baixas e estornos. Estimativa = prêmio / (snapshot + 1), arredondamento apenas para apresentação a centavos. Aceite: 20 ativos × 10 reais, SB 1000 e SC 800 passam a 1000/600; finalizar custo 210 mantém SB 1000 e SC 600, com FA 210 e D 190; a baixa leva SB a 790 e FA a zero, mantendo D 190; em cenário alternativo cancelar → 1000/800. Novo ativo não altera estimativa nem estorno. Edição de contribuição e transição repetida rejeitadas. Finalização não exige ativos atuais.


### Obrigações financeiras e baixa de jogos

Exibir estados Em andamento, Finalizado, Baixado e Cancelado no dashboard e no filtro de jogos. Correção de custo exige jogo Finalizado, novo custo positivo e diferente do vigente, motivo, data efetiva, prévia e confirmação. Registrar o delta em centavos e auditar. Antes de corrigir um jogo Baixado, estornar integralmente a baixa original.

Oferecer Baixa financeira de jogos em Financeiro, no tipo do atalho de lançamento bancário e a partir do indicador Faturas em aberto. Listar somente jogos Finalizados com descrição, data de finalização e custo vigente. Permitir filtro por período, seleção individual, múltipla e de todos. Mostrar quantidade e total calculado, sem edição do valor. Exigir data efetiva do pagamento, descrição, prévia e confirmação. Se SB ficar negativo, alertar na prévia e permitir confirmação. Gravar uma saída consolidada e detalhar os jogos vinculados no extrato.

Em Estornos, oferecer baixa elegível com estorno exclusivamente integral. Exigir motivo, data efetiva, prévia e confirmação. Vincular ao original, inverter integralmente a saída bancária e restabelecer os jogos para Finalizado. Bloquear estorno genérico de baixa e tentativas duplicadas, parciais ou de estorno de estorno.

FA é derivado e não negativo. Revalidar custos, elegibilidade e escopo na confirmação sob lock por bolão. Invalidar prévia desatualizada. Bloquear datas futuras, datas de baixa anteriores à constituição e datas de estorno anteriores à baixa. O lançamento bancário, as obrigações, os estados, a auditoria e a idempotência são gravados na mesma transação. Aplicar a matriz da EN aos testes.

## 6. Caixa (RF50--RF52)

Entrada/saída específica: tipo, valor, descrição, data efetiva, confirmação; somente SB. Estorno total/parcial vinculado, motivo/data, inverso e limite cumulativo. Não estornar estorno. Extrato bancário não inclui ajustes individuais, cobrança/cancelamento de jogo ou mudanças cadastrais. Aceite: entrada 100 aumenta SB e D em 100; saída 30 reduz ambos; estorno parcial de saída 10 aumenta ambos em 10.

## 7. Dashboard e consultas (RF60--RF63)

Calcular SI por soma de lançamentos individuais, SB por soma bancária, SC por soma SI, FA por soma das obrigações em aberto e VP pela soma das previsões dos jogos em andamento, inclusive após o sorteio. D = SB − FA − SC − VP. Não permitir edição direta de saldo. O indicador “Jogos previstos” abre a lista dos jogos e valores que compõem VP. Excluir previsões das telas e respostas da API dos participantes. Indicadores de ativos, negativos, jogos por estado, lista negativos crescente por saldo e jogos abertos com estimativa por snapshot. Sem jogo: estimativa não aplicável. Exibir ações rápidas abaixo dos indicadores financeiros para novo jogo, lançamento individual, lançamento bancário e crédito coletivo. O seletor de lançamento individual lista ativos em ordem alfabética com SI atual e aceita busca parcial sem distinção de caixa e acentos. Permitir trocar o participante antes de confirmar. Reutilizar formulários, validações e prévias; permanecer no dashboard com atualização imediata de indicadores e listas após confirmação. Cancelar sem gravar. Extratos individual/bancário com data efetiva, tipo, descrição, valor assinado, referência e saldo atual; registro consultável; filtros período inclusivo/tipo, recente primeiro, opção valor; desempate estável por registro/ID. Exibir estados vazios. Aceite: conferir valores após cada operação e filtros nos limites de datas; nenhum dado de outro bolão.

## 8. WhatsApp e configuração (RF70--RF72)

Configurar PIX por bolão; não publicar chave real em fixtures. Gerar texto conforme EN §9 usando a regra compartilhada de próximos sorteios da FUN13. Selecionar jogos Em andamento, Finalizados e Baixados com data posterior à data local, ou com sorteio no dia local antes das 21h00. Usar America/Sao_Paulo e o instante da confirmação no servidor. Ordenar por data do sorteio ascendente e, no empate, por ID; negativos alfabéticos, PIX e situação uma vez, sem indicadores internos. Formatar pt-BR, preservar emojis e quebras. Copiar texto, alternativa seleção manual se clipboard falhar. Sem jogos, gerar cobrança; sem negativos, informar ausência. Auditar geração sem registrar conteúdo sensível em logs técnicos. Aceite: comparação textual com fixture, jogos futuros e passados, limite às 20h59, 21h00 e 21h01, quatro situações administrativas, fuso do processo diferente de São Paulo, nenhum jogo, nenhum negativo; estimativa de 34 milhões/39 = R\$ 871.794,87.

## 9. Auditoria, carga e recuperação (RF80--RF83)

Evento imutável com ID, bolão, ator, instante, tipo, entidade, descrição, referências, impactos em SB, FA e SC e antes/depois pertinentes. Mesma transação da mutação. Consulta administrativa paginada, sem edição. Carga única CSV por script controlado, modo prévia, validação de duplicidades e centavos, data referência, abertura individual independente de SB, execução atômica e proteção contra repetição; reconciliar contagens e totais. Não versionar CSV real. Backup PostgreSQL e restauração administrativa, sem telas; ensaio em ambiente isolado. Aceite: CSV com 50,−10,20 e SB 100 resulta SC 60 e D 40; importação opcional de jogos anteriores pendentes constitui apenas FA, sem nova cobrança individual ou saída bancária; segunda execução não duplica; erro de linha não grava parcialmente; restauração reproduz totais e referências.

## 10. Protótipo e experiência (RF90)

M0.2: React/Vite local, dados fictícios determinísticos, adaptador mock substituível, navegação e simulação de ações, confirmação, erros, estados vazios, responsividade desktop/iPhone. Telas login demonstrativo, dashboard, participantes/lista/detalhe, jogos/lista/detalhe, financeiro/extrato, crédito coletivo, configurações, WhatsApp e histórico. Identificar claramente modo demonstração, botão de reinício de dados; não usar credenciais reais, Neon ou Render. Não tratar simulação como validação de integridade financeira. M0.3: experiência geral aprovada pelo administrador. Aplicar as ações rápidas da seção 7 e testar busca, troca de participante, confirmação e desistência em desktop e iPhone. Aceite: usuário consegue percorrer recebimento, ajuste, cadastro de jogo, cancelamento/finalização, crédito coletivo e cópia; testar bloqueio de inativação e estorno. Interface sem rolagem horizontal indevida em iPhone, controles acessíveis por teclado e toque.

## 11. Casos extremos e qualidade

Os campos monetários usam teclado numérico e exibem o valor em pt-BR enquanto os dígitos são inseridos em centavos. Valores existentes são carregados em centavos inteiros. A colagem aceita valores em reais nos formatos já reconhecidos pelo sistema, como `R$ 1.234,56`. A conversão mantém duas casas decimais e os limites da operação.

Testar concorrência entre inativação e cadastro de jogo, entre dois estornos e entre prévia e confirmação; transação deve preservar invariantes. Testar repetição de requisição, erro de banco, valores zero/negativos indevidos, limites monetários, datas inválidas, nomes duplicados, tentativa de acesso cruzado, sessão expirada e ausência de dados. Nenhuma operação financeira depende de cálculo confiado ao navegador. MVP não inclui exportação de relatórios, integração bancária, mensagens automáticas, cadastro público ou operação offline. Não ampliar escopo sem aprovação.
