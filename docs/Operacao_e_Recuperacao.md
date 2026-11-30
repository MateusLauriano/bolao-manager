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
