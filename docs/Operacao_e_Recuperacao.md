# Operação e recuperação do Bolão Manager

## Encerramento do MVP

O MVP foi aceito em 28/11/2026. M0 a M4 entregaram a fundação, a gestão de participantes e jogos, os lançamentos, as obrigações e sua baixa e estorno. A M5 publicou a aplicação e verificou seu funcionamento com dados fictícios.

| Etapa | Aceite                                                                                                                                                                                 |
| ----- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| M6.1  | Backup criptografado da base fictícia e restauração isolada validados.                                                                                                                 |
| M6.2  | Controles de acesso, sessão e origem validados. Conexão de aplicação configurada com TLS e verificação de certificado e hostname. Risco temporário de disponibilidade do login aceito. |
| M6.3  | Limpeza transacional dos dados fictícios após ensaio de rollback e verificação das proteções.                                                                                          |
| M6.4  | Administrador e bolão definitivos provisionados. Login, logout e dashboard vazio verificados.                                                                                          |
| M6.5  | Carga inicial executada em transação e conciliada após o commit. Baixa e estorno ensaiados em ambiente local.                                                                          |
| M6.6  | Conferência visual na aplicação publicada aprovada pelo proprietário.                                                                                                                  |
| M6.7  | Backup criptografado da base real restaurado, conciliado com a origem e validado pela API local autenticada.                                                                           |

## Backup operacional

O proprietário é responsável por executar e conferir os backups. A ADR estabelece como objetivos iniciais RPO de até 24 horas e RTO de até quatro horas. Faça um backup em todo dia com movimentação, ao encerrá-lo, e antes de mudanças de schema ou operações destrutivas. Se houver operações contínuas, mantenha o intervalo entre cópias em até 24 horas. O RTO inclui recuperar o arquivo, reconfigurar o acesso e validar o serviço. A duração do comando de restauração mede apenas uma parte desse tempo.

1. Use PostgreSQL 17 e o utilitário operacional da M6.1 mantido fora do Git. O modo `backup` serve para cópias recorrentes. O modo `backup-base-real` verifica especificamente a posição inicial da M6.7.
2. No Neon, selecione a branch e o banco esperados e copie a conexão direta com pooling desativado. Informe a URL e a frase-senha nos prompts ocultos do Terminal. A captura e o dump usam o mesmo snapshot e conexão TLS verificada. O dump completo do banco é criptografado com AES-256-GCM antes da gravação.
3. Guarde o arquivo criptografado e seu registro de verificação no diretório privado de backups fora do Git. Guarde a frase-senha separadamente. Conserve, como política inicial, as sete últimas cópias diárias e quatro cópias semanais validadas, além das cópias de referência de migrações. Mantenha uma cópia criptografada em outro meio controlado pelo proprietário para recuperar o serviço se o Mac ficar indisponível.
4. Confira o SHA-256 e o registro de restauração. Revise mensalmente o acesso ao arquivo, à frase-senha e às instruções operacionais. Cronometre um ensaio completo de recuperação após mudanças relevantes e periodicamente para aferir o RTO.

## Recuperação

1. Preserve o arquivo original e compare seu SHA-256 com o registro. Use o modo `restaurar` do utilitário com PostgreSQL 17 e um destino local descartável. Informe a frase-senha e as credenciais de teste nos prompts ocultos.
2. A restauração local usa banco vazio, socket Unix privado e transação única. Compare schema, migrations, restrições, triggers, registros e saldos com o snapshot. Confirme login e leitura pela aplicação local. Encerre a instância e descarte a cópia de trabalho.
3. Para recuperar o serviço, prepare um banco separado e valide seus papéis, privilégios e TLS antes de apontar a aplicação para ele. O dump lógico contém a base e seu schema. Papéis globais, tablespaces e a configuração externa dos provedores devem ser recuperados separadamente. Invalide as sessões antigas, confira login e conciliação no destino e autorize o retorno ao serviço.

## Backlog e riscos residuais

### Funcionalidades

- **FUN13 — Próximos sorteios.** Regra temporal compartilhada com o WhatsApp e independente da situação administrativa. Implementada, aguardando aprovação para publicação.
- **FUN01 — Visão do participante.** Reutilizar a regra de próximos sorteios e restringir a seleção aos jogos vinculados ao participante. Fora do escopo da FUN13.

### Operação

- Configurar a identificação do cliente pela cadeia de proxies confiáveis do Render e verificar a separação dos contadores de login. O contador atual pode agrupar clientes e bloquear temporariamente acessos legítimos.
- Avaliar autenticação em duas etapas para a conta administrativa.
- Avaliar a separação dos papéis de aplicação e migração, conforme a ADR.
- Confirmar a retenção nativa disponível no Neon, manter cópia criptografada independente e medir o tempo completo de recuperação. A execução manual depende da disponibilidade do proprietário e da disciplina de backup.
- Reavaliar a disponibilidade observada no Render e no Neon se o padrão de uso mudar, considerando inicialização a frio e limites dos planos atuais.

## M9.0 — Validação técnica local concluída

Na M9.0.2, o administrador concluiu a autorização OAuth da conta remetente enquanto a verificação formal do aplicativo pelo Google estava pendente. O cliente OAuth e o Refresh Token foram armazenados no Keychain do macOS. O Access Token foi renovado sem intervenção manual. O envio real pela Gmail API e o recebimento da mensagem foram confirmados. O ensaio foi realizado sem contratação de serviços ou custos adicionais.

As [decisões de arquitetura do envio](Architecture_Decision_Record_ADR.md#12-m90--envio-de-e-mails) orientam a implementação futura.

### Pendências de produção

- Configurar as credenciais OAuth e o Refresh Token como segredos no Render.
- Validar o envio a partir do ambiente de produção.
- Acompanhar a validade do Refresh Token no longo prazo.
- Definir o tratamento de falhas, a recuperação após revogação da concessão e o controle dos limites de envio.

## M9.1 — Migração da unicidade de e-mail

Antes da aplicação autorizada, conclua e confira o [backup criptografado](#backup-operacional). Execute a consulta de pré-verificação abaixo com a conexão de migração. Ela retorna IDs e quantidades, sem revelar os endereços. Restrinja a execução e a análise dos resultados à administração.

```sql
WITH normalized AS (
  SELECT pool_id, id,
    nullif(lower(btrim(email, U&'\0009\000A\000B\000C\000D\0020\00A0\1680\2000\2001\2002\2003\2004\2005\2006\2007\2008\2009\200A\2028\2029\202F\205F\3000\FEFF') COLLATE "C"), '') AS email_key
  FROM participants
)
SELECT pool_id, array_agg(id ORDER BY id) AS participant_ids, count(*) AS total
FROM normalized
WHERE email_key IS NOT NULL
GROUP BY pool_id, email_key
HAVING count(*) > 1;
```

Se houver resultados, interrompa a aplicação. O administrador deve verificar os cadastros indicados e decidir qualquer correção individual pelo fluxo administrativo auditado. Depois, execute novamente a consulta. Com resultado vazio, aplique `npm run db:migrate` usando a conexão de migração autorizada. O índice é criado transacionalmente e volta a verificar duplicidades. Se a migração falhar, investigue antes de repetir. A migração preserva os valores dos cadastros e um conflito impede a criação do índice.

Se a 0005 falhar, confirme que o índice `participants_pool_email_unique` não foi criado e que a migração não foi registrada. A falha transacional dispensa restauração por si só. Se for necessário recuperar a base, siga a seção [Recuperação](#recuperação) com o backup pré-migração. Valide o schema, os registros e a conciliação financeira em um destino separado antes de autorizar a troca da conexão.

## M9.5 — Publicação consolidada

A publicação das entregas M9.1 a M9.4 fica concentrada na M9.5. Antes de aplicar qualquer migração em produção, conclua o backup criptografado, verifique a possibilidade de restauração em ambiente isolado e execute as pré-verificações de todas as migrações pendentes.

## M9.2 — Configuração e migração da autenticação

Aplique a 0006 depois da 0005. Em uma restauração isolada da cópia pré-migração, confira as versões registradas e a unicidade da 0005, aplique as migrações pendentes e confira as quatro tabelas novas, as chaves estrangeiras compostas e a conciliação dos registros de negócio. A 0006 acrescenta estruturas vazias e não transforma dados existentes. Se houver falha, confira o registro de migrações e use o procedimento de [recuperação](#recuperação) quando necessário. Mantenha o acesso desabilitado durante essa verificação.

Configure as variáveis exclusivamente no backend autorizado. Ausência ou invalidez da configuração mantém a autenticação do participante indisponível e preserva o login administrativo.

| Variável                                                        | Finalidade                                                                                                                                                                                      |
| --------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `PARTICIPANT_AUTH_ENABLED`                                      | Use `1` somente após validação e autorização. O padrão é desabilitado.                                                                                                                          |
| `PARTICIPANT_AUTH_POOL_ID`                                      | UUID do bolão que a entrada pública atende.                                                                                                                                                     |
| `PARTICIPANT_AUTH_SECRET`                                       | Segredo aleatório exclusivo com 32 bytes em hexadecimal, gerado com `openssl rand -hex 32`. A rotação invalida códigos pendentes e reinicia os orçamentos, mas não invalida sessões existentes. |
| `GMAIL_CLIENT_ID`, `GMAIL_CLIENT_SECRET`, `GMAIL_REFRESH_TOKEN` | Credenciais OAuth mantidas no backend. Autorize exclusivamente o escopo `https://www.googleapis.com/auth/gmail.send`.                                                                           |
| `GMAIL_FROM`                                                    | Endereço autorizado do remetente Controle de Bolão.                                                                                                                                             |
| `PARTICIPANT_AUTH_TRUSTED_PROXIES`                              | Endereços e CIDRs confiáveis, separados por vírgula. Vazio usa o endereço do socket.                                                                                                            |

Antes de habilitar no Render, confirme a origem dos saltos de proxy e o tratamento de `X-Forwarded-For` na implantação. Valide que clientes externos não conseguem escolher o IP efetivo, inclusive com cabeçalhos forjados. Configure apenas endereços ou redes verificados. Sem configuração confiável, clientes podem compartilhar o limite do proxy. A seleção de IP é exclusiva da autenticação dos participantes.

Antes da ativação, revise a Política de Privacidade e os Termos de Uso para refletir os cookies e o tratamento de dados da sessão do participante.

Cada grupo de limites usa uma janela de 60 minutos a partir da primeira ocorrência. Os limites são por solicitação e incluem endereços desconhecidos. Configure valores de 1 a 10.000.

| Grupo       | Por e-mail                                | Por IP                                  | Global                                       |
| ----------- | ----------------------------------------- | --------------------------------------- | -------------------------------------------- |
| Emissão     | `PARTICIPANT_AUTH_LIMIT_SEND_EMAIL` (4)   | `PARTICIPANT_AUTH_LIMIT_SEND_IP` (20)   | `PARTICIPANT_AUTH_LIMIT_SEND_GLOBAL` (120)   |
| Verificação | `PARTICIPANT_AUTH_LIMIT_VERIFY_EMAIL` (5) | `PARTICIPANT_AUTH_LIMIT_VERIFY_IP` (60) | `PARTICIPANT_AUTH_LIMIT_VERIFY_GLOBAL` (360) |

A emissão também tem teto global de 200 solicitações admitidas por janela de 24 horas, ajustável com `PARTICIPANT_AUTH_LIMIT_SEND_DAILY`. O orçamento diário inclui endereços desconhecidos e limita o número de tentativas de envio atribuíveis à autenticação. Os limites por IP e e-mail continuam aplicáveis.

Os limites acima complementam as cinco tentativas por código e os 60 segundos entre emissões para o mesmo endereço. O backend limpa contadores vencidos a cada 15 minutos e elimina códigos e sessões sete dias após o vencimento. O último acesso permanece associado ao cadastro. Uma revogação administrativa é registrada no histórico do bolão.

Em caso de falhas de envio, confira o diagnóstico sanitizado de autorização, quota ou indisponibilidade. Se o Refresh Token tiver sido revogado, repita o procedimento OAuth autorizado antes de substituí-lo. Um timeout pode ocorrer após o aceite do Google. A aplicação aguarda nova solicitação explícita e respeita os limites de emissão. Cada processo aceita até oito envios simultâneos. Em caso de saturação, registra o diagnóstico sem identificar o destinatário. O ensaio automatizado usa remetente simulado e não solicita envio real.

### Revisão final de segurança da M9.2

Os padrões comportam cerca de 40 participantes em redes distintas, inclusive com reenvios ocasionais. O teto de 200 em 24 horas deixa margem em relação ao limite de referência do Gmail pessoal. O Google pode aplicar restrições próprias, e outros fluxos do mesmo remetente compartilham a quota real. Um IP comum a muitos participantes ou tráfego abusivo pode consumir os orçamentos antes de usuários legítimos. Valide a distribuição dos IPs, o comportamento com cabeçalhos ausentes, malformados ou forjados e a capacidade do remetente antes da ativação na M9.5. [Limites de envio publicados pelo Gmail](https://support.google.com/mail/answer/22839?hl=pt-BR).

O processo admite até duas transações públicas de emissão ou verificação de cada vez, com espera por lock de até 100 ms por aquisição. A aplicação usa até cinco conexões por processo. O limite protege parte dessa capacidade para as consultas e operações administrativas. Os envios usam até oito vagas em memória e só começam após a transação terminar. O timeout é de cinco segundos no OAuth e cinco segundos no envio, até dez segundos em sequência se houver renovação. A entrega fica fora do tempo de espera da resposta pública. A solicitação de código responde com o mesmo status e corpo para endereços aceitos, suprimidos ou inexistentes. A confirmação rejeitada também usa resposta uniforme. As duas aplicam um piso de aproximadamente 150 ms. Sob carga, a rede e o banco ainda podem produzir variação de latência. Uma mensagem já entregue ao Gmail pode chegar após a revogação. O código correspondente fica inválido no PostgreSQL.

Com 40 participantes, códigos e último acesso têm até uma linha por cadastro. Sessões crescem por autenticação bem-sucedida e são retidas por até 37 dias desde a criação, mais o intervalo da próxima limpeza enquanto o processo estiver ativo. Com os padrões e uso contínuo no teto, a ordem de grandeza é de até oito mil sessões retidas. Os contadores crescem com os IPs e endereços admitidos e são de curta duração. Há índices para a expiração de códigos, sessões e limites. A limpeza depende de processo ativo e pode atrasar durante suspensão ou indisponibilidade. Na M9.5, observe latência, conexões e acúmulo de linhas após a ativação. O provedor simulado existe apenas nos testes e o build do cliente verifica a ausência do adaptador e da configuração privada.

As auditorias npm online da revisão repetiram o resultado da M9.1. A auditoria de produção ficou sem ocorrências e a completa mostrou os quatro achados moderados já conhecidos na cadeia de desenvolvimento da PWA, associados a `glob` e `minimatch`.

## M9.3 — Validação visual local

Use Node 24, as dependências instaladas e PostgreSQL 17 descartável. O comando abaixo cria um banco de teste, aplica as migrações e imprime códigos somente para as três contas fictícias da prévia. Ao encerrar, o banco temporário é descartado. Use a base de manutenção `postgres` em uma instância local com permissão para criar bancos.

```sh
TEST_DATABASE_URL=postgres://bolao_test@127.0.0.1:5432/postgres npm run local:participant
```

No Mac, abra `http://127.0.0.1:5173`. No iPhone, conecte-se à mesma rede confiável e adicione `PARTICIPANT_PREVIEW_ORIGIN=http://192.168.1.10:5173` ao comando, trocando o IPv4 pelo endereço local do Mac. Abra essa origem no Safari e consulte o código fictício no terminal. No iPhone via HTTP, o clipboard pode ficar indisponível. Nesse caso, confira a seleção manual da chave PIX. Encerre com Ctrl+C.

| Conta fictícia           | Cenário                                                                       |
| ------------------------ | ----------------------------------------------------------------------------- |
| `navegador@example.test` | Saldo positivo, extrato paginado com estorno, sorteio futuro e jogo cancelado |
| `pendente@example.test`  | Saldo negativo, com destaque da regularização via PIX                         |
| `zerado@example.test`    | Saldo zero e estados vazios                                                   |

Exercite as quatro rotas de navegação, o filtro inclusivo no extrato, a cópia da chave, os links legais e a saída. Para testar o comportamento da PWA, gere o build e execute `npm run test:e2e:pwa`. A sessão é revalidada no próximo acesso ao backend. Uma aba sem atividade pode continuar mostrando a última tela até uma navegação ou retorno de foco.
