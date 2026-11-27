# Bolão Manager --- Especificação Negocial (EN)

Versão 2.0 \| 26/11/2026 \| Base negocial consolidada

## 1. Objetivo e escopo

Substituir o controle atual do bolão por aplicação responsiva, em reais, para um administrador e um bolão no MVP, preparada para isolamento de futuros bolões. Não realiza apostas, pagamentos, transferências ou envio automático de mensagens. Acesso protegido; sem operações offline.

## 2. Conceitos financeiros

Saldo individual (SI): crédito positivo, dívida negativa ou zero. Saldo de Contribuição (SC): soma dos saldos individuais de todos os participantes. Saldo Bancário (SB): caixa registrado. Diferença (D) = SB − SC; não equivale necessariamente a lucro. Todos podem ser negativos. Administrador não paga contribuição, não tem SI e conta como uma participação adicional na estimativa de prêmio.

## 3. Participantes

Nome obrigatório, único ignorando caixa e espaços normalizados; telefone com DDD e e-mail opcionais. Cadastro ativo, saldo zero, data automática. Editar nome e contatos sem alterar histórico. Não excluir. Inativar somente ativo com saldo exatamente zero e sem vínculo com jogo em andamento; informar impedimentos. Inativação e reativação não movimentam dinheiro. Reativação não inclui em jogos anteriores. Pesquisa parcial por nome, filtros todos/ativos/inativos/positivos/negativos/zero; ordem padrão alfabética, opção por saldo. Extrato individual disponível.

## 4. Movimentações individuais

Para participante ativo, informar tipo, valor positivo, descrição obrigatória e data efetiva. Registro automático de data/hora. Confirmar antes de efetivar.

  Operação               SI e SC   SB      D
  ---------------------- --------- ------- -------
  Recebimento            \+        \+      igual
  Devolução              −         −       igual
  Ajuste positivo        \+        igual   −
  Ajuste negativo        −         igual   \+
  Entrada bancária       igual     \+      \+
  Saída bancária         igual     −       −
  Cadastro de jogo       −         igual   \+
  Cancelamento de jogo   \+        igual   −
  Finalização de jogo    igual     −       −
  Crédito coletivo       \+        \+      igual

Devolução representa saída real e pode superar o saldo individual. A prévia deve alertar quando o saldo resultante for negativo. Ajuste não movimenta caixa. Exemplo: SI −10, recebimento 50, SI 40; SB e SC aumentam 50. Ajuste positivo de 10 para perdoar dívida aumenta SC em 10 sem mudar SB.

Estornos individuais e bancários totais ou parciais vinculados ao original, motivo e data efetiva obrigatórios, efeito inverso, soma dos estornos limitada ao original; não estornar estorno. Participante precisa estar ativo para estorno que afete seu saldo. Não apagar nem editar lançamento confirmado.

## 5. Crédito coletivo

Descrição, data efetiva e valor individual positivo. Pelo menos um ativo. Na confirmação, todos os ativos recebem o mesmo valor; preservar relação original. SB aumenta pela soma dos créditos, SC igualmente; D não muda. Sem vínculo obrigatório com jogo; inativos e administrador não recebem. Mostrar quantidade, valor individual e total antes de confirmar. Um lançamento por participante e um total bancário. Exemplo: 38 × R\$ 10 = R\$ 380 de aumento em SB e SC. Parcela do administrador, se permanecer no caixa, é entrada bancária separada.

No MVP, o crédito coletivo admite um único estorno integral vinculado ao original, com motivo, data e os mesmos beneficiários. Exigir reativação de inativos antes de estornar. Fazer correções pontuais por ajustes individuais e, se necessário, lançamentos bancários específicos, com descrição e histórico.

## 6. Jogos

Cadastro: descrição, data do sorteio, prêmio estimado positivo, contribuição individual positiva; pelo menos um ativo. Estado inicial Em andamento. Cobrar todos os ativos na confirmação, mesmo com saldo insuficiente; preservar lista original. SB não muda. Novos ativos não entram retroativamente. Administrador não é cobrado.

Editar apenas descrição, sorteio e estimativa de jogos em andamento; auditar antes/depois. Contribuição e participantes imutáveis; para corrigir contribuição cancelar e recadastrar.

Finalizar somente em andamento: custo real positivo e data efetiva do pagamento; debitar exclusivamente SB, estado Finalizado. Custo pode diferir das contribuições. Estorno do custo total/parcial vinculado, aumenta SB, mantém estado.

Cancelar somente em andamento: devolver integralmente cobranças originais, sem alterar SB, estado Cancelado. Bloquear se algum vinculado estiver inativo, identificar quem reativar. Não reabrir jogos encerrados nem editar seus campos.

Estimativa individual = prêmio estimado / (quantidade originalmente vinculada + 1 administrador). Não muda com novos cadastros; recalcular se estimativa editada. Exemplo: 34 milhões / 39 = R\$ 871.794,87. Não distribui prêmio automaticamente. Consultar detalhes, participantes, custos e filtros por estado, cadastro, encerramento e sorteio; mais recentes primeiro.

## 7. Caixa

Entradas e saídas específicas com valor positivo, descrição, data efetiva; afetam exclusivamente SB e D. Exemplos: aporte, tarifa, rendimento, retirada do administrador e saldo inicial. Estornos vinculados conforme seção 4. Saldo negativo permitido.

## 8. Dashboard e extratos

Dashboard: SB, SC, D, ativos, negativos, contagens de jogos por estado, jogos em andamento com descrição, sorteio, prêmio, contribuição e estimativa individual. Negativos ordenados do maior débito ao menor. Atualização imediata após confirmação; estados vazios claros e "Não aplicável" quando não houver estimativa. Ações rápidas para novo jogo, lançamento individual, lançamento bancário e crédito coletivo. No lançamento individual, selecionar ou trocar um participante ativo por pesquisa parcial, ignorando caixa e acentos, em lista alfabética com o saldo atual. O administrador permanece no dashboard após confirmar ou desistir.

Extratos individual e bancário: data efetiva, descrição, tipo, valor assinado, referência quando aplicável, saldo atual; data/hora de registro consultável. Filtros inclusivos por período efetivo e tipo; ordem recente padrão, opção por valor. Extrato bancário só contém operações que afetam caixa. Sem gráficos avançados ou exportação de consultas no MVP.

## 9. WhatsApp

Uma mensagem copiável com todos os jogos em andamento, sorteio mais próximo primeiro; PIX configurável e negativos em ordem alfabética apenas uma vez ao final. Não divulgar SB, SC ou D. Valores em reais com duas casas. Exemplo (chave fictícia para documentação):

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
