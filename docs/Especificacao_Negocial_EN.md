# Bolão Manager --- Especificação Negocial (EN)

Versão 2.1 \| 27/11/2026 \| Base negocial consolidada

## 1. Objetivo e escopo

Substituir o controle atual do bolão por aplicação responsiva, em reais, para um administrador e um bolão no MVP, preparada para isolamento de futuros bolões. Não realiza apostas, pagamentos, transferências ou envio automático de mensagens. Acesso protegido; sem operações offline.

## 2. Conceitos financeiros

Saldo individual (SI): crédito positivo, dívida negativa ou zero. Saldo de Contribuição (SC): soma dos saldos individuais de todos os participantes. Saldo Bancário (SB): caixa registrado. Faturas em aberto (FA) somam os custos reais vigentes dos jogos finalizados e pendentes de baixa. O indicador Jogos previstos (VP) soma os valores previstos dos jogos em andamento, independentemente da data do sorteio. A diferença (D) = SB − FA − SC − VP não equivale necessariamente a lucro. SB, SC e D podem ser negativos. FA é derivado e não admite ajuste manual. Administrador não paga contribuição, não tem SI e conta como uma participação adicional na estimativa de prêmio.

## 3. Participantes

Nome obrigatório, único ignorando caixa e espaços normalizados; telefone com DDD e e-mail opcionais. Cadastro ativo, saldo zero, data automática. Editar nome e contatos sem alterar histórico. Não excluir. Inativar somente ativo com saldo exatamente zero e sem vínculo com jogo em andamento; informar impedimentos. Inativação e reativação não movimentam dinheiro. Reativação não inclui em jogos anteriores. Pesquisa parcial por nome, filtros todos/ativos/inativos/positivos/negativos/zero; ordem padrão alfabética, opção por saldo. Extrato individual disponível.

### M9.1 — Acesso dos participantes

Todo participante ativo com e-mail cadastrado é automaticamente elegível. Participante ativo sem e-mail não está habilitado. Participante inativo fica bloqueado mesmo com e-mail. A situação é derivada do cadastro.

O e-mail é opcional. Somente o administrador pode cadastrar, alterar ou remover o endereço. O sistema valida o formato, remove espaços externos e converte para minúsculas. Pontos e sufixos com sinal de mais são preservados. O endereço é único no bolão, inclusive entre inativos. Alterações seguem a auditoria cadastral e não disparam mensagens.

### M9.2 — Autenticação por e-mail

O participante elegível entra com um código temporário enviado ao e-mail cadastrado. Pode usar vários dispositivos e sair de cada um separadamente. Cada sessão vale 30 dias. Alterar ou remover o e-mail, inativar o cadastro ou revogar o acesso administrativamente invalida sessões e códigos pendentes. Uma revogação administrativa ou reativação permite nova autenticação quando o cadastro estiver elegível. A administração pode consultar o último acesso bem-sucedido e a quantidade de sessões válidas.

### M9.3 — Consulta individual

O participante autenticado consulta o próprio saldo, extrato e jogos vinculados no snapshot. Saldo positivo indica que está em dia. Saldo negativo indica contribuição pendente. Saldo zero indica ausência de saldo disponível e de pendências. A exibição e a cópia da chave PIX do bolão servem apenas para orientar a contribuição.

O extrato abre por padrão com saldo e situação financeira em destaque e acesso à chave PIX. A navegação individual reúne Extrato, Jogos e Perfil. Os períodos de consulta iniciam em hoje menos 30 dias corridos e terminam em hoje, com limites inclusivos e calendário de America/Sao_Paulo.

Os próximos sorteios usam a FUN13. A estimativa individual considera a quantidade original de participantes vinculados mais o administrador. O histórico identifica cancelamentos e exibe a contribuição original de cada jogo. A área permite consultar o próprio perfil e encerrar a sessão, mantendo a administração como responsável pelas alterações cadastrais.

### M9.4 — Privacidade no dispositivo

O participante consulta os próprios registros com uma sessão válida. Informações privadas ficam disponíveis só durante o uso conectado. Ao sair ou mudar de conta no mesmo navegador, as outras abas do aplicativo voltam a verificar a sessão. As páginas de privacidade e termos são públicas e informam como solicitar correções ou tratar divergências pelo canal oficial.

## 4. Movimentações individuais

Para participante ativo, informar tipo, valor positivo, descrição obrigatória e data efetiva. Registro automático de data/hora. Confirmar antes de efetivar.

| Operação | SB | FA | SC | D |
| --- | --- | --- | --- | --- |
| Recebimento | \+ | 0 | \+ | 0 |
| Devolução | − | 0 | − | 0 |
| Ajuste positivo | 0 | 0 | \+ | − |
| Ajuste negativo | 0 | 0 | − | \+ |
| Entrada bancária | \+ | 0 | 0 | \+ |
| Saída bancária | − | 0 | 0 | − |
| Crédito coletivo | \+ | 0 | \+ | 0 |
| Cadastro de jogo | 0 | 0 | − | Total cobrado − previsão |
| Edição da previsão | 0 | 0 | 0 | Previsão anterior − nova previsão |
| Cancelamento de jogo | 0 | 0 | \+ | Previsão − total devolvido |
| Finalização de jogo | 0 | \+ | 0 | Previsão − custo real |
| Correção aumentando custo | 0 | \+ | 0 | − |
| Correção reduzindo custo | 0 | − | 0 | \+ |
| Baixa financeira | − | − | 0 | 0 |
| Estorno de baixa | \+ | \+ | 0 | 0 |

Devolução representa saída real e pode superar o saldo individual. A prévia deve alertar quando o saldo resultante for negativo. Ajuste não movimenta caixa. Exemplo: SI −10, recebimento 50, SI 40; SB e SC aumentam 50. Ajuste positivo de 10 para perdoar dívida aumenta SC em 10 sem mudar SB.

Estornos individuais e de entradas/saídas bancárias avulsas, totais ou parciais vinculados ao original, motivo e data efetiva obrigatórios, efeito inverso, soma dos estornos limitada ao original; não estornar estorno. Participante precisa estar ativo para estorno que afete seu saldo. Não apagar nem editar lançamento confirmado.

## 5. Crédito coletivo

Descrição, data efetiva e valor individual positivo. Pelo menos um ativo. Na confirmação, todos os ativos recebem o mesmo valor; preservar relação original. SB aumenta pela soma dos créditos, SC igualmente; D não muda. Sem vínculo obrigatório com jogo; inativos e administrador não recebem. Mostrar quantidade, valor individual e total antes de confirmar. Um lançamento por participante e um total bancário. Exemplo: 38 × R\$ 10 = R\$ 380 de aumento em SB e SC. Parcela do administrador, se permanecer no caixa, é entrada bancária separada.

No MVP, o crédito coletivo admite um único estorno integral vinculado ao original, com motivo, data e os mesmos beneficiários. Exigir reativação de inativos antes de estornar. Fazer correções pontuais por ajustes individuais e, se necessário, lançamentos bancários específicos, com descrição e histórico.

## 6. Jogos

Cadastro: descrição, data do sorteio, prêmio estimado positivo, contribuição individual positiva; pelo menos um ativo. Estado inicial Em andamento. Cobrar todos os ativos na confirmação, mesmo com saldo insuficiente; preservar lista original. SB não muda. Novos ativos não entram retroativamente. Administrador não é cobrado.

O valor previsto do jogo é opcional, não negativo e assume zero quando omitido. É independente das contribuições, do número de participantes e do custo real. Não gera lançamento nem obrigação. Somente a administração pode consultar a previsão.

Em jogos em andamento, permitir a edição de descrição, sorteio, prêmio estimado e valor previsto. Auditar os valores anteriores e posteriores. Contribuição e participantes imutáveis; para corrigir contribuição cancelar e recadastrar.

Todos os jogos são pagos com cartão de crédito. O MVP não controla cartões individuais, operadoras, vencimentos nem mês de referência. Finalizar somente jogo Em andamento, informando custo real positivo e data efetiva da despesa. A finalização retira a previsão de VP e acrescenta apenas o custo real a FA. Na finalização, SB, SC e extrato bancário permanecem iguais. Preservar a previsão no histórico após encerramento, baixa ou correção de custo.

Corrigir o custo somente em jogos Finalizados. Informar novo custo positivo, motivo e data efetiva, revisar a prévia e confirmar. Registrar a diferença em relação ao custo vigente como movimentação da obrigação e preservar o custo original e as correções anteriores. Alterações em FA e D têm o mesmo valor e sinais opostos. Estornar a baixa integralmente antes de corrigir um jogo Baixado.

Cancelar somente em andamento. Retirar a previsão de VP, devolver integralmente as cobranças originais e mudar para Cancelado sem alterar SB. Bloquear se algum vinculado estiver inativo, identificar quem reativar. Os dados cadastrais ficam bloqueados após o encerramento. Somente o estorno integral da baixa retorna um jogo Baixado a Finalizado.

Estimativa individual = prêmio estimado / (quantidade originalmente vinculada + 1 administrador). Não muda com novos cadastros; recalcular se estimativa editada. Exemplo: 34 milhões / 39 = R\$ 871.794,87. Não distribui prêmio automaticamente. Consultar detalhes, participantes, custos e filtros por estado, cadastro, encerramento e sorteio; mais recentes primeiro.

## 7. Caixa

Entradas e saídas específicas com valor positivo, descrição, data efetiva; afetam exclusivamente SB e D. Exemplos: aporte, tarifa, rendimento, retirada do administrador e saldo inicial. Estornos vinculados conforme seção 4. Saldo negativo permitido.

Baixa financeira de jogos: selecionar um, vários ou todos os jogos Finalizados de um período. Informar descrição e data efetiva do pagamento, igual ou posterior à constituição de todas as obrigações selecionadas. A prévia mostra o total calculado pelos custos vigentes, impactos e alerta se SB ficar negativo. A confirmação gera uma saída bancária única e vinculada aos jogos, liquida cada obrigação por inteiro e muda o estado para Baixado.

Estorno de baixa: informar motivo e data efetiva igual ou posterior à baixa original, revisar a prévia e confirmar. A operação gera uma entrada bancária pelo valor original, restabelece todas as obrigações e retorna todos os jogos vinculados a Finalizado. O histórico permanece disponível. Cada baixa admite um único estorno integral e os jogos podem ser corrigidos ou baixados novamente. Estorno de estorno é vedado.

## 8. Dashboard e extratos

Dashboard: SB em destaque, FA clicável para consultar jogos pendentes e iniciar a baixa, VP clicável para consultar sua composição, SC, D, ativos, negativos, contagens de jogos por estado, jogos em andamento com descrição, sorteio, prêmio, contribuição e estimativa individual. Negativos ordenados do maior débito ao menor. Atualização imediata após confirmação; estados vazios claros e "Não aplicável" quando não houver estimativa. Ações rápidas para novo jogo, lançamento individual, lançamento bancário e crédito coletivo. No lançamento individual, selecionar ou trocar um participante ativo por pesquisa parcial, ignorando caixa e acentos, em lista alfabética com o saldo atual. O administrador permanece no dashboard após confirmar ou desistir.

Extratos individual e bancário: data efetiva, descrição, tipo, valor assinado, referência quando aplicável, saldo atual; data/hora de registro consultável. Filtros inclusivos por período efetivo e tipo; ordem recente padrão, opção por valor. Extrato bancário só contém operações que afetam caixa. Sem gráficos avançados ou exportação de consultas no MVP.

## 9. WhatsApp

Uma mensagem copiável com os próximos sorteios, do mais próximo ao mais distante. A FUN13 considera próximo todo sorteio de jogo não cancelado cujo dia, às 21h00 no fuso America/Sao_Paulo, ainda esteja no futuro. No dia do sorteio, o jogo sai da seleção às 21h00. A regra inclui jogos Em andamento ainda não comprados, Finalizados e Baixados. A data do sorteio não altera a situação administrativa nem os indicadores do dashboard, saldos ou faturas.

A mensagem informa o PIX configurável e os saldos negativos em ordem alfabética apenas uma vez ao final. Não divulgar SB, FA, SC, VP ou D. Valores em reais com duas casas. Exemplo (chave fictícia para documentação):

    🍀 Mega Sena - 3088
    📅 Sorteio: 17/11/2026
    💰 Estimativa: R$ 34.000.000,00
    👤 Por pessoa: R$ 871.794,87
    💵 Contribuição: R$ 4,50

    ⚠️ PIX: exemplo@exemplo.com ⚠️

    📋 Situação dos pagamentos:
    ❌ Davi: R$ -4,50
    ❌ Emanuel: R$ -15,02

Sem jogos, ainda gerar PIX e pagamentos; sem negativos, informar ausência de pendências. Geração auditada, sem envio automático. Alterar PIX sem efeito financeiro.

## 10. Integridade e datas

Data efetiva manual, padrão hoje, aceita datas passadas e rejeita datas futuras em movimentações financeiras; data/hora de registro automática e imutável. Cobrança automática usa data da confirmação. Saldos atuais atualizados na confirmação. Operações relevantes exibem efeitos antes de confirmar; desistência não altera dados. Operações compostas indivisíveis e protegidas contra duplicação. Histórico imutável de cadastros, alterações, estados, lançamentos, estornos, configurações, mensagens, carga e recuperação quando aplicável. Não apagar participantes, jogos ou lançamentos.

## 11. Carga e recuperação

Carga única controlada por CSV nome, saldo inicial e telefone, sem tela; ativos, saldos assinados em lançamentos "Saldo Inicial", data de referência. SB inicial independente, sem duplicar entradas. Conferir contagens e totais antes de uso. Backup e recuperação no banco, sem telas; validar restauração antes de dados reais.

## 12. MVP e evolução

MVP inclui todos os fluxos acima, login, responsividade e isolamento estrutural por bolão. Protótipo local navegável com dados fictícios e aprovação antes da implementação definitiva e de qualquer publicação. Futuro: relatórios Excel/CSV, gráficos, anexos, transferências, múltiplos administradores e bolões, acesso individual, códigos temporários preferencialmente WhatsApp/e-mail/SMS, Open Finance, cobrança automática, resultados detalhados e offline.

## 13. Decisões e limites

PN01 saldo zero e nenhum jogo aberto; PN02 bloqueio de cancelamento com inativo; PN03 quatro movimentações na interface; PN04 sorteio obrigatório; PN05 edição limitada; PN06 lista original + administrador; PN07 carga única; PN08 mensagem real; PN09 data efetiva; PN10 backup de banco; PN11 estornos bancários; PN12 crédito coletivo genérico somente ativos; PN13 administrador sem SI; PN14 contatos opcionais; PN15 isolamento por bolão. A última decisão sobre crédito coletivo substitui premiação vinculada e reativação para recebimento. Estorno coletivo integral, PIX editável, ausência de jogos e exportações adiadas são complementos anteriormente apresentados. A M0.3 aprovou a devolução com alerta de saldo negativo, o bloqueio de datas efetivas futuras, o estorno coletivo exclusivamente integral e as correções pontuais da seção 5.
