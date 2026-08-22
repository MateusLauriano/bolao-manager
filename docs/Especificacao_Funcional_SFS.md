# Especificação Funcional — Controle de Bolão

## 1. Visão Geral

### Objetivo do sistema

O sistema controla participantes, jogos e movimentações financeiras de um bolão. Ele mantém, de forma auditável, o saldo individual de cada participante, o dinheiro efetivamente existente em banco, o saldo de contribuição dos participantes e a diferença entre esses dois saldos independentes. No cadastro de um jogo, cobra-se uma contribuição por participante; na finalização, registra-se separadamente o custo real do jogo no banco. Também consolida a situação atual no dashboard, permite consultas históricas e prepara um relatório para compartilhamento pelo WhatsApp.

### Escopo da versão 1

Estão no escopo: cadastro e inativação de participantes; lançamentos de contribuição e estorno; cadastro, finalização e cancelamento de jogos; extratos; dashboard; pesquisa, filtros e ordenações; relatório WhatsApp; exportação e importação de backup; e histórico imutável de auditoria.

### Objetivos do produto

- Evitar controle manual e divergências entre dinheiro recebido, dinheiro gasto e saldo individual.
- Evidenciar participantes com saldo insuficiente.
- Preservar rastreabilidade de todas as alterações financeiras e operacionais.
- Permitir recuperar o controle em outro ambiente por meio de backup.

### O que o sistema faz

Mantém o estado atual e o histórico de participantes, jogos e movimentações. Calcula indicadores financeiros a partir dos lançamentos válidos e fornece um resumo pronto para comunicação.

### O que o sistema não faz

- Não recebe pagamentos, não movimenta conta bancária e não se conecta a instituições financeiras.
- Não cria grupos, não envia mensagens e não confirma entrega ou leitura no WhatsApp.
- Não calcula odds, resultados esportivos, premiações, impostos, juros, multas ou rateios automáticos.
- Não exclui registros históricos nem corrige o passado por edição silenciosa.
- Não gerencia usuários, permissões, campeonatos, times ou agenda de partidas nesta versão.

## 2. Glossário

| Termo | Definição funcional |
|---|---|
| Participante | Pessoa cadastrada que pode contribuir para o bolão e possuir saldo individual. |
| Participante ativo | Participante elegível para novos lançamentos e incluído na quantidade de participantes ativos. |
| Participante inativo | Participante preservado para consulta histórica, impedido de receber novos lançamentos e excluído de estimativas por ativo. Na inativação, seu saldo é liquidado a zero pela movimentação “Remoção do participante + nome”. |
| Saldo do participante | Soma algébrica dos créditos de saldo, contribuições de jogos, estornos de contribuições de jogos e liquidação por remoção. Crédito aumenta e contribuição de jogo reduz o saldo. |
| Contribuição | Crédito financeiro associado a um participante, que aumenta seu saldo individual e o Saldo Bancário. |
| Estorno | Lançamento compensatório que reverte integralmente ou parcialmente um lançamento original, sem apagá-lo. Para cancelamento de jogo, devolve somente a contribuição de jogo aos participantes. |
| Contribuição de jogo | Valor por participante, definido pelo administrador ao cadastrar o jogo. É debitado do saldo de cada participante ativo e não altera o Saldo Bancário. |
| Jogo | Registro que possui contribuição por participante, estimativa de prêmio e, ao ser finalizado, valor real do jogo. |
| Jogo em andamento | Jogo registrado cuja contribuição já foi debitada dos participantes ativos no cadastro; ainda não possui custo bancário. |
| Jogo finalizado | Jogo com valor real confirmado, debitado exclusivamente do Saldo Bancário. |
| Jogo cancelado | Jogo encerrado sem custo bancário; sua contribuição é estornada aos participantes que a receberam. |
| Saldo Bancário | Total do dinheiro efetivamente disponível: créditos de saldo de participantes e lançamentos bancários específicos, menos estornos desses créditos e custos de jogos finalizados, acrescido de eventuais estornos bancários. Pode ser negativo. |
| Saldo de Contribuição | Soma dos saldos individuais de todos os participantes, ativos e inativos. Representa a obrigação líquida de crédito do grupo perante seus participantes. |
| Diferença | Saldo Bancário menos Saldo de Contribuição. Mede dinheiro sem vínculo individual (positivo) ou insuficiência de dinheiro perante os saldos individuais (negativo). |
| Estimativa por participante | Estimativa de prêmio do jogo em andamento selecionado, dividida pela quantidade de participantes ativos mais um administrador. É apenas indicador; não altera saldo individual. |
| Lançamento bancário específico | Crédito ou débito bancário informado pelo administrador, sem vínculo com participante e sem efeito sobre saldos individuais ou Saldo de Contribuição. |
| Participante negativo | Participante cujo Saldo do participante é menor que zero. |
| Histórico | Registro cronológico, imutável, de evento operacional ou financeiro. |
| Movimentação financeira | Evento que altera Saldo Bancário, Saldo de Contribuição, saldo individual ou mais de um desses valores. |
| Extrato | Consulta cronológica das movimentações que afetam determinado participante ou o caixa bancário. |
| Backup | Retrato exportado de todos os dados e histórico necessários para restabelecer o sistema. |
| Importação | Processo de validação e restauração de um backup exportado pelo sistema. |

## 3. Regras Gerais

1. Todos os valores monetários são informados e exibidos em reais (R$), com duas casas decimais. Valores de entrada devem ser estritamente maiores que zero, salvo quando o próprio sistema apresenta valor calculado.
2. Toda operação possui data e hora de registro, descrição funcional e valor quando for financeira. A data de registro é definida no momento da confirmação; não há data retroativa na versão 1.
3. Participantes jamais são excluídos: tornam-se inativos. Jogos jamais são excluídos após confirmação: podem ser cancelados somente enquanto em andamento.
4. Lançamentos financeiros e itens de histórico não podem ser editados nem apagados. Correções ocorrem exclusivamente por estorno, gerando novo registro vinculado ao original.
5. A confirmação explícita é obrigatória para criar contribuição, finalizar ou cancelar jogo, estornar lançamento, alterar participante, inativar participante, importar backup e restaurar uma substituição de dados.
6. A confirmação deve informar a ação, os registros afetados e os valores financeiros. Cancelar a confirmação não altera o sistema.
7. Jogos finalizados são definitivos: não podem ser cancelados, editados ou finalizados novamente. Eventual correção do custo bancário é feita por estorno bancário vinculado ao jogo.
8. Todos os cálculos usam somente movimentações válidas, isto é, lançamentos originais menos seus estornos vinculados. Jogo em andamento já afeta exclusivamente o Saldo de Contribuição; jogo cancelado conserva apenas o histórico de sua cobrança e estorno.
9. O sistema permite saldo bancário e saldo de participante negativos; deve sinalizá-los visualmente e nunca impedir a consulta ou o backup por esse motivo.
10. Datas e horários são apresentados em ordem local, do mais recente ao mais antigo por padrão, salvo indicação contrária do usuário.
11. Dados vazios devem explicar o motivo e oferecer a ação primária pertinente, sem apresentar valores estimados artificiais.

### Ambiguidades resolvidas

| Ambiguidade identificada | Solução adotada | Justificativa |
|---|---|---|
| Como um jogo afeta cada participante? | O administrador informa uma única contribuição por participante ao cadastrar o jogo; esse mesmo valor é debitado de cada participante ativo naquele instante. | A nova regra define contribuição arbitrada, não rateio do custo do jogo. Uma cobrança única por participante é a interpretação funcional mais direta e auditável. |
| O que representa Saldo de Contribuição? | Soma dos saldos individuais de todos os participantes, inclusive inativos até sua remoção. | Mantém aderência direta entre o indicador e os saldos individuais. |
| Como tratar cancelamento de jogo? | Estornar integralmente a contribuição de jogo de cada participante originalmente cobrado, sem tocar o Saldo Bancário. | Regra explicitamente fornecida; separa a cobrança dos participantes do custo real bancário. |
| Participante inativo com saldo pode permanecer assim? | Não. A inativação liquida seu saldo para R$ 0,00 e reduz o Saldo Bancário e o Saldo de Contribuição pelo mesmo valor, com descrição obrigatória. | Regra explicitamente fornecida; evita saldo individual de participante removido. |
| Um participante inativo pode voltar? | Sim, por reativação confirmada. Retorna com saldo R$ 0,00; o lançamento de remoção não é revertido. | A reativação restaura elegibilidade futura sem adulterar a liquidação já auditada. |
| “Finalizar jogo” diz “debitado” e também “só aumenta o saldo bancário”. Qual regra vale? | O custo real do jogo reduz o Saldo Bancário; “aumenta” é tratado como erro material. | “Debitado do saldo bancário” e a natureza de custo são inequívocos. A interpretação oposta faria um gasto elevar o caixa. |
| Como importar sem duplicar dados? | A importação sempre substitui integralmente o conjunto de dados atual após confirmação. Não existe mesclagem na versão 1. | Mesclagem não é auditável sem identificadores e política de conflito especificados. |

## 4. Regras de Negócio

### Participantes

- Nome é obrigatório, deve conter entre 2 e 100 caracteres visíveis após remoção de espaços nas extremidades e deve ser único sem considerar maiúsculas/minúsculas ou espaços repetidos.
- Cadastro cria participante ativo com saldo zero e histórico de criação.
- Edição permite somente o nome. Não pode produzir nome duplicado. A alteração gera histórico com nome anterior e novo nome.
- Inativação exige participante ativo e confirmação. O sistema cria a movimentação “Remoção do participante + [nome]”, de valor igual ao saldo atual do participante; deixa o saldo individual em R$ 0,00, reduz o Saldo Bancário e o Saldo de Contribuição pelo mesmo valor e registra histórico. Se o saldo for negativo, a remoção aumenta ambos os saldos pelo valor absoluto necessário para chegar a zero.
- Reativação exige participante inativo, gera histórico e mantém saldo R$ 0,00.
- Participante inativo não pode receber novo crédito de saldo nem integrar a cobrança de contribuição de novos jogos. Pode receber somente o estorno automático de contribuição de jogo em que foi originalmente cobrado.

### Jogos

- Para cadastrar um jogo, são obrigatórios descrição entre 2 e 140 caracteres, contribuição por participante maior que zero e estimativa de prêmio maior que zero. O cadastro exige ao menos um participante ativo.
- Novo jogo inicia em andamento. Na confirmação, a contribuição informada é debitada do saldo de cada participante ativo, gerando uma movimentação individual vinculada ao jogo; o Saldo de Contribuição é reduzido pela soma dessas cobranças. O Saldo Bancário não se altera. A data de cadastro fica no histórico.
- Finalizar jogo exige estado em andamento. O sistema solicita o valor real do jogo, estritamente maior que zero, e mostra seu efeito bancário antes da confirmação.
- Na finalização, o valor real é debitado exclusivamente do Saldo Bancário. Não há débito, crédito ou rateio em saldo de participante nem no Saldo de Contribuição.
- Cancelar jogo exige estado em andamento. Na confirmação, o sistema estorna integralmente a contribuição de jogo de cada participante originalmente cobrado, aumenta os respectivos saldos individuais e o Saldo de Contribuição, sem alterar o Saldo Bancário. Jogo cancelado não pode voltar a andamento.
- Descrição, contribuição por participante e estimativa de prêmio não podem ser alteradas após o cadastro, porque a contribuição já foi lançada. Jogo finalizado ou cancelado é imutável.
- Estorno do custo bancário exige jogo finalizado, valor maior que zero e saldo estornável suficiente. Ele aumenta exclusivamente o Saldo Bancário; o saldo estornável é o valor real finalizado menos estornos bancários anteriores vinculados.

### Saldo Bancário

- Crédito de saldo confirmado de participante aumenta o Saldo Bancário pelo valor confirmado.
- Estorno de crédito de saldo reduz o Saldo Bancário pelo valor estornado.
- Finalização de jogo reduz o Saldo Bancário pelo valor real informado; estorno do custo bancário o aumenta pelo valor estornado.
- Lançamento bancário específico pode aumentar ou reduzir o Saldo Bancário, sem afetar participante ou Saldo de Contribuição. Exige descrição obrigatória e valor maior que zero.
- A remoção de participante reduz ou aumenta o Saldo Bancário conforme o sinal de seu saldo, para liquidá-lo a R$ 0,00.

### Saldo de Contribuição

- Crédito de saldo de participante aumenta o saldo individual e, por consequência, o Saldo de Contribuição.
- Contribuição de jogo reduz o saldo de cada participante ativo cobrado e o Saldo de Contribuição pelo total das cobranças. Não afeta Saldo Bancário.
- Cancelamento de jogo estorna essas contribuições, aumentando os mesmos saldos individuais e o Saldo de Contribuição. Não afeta Saldo Bancário.
- Finalização e estorno do custo bancário não afetam o Saldo de Contribuição.
- Remoção de participante zera seu saldo e reduz ou aumenta o Saldo de Contribuição pelo valor necessário à liquidação.
- Não há transferência de saldo entre participantes na versão 1.

### Dashboard

- Exibe Saldo Bancário, Saldo de Contribuição, Diferença, Estimativa por participante do jogo em andamento selecionado, quantidade de participantes ativos, quantidade de participantes negativos e resumo de jogos por estado.
- Exibe lista de participantes negativos com nome e saldo, ordenada do saldo mais negativo ao menos negativo.
- Sem jogo em andamento selecionado ou sem participantes ativos, a Estimativa por participante é exibida como “Não aplicável”; não é calculada como zero. Havendo mais de um jogo em andamento, o usuário seleciona qual jogo terá sua estimativa exibida; sem seleção, é “Não aplicável”.
- O dashboard é atualizado imediatamente após cada operação confirmada ou importação concluída.

### WhatsApp

- O sistema gera texto copiável; não envia mensagens nem acessa conversas.
- O relatório apresenta, nesta ordem: data/hora de geração; Saldo Bancário; Saldo de Contribuição; Diferença; ativos; Estimativa por participante; e participantes negativos, ou a frase “Nenhum participante com saldo negativo”.
- Valores seguem formato monetário brasileiro e participantes negativos são ordenados do menor saldo ao maior.
- Gerar relatório não cria movimentação financeira; gera evento de histórico de geração com data/hora.

### Backup, importação e exportação

- Exportar backup gera retrato completo de participantes, jogos, movimentações, estornos e histórico, incluindo versão do formato e data/hora de geração. Não altera dados.
- Importar exige arquivo de backup, compatibilidade de formato e confirmação de substituição total. Antes da confirmação, o sistema mostra um resumo de quantidade de participantes, jogos e movimentações que serão restaurados.
- Backup incompatível, ilegível, incompleto ou com relações inválidas é rejeitado sem alterar dados.
- Um backup idêntico pode ser importado; como substitui os dados em vez de mesclá-los, não cria duplicidade.

### Pesquisa, filtros e ordenações

- Pesquisa de participantes é por nome, sem diferenciar maiúsculas/minúsculas e aceitando correspondência parcial.
- Filtros de participante: todos, ativos, inativos, saldo negativo, saldo zero e saldo positivo. Apenas um filtro de estado/saldo por vez; a pesquisa pode ser combinada com ele.
- Filtros de jogo: andamento, finalizado, cancelado e todos. Filtros de período usam data de cadastro ou de encerramento conforme a consulta indicada.
- Extratos aceitam período inclusivo e tipo de movimentação. Se data inicial for posterior à final, a consulta é bloqueada com orientação.
- Ordenação padrão: data/hora decrescente em históricos e extratos; nome crescente em participantes; saldo crescente na lista de negativos. O usuário pode inverter ordenações por nome, saldo, valor e data quando disponíveis.

### Estados vazios, confirmações, mensagens e validações

- Sem participantes: informar que não há participantes cadastrados e disponibilizar cadastro.
- Sem jogos: informar que não há jogos cadastrados e disponibilizar cadastro somente se existir ativo.
- Sem movimentações ou extrato sem resultado: informar que não há movimentações para o critério, sem tratar como erro.
- Erros devem ser claros, acionáveis e não podem expor detalhes internos. Exemplos: “Informe um nome válido”, “Já existe participante com este nome”, “O valor deve ser maior que R$ 0,00”, “Não há participantes ativos para finalizar este jogo”, “Este lançamento já foi totalmente estornado” e “Backup incompatível; nenhum dado foi alterado”.
- Campos obrigatórios ausentes, formato monetário inválido, nome duplicado, estado incompatível e valor acima do saldo estornável bloqueiam a confirmação.

## 5. Fluxos Funcionais

### Cadastrar participante

**Objetivo:** incluir pessoa apta a participar de novos lançamentos.  
**Pré-condições:** nenhuma.  
**Fluxo principal:** informar nome; o sistema valida unicidade e formato; confirmar; sistema cria participante ativo, saldo zero e histórico.  
**Alternativos:** nome duplicado ou inválido mantém o cadastro sem gravação e apresenta erro.  
**Exceções:** nenhuma.  
**Resultado esperado:** participante ativo pesquisável e elegível para crédito de saldo e cobrança de contribuição de novos jogos.

### Editar participante

**Objetivo:** corrigir o nome exibido.  
**Pré-condições:** participante existente.  
**Fluxo principal:** selecionar participante, informar nome válido, confirmar; sistema altera somente o nome e registra antes/depois.  
**Alternativos:** nome igual ao atual cancela a ação sem novo histórico.  
**Exceções:** duplicidade bloqueia confirmação.  
**Resultado esperado:** saldo e histórico financeiro permanecem inalterados.

### Inativar ou reativar participante

**Objetivo:** retirar ou devolver elegibilidade futura sem perder passado.  
**Pré-condições:** participante existe e está no estado oposto ao desejado.  
**Fluxo principal:** solicitar inativação, revisar o valor a liquidar e a descrição “Remoção do participante + [nome]”, confirmar; sistema ajusta Saldo Bancário e Saldo de Contribuição pelo saldo existente, zera o saldo individual, muda o estado e registra histórico. Na reativação, o sistema somente muda o estado, mantendo saldo R$ 0,00.  
**Alternativos:** cancelar confirmação não altera estado.  
**Exceções:** tentar inativar inativo ou reativar ativo é bloqueado.  
**Resultado esperado:** inativação liquida o saldo individual e reativação devolve somente a elegibilidade futura.

### Adicionar saldo (contribuição)

**Objetivo:** registrar dinheiro recebido de participante ativo.  
**Pré-condições:** participante ativo; valor positivo; descrição entre 2 e 140 caracteres.  
**Fluxo principal:** selecionar participante, informar valor e descrição, revisar, confirmar; sistema gera contribuição, atualiza saldo individual, Saldo Bancário, Saldo de Contribuição e histórico.  
**Alternativos:** usuário cancela antes da confirmação.  
**Exceções:** participante inativo ou campo inválido bloqueia operação.  
**Resultado esperado:** valores aumentados exatamente pelo valor confirmado.

### Cadastrar, finalizar e cancelar jogo

**Objetivo:** registrar gasto do bolão e, quando ocorrido, rateá-lo.  
**Pré-condições:** no cadastro, existir ao menos um ativo; para finalizar/cancelar, jogo em andamento.  
**Fluxo principal:** informar descrição, contribuição por participante e estimativa de prêmio, revisar participantes cobrados e confirmar; sistema cria o jogo e debita a contribuição de cada ativo. Para finalizar, informar valor real, revisar o débito bancário e confirmar; sistema reduz exclusivamente o Saldo Bancário e marca finalizado. Para cancelar, revisar as contribuições a estornar e confirmar; sistema devolve a contribuição a cada participante originalmente cobrado e marca cancelado.  
**Alternativos:** não há edição de valores após o cadastro; deve-se cancelar o jogo e cadastrar outro, se ainda estiver em andamento.  
**Exceções:** não há cadastro sem ativo; finalizado/cancelado não aceita edição, cancelamento ou nova finalização.  
**Resultado esperado:** cadastro reduz somente saldo individual/Saldo de Contribuição; finalização reduz somente banco; cancelamento estorna somente saldo individual/Saldo de Contribuição.

### Estornar crédito de saldo ou custo bancário de jogo

**Objetivo:** corrigir lançamento financeiro sem apagar sua origem.  
**Pré-condições:** crédito de saldo ou custo bancário finalizado válido; valor positivo e não superior ao saldo estornável; descrição obrigatória.  
**Fluxo principal:** selecionar original, informar valor e motivo, confirmar; sistema cria estorno vinculado, recalcula os saldos atingidos e registra histórico.  
**Alternativos:** estorno parcial mantém saldo estornável residual.  
**Exceções:** original integralmente estornado, valor excedente ou origem inexistente bloqueiam ação.  
**Resultado esperado:** estorno de crédito reduz banco e saldo individual; estorno de custo bancário aumenta somente banco. Contribuição de jogo só é estornada no cancelamento do jogo.

### Registrar lançamento bancário específico

**Objetivo:** aumentar ou reduzir o caixa sem alterar saldos de participantes.  
**Pré-condições:** valor positivo e descrição entre 2 e 140 caracteres.  
**Fluxo principal:** selecionar crédito ou débito, informar valor e descrição, revisar e confirmar; o sistema atualiza exclusivamente o Saldo Bancário e registra histórico.  
**Alternativos:** cancelar a confirmação não altera dados.  
**Exceções:** descrição ou valor inválido bloqueia a operação.  
**Resultado esperado:** a Diferença é atualizada pelo mesmo valor e nenhum saldo individual é alterado.

### Gerar relatório WhatsApp

**Objetivo:** obter resumo textual atual para compartilhamento.  
**Pré-condições:** nenhuma.  
**Fluxo principal:** solicitar geração; sistema calcula indicadores vigentes, gera texto e registra a geração no histórico.  
**Alternativos:** com zero ativos, usa “Não aplicável” para estimativa.  
**Exceções:** nenhuma.  
**Resultado esperado:** texto copiado reflete exatamente o estado no momento da geração.

### Exportar e importar backup

**Objetivo:** preservar ou restaurar todo o controle.  
**Pré-condições:** para importar, arquivo disponível.  
**Fluxo principal:** exportar gera backup completo. Para importar, selecionar arquivo; sistema valida e apresenta resumo; confirmar substituição; sistema restaura dados e recalcula indicadores.  
**Alternativos:** cancelar preserva os dados atuais.  
**Exceções:** backup inválido/incompatível é rejeitado sem alteração.  
**Resultado esperado:** exportação é recuperável; importação válida reflete o retrato exportado.

### Consultar extratos, histórico e pesquisar participantes

**Objetivo:** localizar e auditar informações.  
**Pré-condições:** nenhuma.  
**Fluxo principal:** escolher consulta, aplicar pesquisa, filtro, período e ordenação quando desejado; sistema mostra itens aderentes com data/hora, descrição, valor, tipo e vínculo.  
**Alternativos:** limpar critérios restaura padrão.  
**Exceções:** período inválido é bloqueado; nenhuma correspondência produz estado vazio.  
**Resultado esperado:** consulta não altera dados e respeita todos os critérios.

## 6. Regras de Cálculo

Todos os valores são calculados com precisão de centavos. Seja `A(p)` a soma dos créditos de saldo de um participante, `EA(p)` seus estornos, `CJ(p)` as contribuições de jogos cobradas dele, `ECJ(p)` os estornos dessas contribuições por cancelamento e `R(p)` o ajuste de remoção do participante.

### Saldo do participante

`Saldo(p) = A(p) − EA(p) − CJ(p) + ECJ(p) − R(p)`.

Exemplo: Ana recebeu crédito de R$ 100,00, teve R$ 20,00 estornados, foi cobrada em R$ 30,00 por um jogo e recebeu R$ 10,00 de estorno de jogo cancelado. Seu saldo é `100 − 20 − 30 + 10 = R$ 60,00`.

### Saldo Bancário

`Saldo Bancário = créditos de saldo − estornos desses créditos − custos de jogos finalizados + estornos de custos + lançamentos bancários específicos líquidos − remoções líquidas`.

Exemplo: créditos de saldo de R$ 300,00, estorno de R$ 20,00, custo finalizado de R$ 90,00, estorno de custo de R$ 10,00 e crédito bancário específico de R$ 15,00 resultam em `300 − 20 − 90 + 10 + 15 = R$ 215,00`. A contribuição de jogo não entra nesse cálculo.

### Saldo de Contribuição

`Saldo de Contribuição = soma de Saldo(p)` para todos os participantes, inclusive inativos.

Exemplo: Ana tem R$ 50,00, Bruno R$ 40,00 e Carla inativa R$ 0,00. O saldo é `50 + 40 + 0 = R$ 90,00`.

### Diferença

`Diferença = Saldo Bancário − Saldo de Contribuição`.

Exemplo: Saldo Bancário R$ 200,00 e Saldo de Contribuição R$ 180,00 geram diferença de `R$ 20,00`. Se forem R$ 150,00 e R$ 180,00, a diferença é `R$ -30,00`.

### Estimativa por participante

`Estimativa = estimativa de prêmio do jogo em andamento selecionado ÷ (quantidade de participantes ativos + 1 administrador)`.

Exemplo: jogo com estimativa de prêmio de R$ 600,00 e cinco ativos: `600 ÷ (5 + 1) = R$ 100,00`. Com zero ativos, jogo não pode ser cadastrado; sem jogo em andamento selecionado, resultado é “Não aplicável”. O resultado é exibido com duas casas; a divisão não gera lançamento nem ajuste de centavos.

### Contribuição por jogo e participantes negativos

Para jogo com contribuição por participante `C` e `N` ativos na data do cadastro, cada um recebe débito de `C`; o Saldo de Contribuição é reduzido em `C × N`. Exemplo: contribuição de R$ 12,50 e três ativos: Ana, Bruno e Caio recebem débito individual de R$ 12,50 e o Saldo de Contribuição reduz R$ 37,50. Não há rateio nem resíduo de centavos.

Participante é negativo quando `Saldo(p) < R$ 0,00`. Saldo igual a zero não é negativo.

## 7. Estados do Sistema

| Entidade | Estado | Condição e transições permitidas |
|---|---|---|
| Participante | Ativo | Estado inicial; pode ser inativado. Recebe créditos de saldo e é cobrado em novos jogos. |
| Participante | Inativo | Pode ser reativado; mantém histórico e saldo R$ 0,00; não recebe novos créditos nem entra em novas contribuições de jogos. |
| Jogo | Em andamento | Estado inicial; sua contribuição já foi debitada de cada ativo no cadastro; pode ser finalizado ou cancelado. |
| Jogo | Finalizado | Resultado de finalização confirmada; imutável e não cancelável; o custo real afeta somente o banco e admite estorno bancário vinculado. |
| Jogo | Cancelado | Resultado de cancelamento; imutável; as contribuições foram estornadas aos participantes, sem efeito bancário. |
| Dashboard | Sem jogos | Nenhum jogo cadastrado; exibe orientação de cadastro quando houver ativo. |
| Dashboard | Com jogos | Ao menos um jogo cadastrado; exibe resumo por estado. |
| Dashboard | Sem negativos | Nenhum saldo individual menor que zero. |
| Dashboard | Com negativos | Um ou mais saldos individuais menores que zero; exibe lista de atenção. |
| Consulta | Sem movimentações | Não existem eventos ou nenhum atende aos filtros; exibe estado vazio. |
| Consulta | Com movimentações | Uma ou mais movimentações atendem aos filtros. |

## 8. Regras de Auditoria

- Cada criação, edição de nome, alteração de estado, cadastro/finalização/cancelamento de jogo, crédito de saldo, lançamento bancário específico, estorno, geração de relatório e importação concluída gera evento de histórico.
- Evento de histórico contém identificador, data/hora, tipo, descrição, entidade relacionada, valores envolvidos quando aplicável, referências a lançamento original/estorno e estado anterior/novo quando aplicável.
- Histórico é somente consulta e não admite edição, exclusão, reordenação manual ou ocultação.
- Lançamentos financeiros nunca são apagados. O estorno guarda referência obrigatória ao lançamento ou jogo que corrige, motivo e valor.
- A soma de estornos de uma origem nunca pode superar o valor original. Não é possível estornar estorno.
- Exportação de backup deve conservar os identificadores e vínculos necessários para reconstituir a auditoria.

## 9. Critérios de Aceite

### Participantes

- **Dado** que não existe participante chamado “Ana”, **quando** um nome “Ana” válido é confirmado, **então** o sistema cria Ana como ativa, com saldo R$ 0,00 e registra o evento.
- **Dado** que existe “Ana”, **quando** se tenta cadastrar “ ana ”, **então** o sistema bloqueia a duplicidade.
- **Dado** que Bruno possui saldo R$ 25,00, **quando** ele é inativado e a confirmação é aceita, **então** seu saldo passa a R$ 0,00, Saldo Bancário e Saldo de Contribuição reduzem R$ 25,00 e o histórico contém “Remoção do participante Bruno”.

### Créditos de saldo, lançamentos bancários e estornos

- **Dado** que Ana está ativa com saldo R$ 0,00, **quando** um crédito de saldo de R$ 50,00 é confirmado, **então** saldo de Ana, Saldo Bancário e Saldo de Contribuição aumentam R$ 50,00.
- **Dado** uma contribuição de R$ 50,00, **quando** seu estorno parcial de R$ 15,00 é confirmado, **então** o efeito líquido da contribuição passa a R$ 35,00 e ambos os eventos permanecem no extrato.
- **Dado** crédito de saldo já integralmente estornado, **quando** se solicita novo estorno, **então** o sistema bloqueia a operação.
- **Dado** Saldo Bancário de R$ 100,00, **quando** um crédito bancário específico de R$ 25,00 é confirmado, **então** o saldo bancário passa a R$ 125,00 e nenhum saldo individual é alterado.

### Jogos

- **Dado** três ativos, **quando** jogo com contribuição de R$ 10,00 por participante é cadastrado, **então** cada participante recebe débito de R$ 10,00, o Saldo de Contribuição reduz R$ 30,00 e o Saldo Bancário não muda.
- **Dado** jogo em andamento com contribuição de R$ 10,00 cobrada de cada um de três participantes, **quando** ele é cancelado após confirmação, **então** cada participante recebe estorno de R$ 10,00, o Saldo de Contribuição aumenta R$ 30,00, o Saldo Bancário não muda e o jogo não pode ser finalizado.
- **Dado** jogo finalizado, **quando** se tenta cancelá-lo, **então** o sistema bloqueia e orienta usar estorno.
- **Dado** jogo finalizado de R$ 90,00, **quando** seu custo bancário é estornado em R$ 30,00, **então** somente o Saldo Bancário aumenta R$ 30,00 e os saldos dos participantes não mudam.

### Dashboard, relatórios e consultas

- **Dado** jogo em andamento selecionado com estimativa de prêmio de R$ 500,00 e quatro ativos, **quando** o dashboard é consultado, **então** a estimativa por participante é R$ 100,00, pois divide por cinco incluindo o administrador.
- **Dado** zero participantes ativos, **quando** o dashboard é consultado, **então** a estimativa é exibida como “Não aplicável”.
- **Dado** participante com saldo R$ -5,00, **quando** o relatório WhatsApp é gerado, **então** ele aparece na lista de negativos e nenhuma movimentação financeira é criada.
- **Dado** pesquisa por “an”, **quando** participantes Ana e Bruno existem, **então** Ana é retornada e Bruno não, salvo se outro filtro a excluir.

### Backup e auditoria

- **Dado** dados existentes, **quando** backup é exportado, **então** o arquivo contém participantes, jogos, lançamentos, estornos e histórico.
- **Dado** backup incompatível, **quando** a importação é solicitada, **então** ela é recusada e os dados atuais ficam inalterados.
- **Dado** backup válido idêntico ao estado atual, **quando** a importação é confirmada, **então** os dados são substituídos sem duplicação de registros.
- **Dado** lançamento financeiro confirmado, **quando** o histórico é consultado, **então** há registro correspondente e não há opção de apagá-lo ou editá-lo.

## 10. Casos Extremos

| Situação | Comportamento esperado |
|---|---|
| Todos os participantes inativos | Não há novos jogos nem créditos de saldo; estimativa é “Não aplicável”; históricos e backups permanecem disponíveis. |
| Nenhum jogo cadastrado | Dashboard informa ausência de jogos; saldos provenientes de contribuições continuam válidos. |
| Saldo bancário negativo | É exibido com sinalização; não bloqueia operações, relatórios, consulta ou backup. |
| Todos os participantes negativos | Dashboard e relatório listam todos; não há ajuste automático. |
| Jogo cancelado | As contribuições por participante foram integralmente estornadas; não pode ser finalizado nem estornado novamente. |
| Jogo finalizado | Não pode ser cancelado/editado; seu custo bancário pode ter estorno até o valor total, sem alterar participante. |
| Participante com saldo zero | É tratado como saldo zero, não negativo; continua elegível se ativo. |
| Inativação com saldo negativo | Permitida; a movimentação de remoção aumenta Saldo Bancário e Saldo de Contribuição pelo valor absoluto necessário para zerar o saldo. A reativação devolve elegibilidade com saldo zero. |
| Importação duplicada | Substituição total impede duplicação por mesclagem. |
| Backup incompatível ou corrompido | Rejeição atômica: nenhum dado atual é alterado. |
| Contribuição com centavos | Cada participante é cobrado exatamente no valor informado pelo administrador; não existe rateio ou resíduo. |
| Estorno superior ao original | Bloqueado; somente o saldo estornável pode ser informado. |
| Sem movimentações no período filtrado | Estado vazio informativo, sem mensagem de falha. |

## 11. Decisões Arquiteturais de Produto

1. Participantes nunca são excluídos; são inativados para preservar rastreabilidade.
2. Jogos finalizados nunca podem ser cancelados ou alterados; correções usam estorno.
3. Saldo Bancário e Saldo de Contribuição são indicadores conceitualmente independentes e sua diferença deve permanecer visível.
4. Ao inativar, o participante tem saldo liquidado a zero pela movimentação “Remoção do participante + [nome]”, que afeta simultaneamente Saldo Bancário e Saldo de Contribuição.
5. Cada jogo cobra, no cadastro, uma contribuição definida pelo administrador de cada participante ativo; essa cobrança não interfere no banco.
6. A finalização recebe o valor real do jogo e o debita exclusivamente do Saldo Bancário; não altera saldos dos participantes.
7. O cancelamento estorna somente as contribuições de jogo aos participantes originalmente cobrados; não altera o banco.
8. A estimativa usa o prêmio estimado do jogo em andamento selecionado dividido por ativos mais o administrador; não é distribuição de saldo nem lançamento.
7. O relatório WhatsApp é funcionalidade principal de comunicação, mas se limita a produzir texto copiável.
9. Toda reversão financeira ocorre por estorno vinculado; não há exclusão, edição financeira ou lançamento negativo manual.
10. Importação restaura um retrato integral e substitui dados; não há mesclagem na versão 1.
11. Lançamentos bancários específicos permitem explicar variações de caixa que não pertencem a nenhum participante, preservando a diferença visível no dashboard.

## 12. Melhorias Futuras

### Alta

- Transferência de saldo entre participantes com aceite de ambas as partes.
- Rateio configurável por pesos ou participantes selecionados por jogo.
- Envio assistido e modelos configuráveis para WhatsApp.

### Média

- Categorias e anexos de comprovante para contribuições e jogos.
- Relatórios por período, participante e jogo, com impressão.
- Campos opcionais de contato e observações do participante.
- Indicadores de tendência e lembretes de saldo negativo.

### Baixa

- Gestão de campeonatos, partidas, resultados e premiações.
- Perfis de acesso e aprovação por mais de uma pessoa.
- Importação de fontes externas com assistente de conciliação.
- Personalização do texto, moeda e regras de arredondamento por grupo.
