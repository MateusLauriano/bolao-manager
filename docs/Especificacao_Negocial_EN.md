# Bolão Manager — Especificação Negocial (EN)

**Versão 3.0 · Base de 24/12/2026 aprovada na D.3 · D.7 de 26/12/2026 · Atualização de 01/01/2027**

Esta é a fonte normativa do negócio. Substitui a versão 2.1 de 27/11/2026 e incorpora as decisões DN-01 a DN-05 da D.2. A [SFS](Especificacao_Funcional_SFS.md) define o aceite e a [ADR](Architecture_Decision_Record_ADR.md) registra a solução técnica. A referência de implementação é a revisão `eb48ce5`.

**Como ler.** As regras vigentes são aplicáveis mesmo quando a implementação ainda precisa de ajuste. As ressalvas abaixo identificam essas diferenças. Exceções da seção 11 não criam precedentes. Propostas da seção 12 não são requisitos aprovados.

| Decisão | Aplicação na EN | Situação na revisão de referência |
| --- | --- | --- |
| DN-01 | §4, estornos | Integralmente atendida pela TEC13 em `651320c`. Aceite em produção em 28/12/2026. |
| DN-02 | §6, correção do custo | Implementada. A referência é a constituição original. Cobertura aceita em 01/01/2027 na [TEC16, IMP-05](Plano_Implementacao_MVP.md#tec16). |
| DN-03 | §6, edição da previsão | Atendida pela TEC14 em `d10cc48`. Aceite em produção em 27/12/2026. |
| DN-04 | §10, rastreabilidade | Atendida prospectivamente pela TEC15 em `eb48ce5`. Aceite em produção em 29/12/2026. |
| DN-05 | §10, datas e consultas | Cobertura de datas e consultas aceita em 01/01/2027 na [TEC16, IMP-06](Plano_Implementacao_MVP.md#tec16). |

## 1. Objetivo, escopo e responsabilidades

Controlar em reais as participações, contribuições, jogos, despesas e obrigações de um bolão com um administrador. O registro de uma movimentação não executa apostas, pagamentos ou transferências. O uso dos dados privados exige conexão e autorização. Cada bolão mantém dados separados.

- **Administração** mantém cadastros e acessos, configura a chave PIX, registra operações, gerencia jogos, consulta indicadores e auditoria e prepara a mensagem para WhatsApp. O envio dessa mensagem é manual.
- **Participante elegível** recebe por e-mail o código solicitado e consulta apenas os próprios dados, os jogos em que participou e a chave PIX do bolão. Não altera cadastros nem realiza operações.
- **Visitante** pode ler os textos legais e iniciar a autenticação. Não há cadastro público nem consulta pública de saldos.

## 2. Glossário e indicadores

O **snapshot** é a relação original de participantes vinculados a um jogo ou beneficiados por um crédito coletivo. Uma mudança cadastral posterior não altera essa composição. **Obrigação** é o valor devido pelo jogo comprado no cartão. **Baixa** registra sua liquidação no caixa. **Estorno** compensa uma operação confirmada e preserva o original.

| Sigla | Significado e apuração |
| --- | --- |
| SI | Saldo individual. Crédito se positivo, dívida se negativo, sem crédito nem dívida se zero. |
| SC | Saldo de contribuição. Soma dos SI de todos os participantes, inclusive inativos. |
| SB | Saldo bancário. Caixa registrado pelas entradas e saídas. |
| FA | Faturas em aberto. Soma dos custos reais vigentes dos jogos finalizados ainda não baixados. Sem ajuste manual. |
| VP | Jogos previstos. Soma das previsões dos jogos em andamento, mesmo depois do sorteio. |
| D | Diferença projetada. **D = SB − FA − SC − VP**. Não representa necessariamente lucro. |

SB, SC e D admitem valores negativos. FA e VP são não negativos. O administrador não tem SI, não paga contribuição e conta como uma participação adicional na estimativa de prêmio.

### Matriz de impactos por confirmação

Cada célula mostra a variação, não o saldo final. **x** é o valor da operação ou da parcela estornada, **T** o total coletivo ou a cobrança total original do jogo, **p** a previsão vigente antes da transição (no cadastro, a inicial), **q** a nova previsão, **c** o custo real, **δ** o novo custo menos o vigente e **B** o total da baixa.

| Operação | ΔSB | ΔFA | ΔSC | ΔVP | ΔD |
| --- | ---: | ---: | ---: | ---: | ---: |
| Recebimento | +x | 0 | +x | 0 | 0 |
| Estorno de recebimento | −x | 0 | −x | 0 | 0 |
| Devolução | −x | 0 | −x | 0 | 0 |
| Estorno de devolução | +x | 0 | +x | 0 | 0 |
| Ajuste positivo | 0 | 0 | +x | 0 | −x |
| Estorno de ajuste positivo | 0 | 0 | −x | 0 | +x |
| Ajuste negativo | 0 | 0 | −x | 0 | +x |
| Estorno de ajuste negativo | 0 | 0 | +x | 0 | −x |
| Entrada bancária | +x | 0 | 0 | 0 | +x |
| Estorno de entrada | −x | 0 | 0 | 0 | −x |
| Saída bancária | −x | 0 | 0 | 0 | −x |
| Estorno de saída | +x | 0 | 0 | 0 | +x |
| Crédito coletivo | +T | 0 | +T | 0 | 0 |
| Estorno coletivo integral | −T | 0 | −T | 0 | 0 |
| Cadastro de jogo | 0 | 0 | −T | +p | T − p |
| Edição da previsão | 0 | 0 | 0 | q − p | p − q |
| Cancelamento | 0 | 0 | +T | −p | p − T |
| Finalização | 0 | +c | 0 | −p | p − c |
| Correção de custo | 0 | δ | 0 | 0 | −δ |
| Baixa financeira | −B | −B | 0 | 0 | 0 |
| Estorno integral de baixa | +B | +B | 0 | 0 | 0 |
| Alteração cadastral, de acesso, PIX ou geração de mensagem | 0 | 0 | 0 | 0 | 0 |

Na abertura histórica (§11), um SI inicial assinado **s** altera SC em s e D em −s. Uma abertura bancária **b** altera SB e D em b. A constituição inicial de uma obrigação **c** aumenta FA e reduz D em c, sem nova cobrança. Os demais indicadores permanecem inalterados em cada caso.

## 3. Participantes

Nome obrigatório, único ignorando caixa e espaços normalizados. Telefone com DDD e e-mail opcionais. Cadastro ativo, saldo zero, data automática. Editar nome e contatos sem alterar histórico. Não excluir.

Inativar somente ativo com saldo exatamente zero e sem vínculo com jogo em andamento. Informar impedimentos. Inativação e reativação não movimentam dinheiro. Reativação não inclui em jogos anteriores. Pesquisa parcial por nome, filtros todos/ativos/inativos/positivos/negativos/zero. Ordem padrão alfabética, opção por saldo. Extrato individual disponível.

### M9.1 — Acesso dos participantes

Todo participante ativo com e-mail cadastrado é automaticamente elegível. Participante ativo sem e-mail não está habilitado. Participante inativo fica bloqueado mesmo com e-mail. A situação é derivada do cadastro.

O e-mail é opcional. Somente o administrador pode cadastrar, alterar ou remover o endereço. O sistema valida o formato, remove espaços externos e converte para minúsculas. Pontos e sufixos com sinal de mais são preservados. O endereço é único no bolão, inclusive entre inativos. Alterações seguem a auditoria cadastral e não disparam mensagens.

### M9.2 — Autenticação por e-mail

O participante elegível entra com um código temporário enviado ao e-mail cadastrado. Pode usar vários dispositivos e sair de cada um separadamente. Cada sessão vale 30 dias. Alterar ou remover o e-mail, inativar o cadastro ou revogar o acesso administrativamente invalida sessões e códigos pendentes. Uma revogação administrativa ou reativação permite nova autenticação quando o cadastro estiver elegível. A administração pode consultar o último acesso bem-sucedido e a quantidade de sessões válidas.

### M9.3 — Consulta individual

O participante autenticado consulta o próprio saldo, extrato e jogos vinculados no snapshot. Saldo positivo indica que está em dia. Saldo negativo indica contribuição pendente. Saldo zero indica ausência de saldo disponível e de pendências. A exibição e a cópia da chave PIX do bolão servem apenas para orientar a contribuição.

Após o acesso individual, o extrato abre por padrão com saldo e situação financeira em destaque e acesso à chave PIX. A navegação individual reúne Extrato, Jogos e Perfil. Os períodos de consulta iniciam em hoje menos 30 dias corridos e terminam em hoje, com limites inclusivos e calendário de America/Sao_Paulo.

Os próximos sorteios usam a FUN13. A estimativa individual considera a quantidade original de participantes vinculados mais o administrador. O histórico identifica cancelamentos e exibe a contribuição original de cada jogo. A área permite consultar o próprio perfil e encerrar a sessão, mantendo a administração como responsável pelas alterações cadastrais.

### M9.4 — Privacidade no dispositivo

O participante consulta os próprios registros com uma sessão válida. Informações privadas ficam disponíveis só durante o uso conectado. Ao sair ou mudar de conta no mesmo navegador, as outras abas do aplicativo voltam a verificar a sessão. As páginas de privacidade e termos são públicas e informam como solicitar correções ou tratar divergências pelo canal oficial.

## 4. Movimentações individuais

Para participante ativo, informar tipo, valor positivo, descrição obrigatória e data efetiva. Registro automático de data/hora. Confirmar antes de efetivar.

Devolução representa saída real e pode superar o saldo individual. A prévia deve alertar quando o saldo resultante for negativo. Ajuste não movimenta caixa. Exemplo: SI −10, recebimento 50, SI 40. SB e SC aumentam 50. Ajuste positivo de 10 para perdoar dívida aumenta SC em 10 sem mudar SB.

Estornos individuais e de entradas/saídas bancárias avulsas, totais ou parciais vinculados ao original, motivo e data efetiva obrigatórios, efeito inverso, soma dos estornos limitada ao original. Não estornar estorno. Participante precisa estar ativo para estorno que afete seu saldo. Não apagar nem editar lançamento confirmado.

### DN-01 — Data de todos os estornos

A data efetiva do estorno deve estar entre a data efetiva da operação original e hoje, inclusive. A regra alcança cada parcela individual e bancária, o estorno coletivo e o de baixa. Não modificar registros históricos. O cancelamento de jogo segue a seção 6. O dia atual segue o fuso `America/Sao_Paulo`. As parcelas não precisam seguir ordem cronológica entre si.

## 5. Crédito coletivo

Descrição, data efetiva e valor individual positivo. Pelo menos um ativo. Na confirmação, todos os ativos recebem o mesmo valor. Preservar relação original. SB aumenta pela soma dos créditos, SC igualmente. D não muda. Sem vínculo obrigatório com jogo. Inativos e administrador não recebem. Mostrar quantidade, valor individual e total antes de confirmar. Um lançamento por participante e um total bancário. Exemplo: 38 × R\$ 10 = R\$ 380 de aumento em SB e SC. Parcela do administrador, se permanecer no caixa, é entrada bancária separada.

No MVP, o crédito coletivo admite um único estorno integral vinculado ao original, com motivo, data e os mesmos beneficiários. Exigir reativação de inativos antes de estornar. Fazer correções pontuais por ajustes individuais e, se necessário, lançamentos bancários específicos, com descrição e histórico.

## 6. Jogos

Cadastro: descrição, data do sorteio, prêmio estimado positivo, contribuição individual positiva. Pelo menos um ativo. Estado inicial Em andamento. Cobrar todos os ativos na confirmação, mesmo com saldo insuficiente. Preservar lista original. SB não muda. Novos ativos não entram retroativamente. Administrador não é cobrado.

O valor previsto do jogo é opcional e não negativo. É independente das contribuições, do número de participantes e do custo real. Não gera lançamento nem obrigação. Somente a administração pode consultar a previsão.

**DN-03 — Previsão na FUN16.** No cadastro, a ausência de previsão significa zero. Ao editar um jogo em andamento, omitir a previsão mantém o valor anterior. Limpar explicitamente o campo ou informar zero zera a previsão. Informar outro valor válido substitui o anterior.

Em jogos em andamento, permitir a edição de descrição, sorteio, prêmio estimado e valor previsto. Auditar os valores anteriores e posteriores. Contribuição e participantes imutáveis. Para corrigir contribuição cancelar e recadastrar.

Todos os jogos são pagos com cartão de crédito. O MVP não controla cartões individuais, operadoras, vencimentos nem mês de referência. Finalizar somente jogo Em andamento, informando custo real positivo e data efetiva da despesa. A finalização retira a previsão de VP e acrescenta apenas o custo real a FA. Na finalização, SB, SC e extrato bancário permanecem iguais. Preservar a previsão no histórico após encerramento, baixa ou correção de custo.

Corrigir o custo somente em jogos Finalizados. Informar novo custo positivo, motivo e data efetiva, revisar a prévia e confirmar. Pela DN-02, a data efetiva deve ser igual ou posterior à da constituição da obrigação e não pode ser futura. Registrar exclusivamente a diferença em relação ao custo vigente como movimentação da obrigação e preservar o custo original e as correções anteriores. Alterações em FA e D têm o mesmo valor e sinais opostos. Estornar a baixa integralmente antes de corrigir um jogo Baixado.

Cancelar somente em andamento. Retirar a previsão de VP, devolver integralmente as cobranças originais e mudar para Cancelado sem alterar SB. Bloquear se algum vinculado estiver inativo, identificar quem reativar. Os dados cadastrais ficam bloqueados após o encerramento. Somente o estorno integral da baixa retorna um jogo Baixado a Finalizado.

Estimativa individual = prêmio estimado / (quantidade originalmente vinculada + 1 administrador). Não muda com novos cadastros. Recalcular se estimativa editada. Exemplo: 34 milhões / 39 = R\$ 871.794,87. Não distribui prêmio automaticamente. Consultar detalhes, participantes, custos e filtros por estado, cadastro, encerramento e sorteio. Mais recentes primeiro.

## 7. Caixa

Entradas e saídas específicas com valor positivo, descrição, data efetiva. Afetam exclusivamente SB e D. Exemplos: aporte, tarifa, rendimento, retirada do administrador e saldo inicial. Estornos vinculados conforme seção 4. Saldo negativo permitido.

Baixa financeira de jogos: selecionar um, vários ou todos os jogos Finalizados de um período. Informar descrição e data efetiva do pagamento, igual ou posterior à constituição de todas as obrigações selecionadas. A prévia mostra o total calculado pelos custos vigentes, impactos e alerta se SB ficar negativo. A confirmação gera uma saída bancária única e vinculada aos jogos, liquida cada obrigação por inteiro e muda o estado para Baixado.

Estorno de baixa: informar motivo e data efetiva igual ou posterior à baixa original, revisar a prévia e confirmar. A operação gera uma entrada bancária pelo valor original, restabelece todas as obrigações e retorna todos os jogos vinculados a Finalizado. O histórico permanece disponível. Cada baixa admite um único estorno integral e os jogos podem ser corrigidos ou baixados novamente. Estorno de estorno é vedado.

## 8. Dashboard e extratos

Dashboard: SB em destaque, FA clicável para consultar jogos pendentes e iniciar a baixa, VP clicável para consultar sua composição, SC, D, ativos, negativos, contagens de jogos por estado, jogos em andamento com descrição, sorteio, prêmio, contribuição e estimativa individual. Negativos ordenados do maior débito ao menor. Atualização imediata após confirmação. Estados vazios claros e "Não aplicável" quando não houver estimativa.

Ações rápidas para novo jogo, lançamento individual, lançamento bancário e crédito coletivo. No lançamento individual, selecionar ou trocar um participante ativo por pesquisa parcial, ignorando caixa e acentos, em lista alfabética com o saldo atual. O administrador permanece no dashboard após confirmar ou desistir.

Extratos individual e bancário: data efetiva, descrição, tipo, valor assinado, referência quando aplicável, saldo atual. Data/hora de registro consultável. Filtros inclusivos por período efetivo e tipo. Ordem recente padrão, opção por valor. Extrato bancário só contém operações que afetam caixa. Sem gráficos avançados ou exportação de consultas no MVP.

## 9. WhatsApp

Uma mensagem copiável com os próximos sorteios, do mais próximo ao mais distante. A FUN13 considera próximo todo sorteio de jogo não cancelado cujo dia, às 21h00 no fuso America/Sao_Paulo, ainda esteja no futuro. No dia do sorteio, o jogo sai da seleção às 21h00. A regra inclui jogos Em andamento ainda não comprados, Finalizados e Baixados. A data do sorteio não altera a situação administrativa nem os indicadores do dashboard, saldos ou faturas.

A mensagem informa o PIX configurável e os saldos negativos em ordem alfabética apenas uma vez. A UX13 encerra a mensagem com o convite e o link da área do participante na mesma linha, após uma linha em branco, inclusive sem pendências. Não divulgar SB, FA, SC, VP ou D. Valores em reais com duas casas. Exemplo (chave fictícia para documentação):

    🍀 Mega Sena - 3088
    📅 Sorteio: 17/11/2026
    💰 Estimativa: R$ 34.000.000,00
    👤 Por pessoa: R$ 871.794,87
    💵 Contribuição: R$ 4,50

    ⚠️ PIX: exemplo@exemplo.com ⚠️

    📋 Situação dos pagamentos:
    ❌ Davi: R$ -4,50
    ❌ Emanuel: R$ -15,02

    Consulte seu saldo e extrato no aplicativo: https://bolao-manager.onrender.com

Sem jogos, ainda gerar PIX e pagamentos. Sem negativos, informar ausência de pendências. Geração auditada, sem envio automático. Alterar PIX sem efeito financeiro.

## 10. Integridade e datas

Data efetiva manual, padrão hoje, aceita datas passadas e rejeita datas futuras em movimentações financeiras. Data/hora de registro automática e imutável. Cobrança automática usa data da confirmação. Saldos atuais atualizados na confirmação. Operações relevantes exibem efeitos antes de confirmar. Desistência não altera dados. Operações compostas indivisíveis e protegidas contra duplicação. Histórico imutável de cadastros, alterações, estados, lançamentos, estornos, configurações, mensagens, carga e recuperação quando aplicável. Não apagar participantes, jogos ou lançamentos.

### DN-05 — Datas de referência

As datas civis seguem America/Sao_Paulo. Distinguir o dia a que o fato se refere do instante em que foi registrado.

| Data ou instante | Significado e uso |
| --- | --- |
| Cadastro do jogo | Dia da confirmação da criação e da cobrança. Filtro de Jogos. |
| Sorteio | Dia previsto para o concurso. Filtro de Jogos e corte da FUN13 (§9). |
| Encerramento administrativo | Dia da confirmação da finalização ou do cancelamento. Filtro de Jogos. A seleção para baixa usa o dia da finalização, preservado após baixa e estorno. |
| Despesa | Data efetiva informada na finalização. Constitui a obrigação e limita a correção e a baixa. |
| Baixa | Data efetiva do pagamento. Orienta o extrato bancário e limita o estorno da baixa. |
| Estorno | Data efetiva da compensação, conforme DN-01. Não substitui a data original. |
| Registro | Data e hora reais da gravação. Ordenam a auditoria, inclusive para operações retroativas. |

Extratos financeiros usam a data efetiva de cada movimentação. A correção tem data efetiva própria e preserva a data de constituição da obrigação.

### DN-04 — Auditoria financeira

Para cada operação com efeito financeiro, inclusive alteração da previsão, deve ser possível identificar antes, depois e variação de SB, FA, SC, VP e D. Deve valer ΔD = ΔSB − ΔFA − ΔSC − ΔVP. Preservar autor, instante, vínculos e histórico imutável. A reconstrução confiável é suficiente. Não exigir dados duplicados, lançamentos fictícios de previsão ou nova tela. O aceite da TEC15 abrange as novas confirmações. Preservar os registros anteriores sem reconstrução retroativa e distinguir informação indisponível de variação comprovadamente nula.

## 11. Exceções históricas e recuperação

A carga inicial única foi uma intervenção controlada, sem tela de importação. O procedimento previsto partia de CSV com nome, saldo inicial e telefone, participantes ativos e data de referência. A abertura individual assinada e a bancária foram independentes. Jogos anteriores pendentes podiam constituir FA sem repetir cobranças ou saídas. Conferir contagens e totais. Ajustes posteriores preservam as aberturas originais.

Finalizações anteriores à M4.2 já debitadas do banco, sem obrigação, aparecem como Baixado. Não permitem nova baixa nem estorno de baixa sem operação original. A introdução da FUN16 atribuiu zero às previsões preexistentes. Nenhuma dessas exceções muda as regras de novos jogos.

Backup e recuperação são procedimentos administrativos externos à interface. Exigem validação isolada de integridade e conciliação. Na estrutura da FUN16, conferir SB, FA, SC, VP e D no mesmo corte. Para estruturas anteriores, aplicar a regra histórica da captura conforme ADR §9. A conciliação da TEC12 não substitui a rastreabilidade por operação da DN-04.

## 12. Evolução futura

FUN01, FUN02, FUN13 e FUN16 integram o produto. Não há autorização de implementação por mera inclusão no [Backlog](Backlog_Evolutivo.md). Relatórios e exportações, gráficos, anexos, transferências, múltiplos administradores ou bolões, outros canais de autenticação, Open Finance, cobrança automática, resultados detalhados e operações offline são possibilidades futuras, fora das regras vigentes.

## 13. Decisões e limites

PN01 inativação com saldo zero e nenhum jogo em andamento vinculado. PN02 bloqueio de cancelamento com inativo. PN03 quatro movimentações na interface. PN04 sorteio obrigatório. PN05 edição limitada. PN06 lista original + administrador. PN07 carga única. PN08 mensagem real. PN09 data efetiva. PN10 backup de banco. PN11 estornos bancários. PN12 crédito coletivo genérico somente ativos. PN13 administrador sem SI. PN14 contatos opcionais. PN15 isolamento por bolão.

A última decisão sobre crédito coletivo substitui premiação vinculada e reativação para recebimento. Estorno coletivo integral, PIX editável, ausência de jogos e exportações adiadas são complementos anteriormente apresentados. A M0.3 aprovou a devolução com alerta de saldo negativo, o bloqueio de datas efetivas futuras, o estorno coletivo exclusivamente integral e as correções pontuais da seção 5.
