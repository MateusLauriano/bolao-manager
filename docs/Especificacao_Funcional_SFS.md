# Bolão Manager — Especificação Funcional (SFS)

**Versão 3.0 · Base de 24/12/2026 aprovada na D.3 · D.7 de 26/12/2026 · Atualização de 01/01/2027**

Substitui a versão 2.1 de 27/11/2026. A [EN](Especificacao_Negocial_EN.md) rege o negócio e a [ADR](Architecture_Decision_Record_ADR.md) descreve os mecanismos. Os RF e marcos anteriores mantêm os identificadores originais. Os critérios de aceite são requisitos, não resultados de execução de testes. Em `eb48ce5`, DN-01 e DN-03 estão atendidas. A DN-04 foi atendida prospectivamente pela TEC15. Em 01/01/2027, o proprietário aceitou a [cobertura automatizada da TEC16](Plano_Implementacao_MVP.md#tec16) para a DN-02 (IMP-05) e a DN-05 (IMP-06).

## 1. Requisitos gerais e contratos

RF01: autenticação obrigatória para dados privados e mutações de negócio. Um administrador e bolão provisionados. Escopo do bolão derivado da sessão, nunca confiado ao cliente.

RF02: dinheiro em centavos inteiros, BRL, valores de entrada positivos salvo abertura assinada e previsão de jogo, que admite zero. Datas efetivas YYYY-MM-DD, registro UTC, exibição America/Sao_Paulo. Rejeitar data efetiva futura para movimentações financeiras. Sorteio pode ser futuro ou passado.

RF03: contratos Zod compartilhados, erros de validação por campo, conflito de estado, não autenticado e indisponibilidade distinguíveis. Sem detalhes internos ao usuário.

RF04: mutações financeiras transacionais, idempotência por bolão/operação/chave. Mesma chave e conteúdo retorna resultado anterior, conteúdo diferente gera conflito. Confirmação exibe efeitos. Servidor revalida elegibilidade e rejeita prévia desatualizada, sem cobranças parciais.

RF05: consultas com carregamento, vazio, erro e tentativa novamente. Sem confirmação falsa ou fila offline. Atualizar consultas afetadas após sucesso.

### Permissões e sessão

| Capacidade | Visitante | Participante | Administração |
| --- | --- | --- | --- |
| Consultar termos e privacidade | Sim | Sim | Sim |
| Consultar saldo, extrato e jogos | Não | Apenas próprios e jogos vinculados | Do bolão autorizado |
| Consultar PIX | Não | Do próprio bolão | Do bolão autorizado |
| Consultar terceiros, custos, VP, indicadores globais e auditoria | Não | Não | Sim |
| Manter participantes, revogar acessos e alterar PIX | Não | Não | Sim |
| Movimentar, estornar, gerir jogos e gerar WhatsApp | Não | Não | Sim |
| Encerrar sessão | Não se aplica | Próprio dispositivo | Própria sessão |

O visitante pode iniciar a autenticação. Não há autocadastro. O login administrativo aceita identificador de 1 a 100 caracteres após remoção de espaços externos e conversão para minúsculas, e senha de 1 a 256 caracteres. A sessão administrativa dura oito horas. Recusar credenciais inválidas sem revelar detalhes e sinalizar excesso de tentativas. Testar expiração, saída, sessão de outro perfil e tentativa de usar dados de outro bolão.

### Validação dos campos

| Campo | Contrato e rejeições |
| --- | --- |
| Nome | Remover espaços externos, reduzir sequências de espaços a um e validar 2 a 100 caracteres. Verificar duplicidade normalizada. |
| Telefone | Opcional. DDD de dois dígitos iniciado de 1 a 9, com ou sem parênteses, seguido de oito dígitos ou nove iniciados por 9. Separadores opcionais de espaço, ponto ou hífen após DDD e antes dos quatro últimos dígitos. |
| E-mail | Vazio permitido no cadastro. Aplicar EN §3, validar formato após normalização e rejeitar duplicidade no bolão. |
| Descrições e motivos | Remover espaços externos. Jogo de 2 a 140 caracteres. Movimentação ou motivo obrigatório de 1 a 140 nos fluxos que o solicitam. |
| Dinheiro | Inteiro em centavos, limite de 100.000.000.000 por entrada. Lançamentos e saldos resultantes dentro do intervalo inteiro seguro. Previsão admite zero. Ver UX12 no §11. |
| PIX | Remover espaços externos, até 140 caracteres, sem caracteres de controle nem separadores de linha ou parágrafo. Vazio indica chave não configurada. |
| Datas e seleção | Data civil válida, limites da EN §10, referências do bolão autorizado. Na baixa, exigir ao menos um jogo e rejeitar IDs repetidos. |

## 2. Participantes (RF10--RF15)

Cadastro nome 2--100 caracteres, normalizar espaços e caixa para unicidade no bolão. Telefone/e-mail opcionais, validar formato quando preenchidos. Criar ativo, SI zero. Editar somente nome/contatos. Listar nome, estado, saldo, contatos. Pesquisa parcial sem distinção de caixa, filtros todos/ativo/inativo/negativo/positivo/zero, ordenação nome/saldo. Detalhe com extrato e ações.

Inativar somente ativo, SI=0 e nenhum jogo aberto vinculado. Retornar motivos e jogos pendentes. Reativar somente inativo. Sem lançamentos ou inclusão retroativa. Nunca excluir.

Aceite: duplicidade rejeitada. Saldo +1 ou −1 centavo bloqueia. Saldo zero com jogo aberto bloqueia. Zero sem jogo permite. Reativação preserva histórico.

### M9.1 — Gestão administrativa de acesso

Manter a lista compacta e os padrões mobile-first da M8.1. Combinar o filtro de acesso com a pesquisa e os filtros existentes. No detalhe, exibir o e-mail cadastrado e a situação derivada **Habilitado**, **Não habilitado** ou **Bloqueado**. Reutilizar a edição cadastral para incluir, alterar ou remover o endereço. Distinguir a elegibilidade automática da disponibilidade do serviço de autenticação.

O backend aplica as regras da EN e exige sessão administrativa no bolão para gestão dos contatos e consulta de terceiros. O banco protege a unicidade mesmo com concorrência. O aceite cobre os três estados, inclusão, alteração e remoção, rejeição de duplicidade com inativos e reutilização do endereço em outro bolão.

### M9.2 — Contrato de autenticação (FUN02)

- Alterar ou remover o e-mail invalida todas as sessões e códigos de autenticação existentes.
- Inativar invalida todas as sessões e códigos existentes. Reativar exige nova autenticação.
- O administrador pode revogar todas as sessões de um participante sem impedir novas autenticações.
- Cada participante pode usar múltiplos dispositivos. Cada sessão expira 30 dias após a emissão, com validade fixa.
- O backend verifica a elegibilidade ao autenticar e durante o uso de sessões existentes.

Quando o acesso estiver configurado, a entrada principal solicita o e-mail cadastrado. A rota administrativa é `/administrador`. Na raiz, uma sessão administrativa válida tem precedência. Se o acesso individual estiver desabilitado e não houver sessão, apresentar o login administrativo. A confirmação aceita seis dígitos, colagem e preenchimento de código no iPhone e exibe a espera de 60 segundos antes de reenviar. Após autenticação, abrir Meu extrato (FUN01 e UX09). O Perfil permite sair do dispositivo. Uma sessão de participante não autoriza acesso administrativo.

O código expira em cinco minutos, admite cinco tentativas e só pode ser usado uma vez. Um reenvio substitui o código anterior. O servidor aplica o orçamento de tentativas por e-mail entre emissões e os limites por IP e volume global. Solicitações públicas têm respostas genéricas sem indicação da situação cadastral.

**TEC04 — Limites de autenticação.** O login administrativo, a emissão e a verificação usam a mesma identificação de origem e cotas independentes por IP. O login admite cinco tentativas por janela de 60 segundos. Em uma hora, os limites padrão de emissão são 4 por e-mail, 20 por IP e 120 no total. Na verificação são 5 por e-mail, 60 por IP e 360 no total. A emissão mantém intervalo de 60 segundos por e-mail e teto de 200 em 24 horas. Origens distintas não consomem a cota de IP umas das outras. Uma mesma saída pública pode reunir vários usuários. Os limites globais e por e-mail continuam aplicáveis. Ver [aceite e ressalva da AUD-16](Plano_Implementacao_MVP.md#tec04).

A administração consulta o último acesso bem-sucedido, a quantidade de sessões válidas e pode revogar todas as sessões e códigos pendentes. O envio usa remetente Controle de Bolão, assunto **Seu código de acesso ao Controle de Bolão**, HTML e texto simples. A mensagem destaca a validade e orienta a não compartilhar o código e a ignorar solicitações não reconhecidas.

### M9.3 — Área do participante (FUN01)

A navegação Extrato, Jogos e Perfil fica na barra inferior em telas pequenas e abaixo do cabeçalho em telas maiores. O Extrato abre após autenticação e na abertura com sessão válida. Acima dos lançamentos, exibe saldo atual, situação financeira e acesso à chave PIX do próprio bolão quando configurada. Permite copiá-la, com seleção manual se a área de transferência estiver indisponível.

O extrato exibe data efetiva, descrição, tipo e valor assinado do participante. As datas do filtro são inclusivas. A ordenação usa data efetiva decrescente, instante de registro decrescente e um identificador interno como desempate. Extrato e jogos usam páginas de até 20 itens.

Os filtros de consulta por período (UX10 e UX11) abrem com hoje menos 30 dias corridos até hoje, calculados em America/Sao_Paulo. Restaurar período recalcula as datas e preserva os demais critérios de consulta. As edições manuais permanecem durante atualizações de dados e renderizações. As datas ficam lado a lado quando houver largura disponível. A ação secundária Restaurar período fica abaixo dos campos de consulta. A regra vale para Meu extrato e, na administração, para Financeiro, extrato no detalhe de Participantes, histórico de Estornos, lista de Jogos e seleção de jogos para baixa financeira.

Jogos tem as visões Próximos sorteios e Histórico individual, ambas limitadas ao snapshot de participação. A FUN13 define o corte temporal. O histórico inclui os cancelados, com identificação explícita, e os jogos cujo sorteio passou. A contribuição é o valor original do snapshot. A estimativa individual, apresentada nos próximos sorteios, usa a divisão aprovada do prêmio estimado. As situações financeiras e administrativas dos jogos ficam restritas à administração.

Perfil exibe nome, e-mail, orientação para correções pelo administrador, os links legais e a opção de sair. O backend valida a sessão em cada consulta. Ao receber uma recusa de sessão, o cliente descarta dados privados e volta à autenticação. Consultas privadas usam `Cache-Control: no-store` e permanecem fora de caches persistentes.

### M9.4 — Aceite de sessão e PWA

Com uma sessão válida, a inicialização distingue administração, participante e acesso público. Rejeitar sessão expirada, revogada ou de outro contexto. Após login ou logout, as demais abas da mesma origem revalidam as credenciais. Ao restaurar uma página do histórico do navegador, ocultar a tela anterior e consultar novamente a sessão. Na inicialização offline e durante a perda de conexão da área do participante, apresentar somente o shell público e retomar a inicialização ao reconectar. Preservar formulários administrativos já abertos em memória, bloqueando confirmação offline e sem reenviar automaticamente. Verificar atualização do service worker, cold start e ausência de respostas privadas no Cache Storage, localStorage e IndexedDB.

**Inicialização e atualização da PWA.** Na abertura da raiz, mostrar “Preparando seu ambiente...” durante a resolução da sessão. Aguardar as novas tentativas de leitura durante a inicialização a frio. Se falharem, exibir “Servidor indisponível.” e “Tentar novamente”. Offline, com os recursos públicos já instalados, informar “Sem conexão. Conecte-se para continuar.”. O primeiro acesso precisa de rede. As páginas legais públicas dependem da rede fora da raiz.

Uma nova versão deve poder aguardar sem interromper o uso. Ao receber o aviso, terminar o trabalho e fechar a aplicação e suas abas. Na reabertura, conferir a versão completa, o descarte do cache público antigo e a revalidação da sessão. Testar também saída e troca de conta entre abas, retorno pelo histórico, queda e recuperação da conexão, sem reenvio financeiro. Ver ADR §16.

## 3. Financeiro individual (RF20--RF25)

Formulário tipo recebimento/devolução/ajuste positivo/ajuste negativo, valor, descrição, data efetiva. Exibir SI antes/depois e efeitos no caixa. Ativo obrigatório. Conforme EN: recebimento (+SI,+SB), devolução (−SI,−SB), ajuste (+/−SI,0 SB). SC derivado. D = SB − FA − SC − VP. Permitir devolução superior ao SI e exibir alerta explícito na prévia sempre que o saldo resultante for negativo. Não editar/excluir.

Estorno individual vinculado a recebimento, devolução ou ajuste, valor positivo até saldo estornável, motivo, data. Inverso dos efeitos originais, ativo obrigatório, sem estorno de estorno. Cobrança de jogo só revertida por cancelamento. Abertura corrigida por ajuste, não por edição.

Aceite: recebimento 50 sobre SI −10 resulta 40, SB e SC +50. Devolução 50 inverte e alerta se o SI resultante for negativo. Ajuste +10 altera SC mas não SB. Estorno parcial 20 de 100 deixa 80, novo estorno 81 rejeitado. Falha no segundo lançamento reverte tudo.

### DN-01 — Aceite comum aos estornos (§§3 a 6)

Na prévia e na confirmação, comparar com a data efetiva do original, inclusive nos estornos parciais. Para um original em 10/12 e hoje em 15/12, rejeitar 09/12 e 16/12, aceitar 10/12 e 15/12 se satisfeitas as demais regras. Repetir nos fluxos individual, bancário, coletivo e de baixa. Uma rejeição não altera lançamentos, obrigações nem saldos. Preservar o histórico existente.

**Atendida pela TEC13.** Nos quatro fluxos, o seletor oferece da data efetiva original até hoje em Brasília. Aceitar parcelas em datas distintas, inclusive uma segunda parcela anterior à primeira, dentro do intervalo e do valor disponível. Na API, rejeitar data anterior com HTTP 409 e data futura com HTTP 400. A confirmação após a virada do dia exige nova prévia.

## 4. Crédito coletivo (RF30--RF32)

Formulário descrição/data/valor individual. Prévia lista ou quantidade de ativos, total, efeitos. Na confirmação validar conjunto de ativos. Persistir operação, beneficiários e lançamentos individuais e bancário agregado em uma transação. Sem vínculo com jogo. Pelo menos um ativo, administrador excluído. Estorno integral uma vez, motivo/data, mesmos beneficiários. Bloquear se algum inativo, indicar reativação. Correções pontuais usam ajustes individuais e, se necessário, lançamentos bancários, conforme EN §5.

Aceite: 38 ativos × 1000 centavos = 38000 em SB e SC. Inativo não recebe. Novo ativo posterior não participa do estorno. Falha parcial reverte tudo. Repetição não duplica.

## 5. Jogos (RF40--RF46)

Cadastro descrição 2--140 caracteres, sorteio obrigatório, prêmio e contribuição positivos. Prévia quantidade de ativos, cobrança total e estimativa. Confirmar cria jogo Em andamento, snapshot de IDs e contribuição, débito individual para cada ativo, sem lançamento bancário. Nenhum ativo: rejeitar. No cadastro e na edição, aplicar a máscara UX12 ao campo opcional “Valor previsto do jogo”. Aceitar centavos inteiros não negativos e distinguir omissão de limpeza conforme DN-03.

Somente em andamento, permitir editar descrição, sorteio, prêmio e previsão. Preservar snapshot e contribuição, auditar as alterações e não gerar lançamentos pela previsão.

Finalizar somente em andamento, com custo real positivo e data efetiva da despesa. Deixar o custo real inicialmente em branco. Constituir obrigação, mudar para Finalizado e auditar, sem gerar lançamento bancário.

Cancelar somente em andamento, verificar todos vinculados ativos, estornar integralmente cobranças originais e mudar estado. Sem caixa. Data automática da confirmação para cadastro/cancelamento. Bloquear edição cadastral após encerramento.

Lista por estado e períodos inclusivos de cadastro/encerramento/sorteio, recente primeiro. Detalhe administrativo mostra snapshot, cobrança, previsão histórica, custo real original e vigente, situação financeira, correções e referências de baixas e estornos. Estimativa = prêmio / (snapshot + 1), arredondamento apenas para apresentação a centavos.

Aceite com previsão zero: 20 ativos × 10 reais, SB 1000 e SC 800 passam a 1000/600. Finalizar custo 210 mantém SB 1000 e SC 600, com FA 210 e D 190. A baixa leva SB a 790 e FA a zero, mantendo D 190. Em cenário alternativo cancelar → 1000/800. Novo ativo não altera estimativa nem estorno. Edição de contribuição e transição repetida rejeitadas. Finalização não exige ativos atuais.

### FUN16 e DN-03 — Previsão no formulário e na API

| Ação | Resultado esperado em centavos |
| --- | ---: |
| Criar sem previsão ou com campo vazio | 0 |
| Editar apenas a descrição e omitir `forecast` quando valia 3500 | 3500 |
| Limpar explicitamente uma previsão de 3500 ou enviar zero | 0 |
| Substituir 3500 por 4200 | 4200 |

**Atendida pela TEC14.** O formulário omite `forecast` quando a previsão permanece inalterada e envia zero ao limpar um valor positivo. Prévia, confirmação e persistência devem concordar com a tabela. Rejeitar negativos e edição após encerramento. A edição isolada da previsão não gera lançamentos nem altera SB, FA ou SC. ΔVP e ΔD têm valores opostos. A API individual não expõe a previsão.

### Transições de jogo

| Origem | Ação | Destino e efeito |
| --- | --- | --- |
| Novo | Cadastrar | Em andamento, cobrar snapshot e incluir previsão em VP |
| Em andamento | Cancelar | Cancelado, devolver cobranças e retirar previsão |
| Em andamento | Finalizar | Finalizado, retirar previsão e constituir FA pelo custo real |
| Finalizado | Corrigir custo | Finalizado, alterar apenas o valor vigente da obrigação pelo delta |
| Finalizado | Baixar | Baixado, liquidar obrigação e debitar caixa |
| Baixado com baixa válida | Estornar baixa | Finalizado, recompor obrigação e caixa |

Rejeitar transições fora da tabela. Cancelado é terminal. A edição permitida em andamento mantém o estado. Para registros legados, aplicar EN §11.

### Obrigações financeiras e baixa de jogos

Exibir estados Em andamento, Finalizado, Baixado e Cancelado no dashboard e no filtro de jogos. Correção de custo exige jogo Finalizado, novo custo positivo e diferente do vigente, motivo, data efetiva, prévia e confirmação. Registrar o delta em centavos e auditar. Antes de corrigir um jogo Baixado, estornar integralmente a baixa original.

Oferecer Baixa financeira de jogos em Financeiro, no tipo do atalho de lançamento bancário e a partir do indicador Faturas em aberto. Listar somente jogos Finalizados com descrição, data de finalização e custo vigente. Permitir filtro por período, seleção individual, múltipla e de todos. Mostrar quantidade e total calculado, sem edição do valor. Exigir data efetiva do pagamento, descrição, prévia e confirmação. Se SB ficar negativo, alertar na prévia e permitir confirmação. Gravar uma saída consolidada e detalhar os jogos vinculados no extrato.

Em Estornos, oferecer baixa elegível com estorno exclusivamente integral. Exigir motivo, data efetiva, prévia e confirmação. Vincular ao original, inverter integralmente a saída bancária e restabelecer os jogos para Finalizado. Bloquear estorno genérico de baixa e tentativas duplicadas, parciais ou de estorno de estorno.

FA é derivado e não negativo. Revalidar custos, elegibilidade e escopo na confirmação sob lock por bolão. Invalidar prévia desatualizada. Bloquear datas futuras, datas de baixa anteriores à constituição e datas de estorno anteriores à baixa. O lançamento bancário, as obrigações, os estados, a auditoria e a idempotência são gravados na mesma transação. Aplicar a matriz da EN aos testes.

**DN-02 — Implementada.** Usar a data efetiva da constituição original, inclusive depois de correções ou estorno da baixa. Aceitar a própria data e hoje, rejeitar data anterior à constituição ou futura. Para custo 2000, corrigir para 2200 e depois 1800 grava +200 e −400 em FA. Preservar o custo original, motivos e datas, sem alterar SB, SC ou VP. A variação de D é oposta à de FA. Rejeitar custo inalterado e jogo ainda baixado.

## 6. Caixa (RF50--RF52)

Entrada/saída específica: tipo, valor, descrição, data efetiva, confirmação. Somente SB. Estorno total/parcial vinculado, motivo/data, inverso e limite cumulativo. Não estornar estorno. Extrato bancário não inclui ajustes individuais, cobrança/cancelamento de jogo ou mudanças cadastrais.

Aceite: entrada 100 aumenta SB e D em 100. Saída 30 reduz ambos. Estorno parcial de saída 10 aumenta ambos em 10.

## 7. Dashboard e consultas (RF60--RF63)

Calcular SI por soma de lançamentos individuais, SB por soma bancária, SC por soma SI, FA por soma das obrigações em aberto e VP pela soma das previsões dos jogos em andamento, inclusive após o sorteio. D = SB − FA − SC − VP. Não permitir edição direta de saldo. O indicador “Jogos previstos” abre a lista dos jogos e valores que compõem VP. Excluir previsões das telas e respostas da API dos participantes.

Indicadores de ativos, negativos, jogos por estado, lista negativos crescente por saldo e jogos abertos com estimativa por snapshot. Sem jogo: estimativa não aplicável. Exibir ações rápidas abaixo dos indicadores financeiros para novo jogo, lançamento individual, lançamento bancário e crédito coletivo. O seletor de lançamento individual lista ativos em ordem alfabética com SI atual e aceita busca parcial sem distinção de caixa e acentos. Permitir trocar o participante antes de confirmar. Reutilizar formulários, validações e prévias. Permanecer no dashboard com atualização imediata de indicadores e listas após confirmação. Cancelar sem gravar.

Extratos individual/bancário com data efetiva, tipo, descrição, valor assinado, referência e saldo atual. Registro consultável. Filtros período inclusivo/tipo, recente primeiro, opção valor. Desempate estável por registro/ID. Exibir estados vazios. Aceite: conferir valores após cada operação e filtros nos limites de datas. Nenhum dado de outro bolão.

**UX08.** No extrato administrativo, apresentar o contexto do lançamento com o nome atual do participante, a operação original de um estorno, a quantidade de beneficiários do coletivo ou os jogos da baixa, conforme aplicável. Permitir consultar referências técnicas em detalhe sem expor dados de terceiros na área individual.

**DN-05 — Aceite de consultas.** Aplicar o quadro da EN §10. Para jogo cadastrado em 02/12, sorteio em 12/12, finalização em 10/12 e despesa efetiva de 08/12, cada filtro de Jogos deve encontrá-lo pela respectiva data administrativa ou de sorteio. Selecionar para baixa em 10/12 pelo período de finalização, não por 08/12. Uma baixa efetiva em 11/12 e seu estorno efetivo em 13/12 aparecem no extrato nessas datas, mesmo se registrados em 14/12. A auditoria usa os instantes de 14/12. A FUN13 continua independente da baixa. Não são necessários novos campos para este critério.

## 8. WhatsApp e configuração (RF70--RF72)

Configurar PIX por bolão. Não publicar chave real em fixtures. Gerar texto conforme EN §9 usando a regra compartilhada de próximos sorteios da FUN13. Selecionar jogos Em andamento, Finalizados e Baixados com data posterior à data local, ou com sorteio no dia local antes das 21h00. Usar America/Sao_Paulo e o instante da confirmação no servidor. Ordenar por data do sorteio ascendente e, no empate, por ID. Negativos alfabéticos, PIX e situação uma vez, sem indicadores internos. Sem chave cadastrada, mostrar “Não configurado”. Formatar pt-BR, preservar emojis e quebras. Copiar texto, alternativa seleção manual se clipboard falhar. Sem jogos, gerar cobrança. Sem negativos, informar ausência. Auditar geração sem registrar conteúdo sensível em logs técnicos.

**UX13.** Com ou sem pendências, separar o último bloco por uma linha em branco e manter o texto e o link na mesma linha, como no exemplo da EN §9. A cópia deve preservar o conteúdo integral.

Aceite: comparação textual com fixture, jogos futuros e passados, limite às 20h59, 21h00 e 21h01, quatro situações administrativas, fuso do processo diferente de São Paulo, nenhum jogo, nenhum negativo. Estimativa de 34 milhões/39 = R\$ 871.794,87.

## 9. Auditoria, carga e recuperação (RF80--RF83)

A consulta administrativa paginada apresenta eventos imutáveis em ordem decrescente de registro, com desempate por identificador e até oito eventos por página. Registrar ID, bolão, ator, instante, tipo, entidade, descrição, referências e efeitos pertinentes na mesma transação da mutação. Não permitir edição.

**DN-04 — Atendida pela TEC15.** Em Histórico, nos detalhes de cada nova confirmação financeira da matriz da EN §2, apresentar à administração a revisão e os valores anteriores, posteriores e variações de SB, FA, SC, VP e D. Conferir as duas identidades de D em centavos, inclusive para previsões sucessivas, omitidas ou zeradas. Usar a sequência de confirmação em registros retroativos e a revisão do bolão para desempatar instantes coincidentes. Rejeições e repetições idempotentes não devem gerar evidências adicionais.

Preservar os campos válidos do legado. Identificar registros parciais e exibir “—” para valores indisponíveis e R$ 0,00 para zero comprovado. Manter a leitura em desktop e celular, sem expor indicadores globais à área do participante. O [aceite de 29/12](Plano_Implementacao_MVP.md#publicação-de-29122026) não incluiu conferência manual da nova evidência em uma movimentação real.

**Aceite da projeção.** Com SB 1000, FA 200, SC 500 e VP 100, D vale 200. Elevar VP para 130 reduz D para 170. Finalizar esse único jogo previsto por 120 leva FA a 320, VP a zero e D a 180. A baixa mantém D em 180.

**Carga histórica.** O requisito original previa carga controlada por CSV, validação prévia de duplicidades e centavos, data de referência, atomicidade, proteção contra repetição e conferência de totais. A M6.5 foi uma intervenção específica. Não há fluxo comum de importação. Saldos 50, −10 e 20 com SB 100, FA e VP iguais a zero resultam em SC 60 e D 40. Jogos anteriores pendentes constituem apenas FA. Não versionar dados reais.

**Recuperação.** Sem tela. Validar em ambiente isolado totais, vínculos e os cinco indicadores, incluindo VP positivo. A TEC12 validou a conciliação automatizada na estrutura FUN16 e a compatibilidade histórica em 26/12/2026 (ADR §9, AUD-01 encerrada). Em estruturas anteriores à 0007, conferir os quatro valores disponíveis. A retomada em destino persistente e a medição integral permanecem na TEC06.

## 10. Protótipo e experiência (RF90)

M0.2: React/Vite local, dados fictícios determinísticos, adaptador mock substituível, navegação e simulação de ações, confirmação, erros, estados vazios, responsividade desktop/iPhone. Telas login demonstrativo, dashboard, participantes/lista/detalhe, jogos/lista/detalhe, financeiro/extrato, crédito coletivo, configurações, WhatsApp e histórico. Identificar claramente modo demonstração, botão de reinício de dados. Não usar credenciais reais, Neon ou Render. Não tratar simulação como validação de integridade financeira. M0.3: experiência geral aprovada pelo administrador. Aplicar as ações rápidas da seção 7 e testar busca, troca de participante, confirmação e desistência em desktop e iPhone. Aceite: usuário consegue percorrer recebimento, ajuste, cadastro de jogo, cancelamento/finalização, crédito coletivo e cópia. Testar bloqueio de inativação e estorno. Interface sem rolagem horizontal indevida em iPhone, controles acessíveis por teclado e toque.

## 11. Casos extremos e qualidade

**UX12.** Os campos monetários usam teclado numérico e exibem o valor em pt-BR enquanto os dígitos são inseridos em centavos. Valores existentes são carregados em centavos inteiros. A colagem aceita valores em reais nos formatos já reconhecidos pelo sistema, como `R$ 1.234,56`. A conversão mantém duas casas decimais e os limites da operação.

Testar concorrência entre inativação e cadastro de jogo, entre dois estornos e entre prévia e confirmação. Transação deve preservar invariantes. Testar repetição de requisição, erro de banco, valores zero/negativos indevidos, limites monetários, datas inválidas, nomes duplicados, tentativa de acesso cruzado, sessão expirada e ausência de dados. Nenhuma operação financeira depende de cálculo confiado ao navegador. MVP não inclui exportação de relatórios, integração bancária, envio automático de WhatsApp, cadastro público ou operação offline. Não ampliar escopo sem aprovação.
