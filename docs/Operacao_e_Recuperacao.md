# Operação e recuperação do Bolão Manager

Manual vigente · Base D.7 de 26/12/2026 · Atualização de 01/01/2027. O proprietário autoriza mudanças, acompanha a janela e decide a retomada. Consulte o [Plano](Plano_Implementacao_MVP.md) para a cronologia e o [Backlog](Backlog_Evolutivo.md) para pendências. Os procedimentos abaixo não certificam o estado remoto atual.

## Ambiente e configuração

O GitHub mantém o código e a CI Quality. No Render, um serviço Docker com Node executa Fastify, entrega a aplicação React compilada pelo Vite e atende a API na mesma origem HTTPS. O servidor usa Drizzle e pg para acessar o PostgreSQL do Neon com TLS verificado. Só o backend envia códigos pela Gmail API. A PWA depende da rede para dados privados. OneDrive e Mac fazem parte da recuperação externa.

- Produção requer `NODE_ENV=production`, `DATABASE_URL` da aplicação e `APP_ORIGIN` com origem HTTPS exata sem caminho ou barra final. Confira `PORT` do host, `HOST` (padrão de produção `0.0.0.0`) e `LOG_LEVEL` opcional. Confira a configuração M9 abaixo. Não habilite demonstração em produção.
- Reserve `MIGRATION_DATABASE_URL` direta para migrations autorizadas em ambiente separado. Confirme destino e privilégios antes da execução, pois a ausência dessa variável pode levar ao uso de `DATABASE_URL`. Não exponha credenciais em variáveis do cliente, comandos, Git, logs ou capturas.
- Consulte a conexão no painel protegido do Neon e a configuração do serviço no Render. A referência OAuth local é o Chaves do macOS, conforme M9.0.2 na raiz privada. Senhas administrativas, fatores de recuperação e frases das cópias exigem custódia independente pelo proprietário. Verifique acesso sem transcrever valores.
- Nos planos gratuitos, preveja suspensão por inatividade, demora na primeira requisição e limites de computação, armazenamento, conexões e compilação. Confira consumo e regiões nos painéis antes da janela. Não conte com o disco do serviço para persistência ou com disponibilidade contínua. Consulte os [limites de recuperação do Neon](#tec01). Gmail compartilha cotas com outros envios. Verifique espaço e sincronização do OneDrive.

## Desenvolvimento e validação

1. No Mac, abra `bolao-manager/` na raiz oficial, sem segredos remotos no ambiente. Use Node 24.13.0 (`nvm use`), npm 11, `npm ci` pelo lockfile e PostgreSQL 17 via Homebrew para persistência. Para o atalho, confira também Python 3, Terminal e os caminhos do inventário externo.
2. Para demonstração em memória, rode `npm run dev:demo`, abra localhost:5173 e entre como administrador. Recarregar reinicia os dados. Para persistência fictícia, rode `npm run local:validation -- up`, abra localhost:5174 e use a senha gerada para admin-ficticio. Teste lançamento, extrato, jogo e PIX. Pare com Ctrl+C e repita para conferir persistência. Use `reset` somente com a instância fictícia parada e descartável.
3. Em Wi-Fi privado, reinicie com `npm run local:validation -- up "http://IP_DO_MAC:5174"`, substituindo o IP nos dois dispositivos. Confira no Safari do iPhone navegação, teclado, filtros e cópia manual quando HTTP limitar a área de transferência. Para códigos fictícios use `npm run local:participant` conforme o [README](../README.md). HTTP local não valida instalação e atualização da PWA em HTTPS.
4. Siga o [roteiro de verificações](../README.md#verificações). Use `TEST_DATABASE_URL` no banco postgres de outra instância descartável em loopback com CREATEDB. Execute `npm run format:check`, `npm run lint`, `npm run typecheck`, `npm test` (unitários e integração), `npx playwright install chromium webkit`, `npm run test:e2e` e `npm run test:e2e:real` (API local). Complete com `VITE_DEMO=1 npm run build`, `npm run test:production`, `npm run test:e2e:pwa`, `npm exec drizzle-kit check` e as duas auditorias npm do README. Encerre a instância mesmo em falha. Registre desvios e acompanhe TEC09.
5. Trabalhe em branch a partir da base conferida. Revise `git status -sb`, arquivos novos, `git diff`, `git diff --check` e `git diff --cached` após selecionar arquivos. Com autorização, faça commit coeso, envie a branch, abra PR com testes, riscos e reversão. Revise Quality no PR e após integração na main. Testes locais não autorizam publicação.

## Publicação manual no Render

1. Registre responsável, horário e fuso, autorização, SHA completo da main candidata e Quality verde desse SHA. Identifique no Render a revisão em execução, artefato anterior disponível e configuração a recompor. A [publicação da TEC04](Plano_Implementacao_MVP.md#tec04) colocou `e80002f93650903be9cf45bc1812c31c5cf11393` em produção. A referência para rollback é `eb48ce5ede89c02c94da64207ff6b5fd03d984d9`. Confira no painel a retenção do artefato e a [política de origem](#origem-das-requisições-e-reversão-da-tec04). Mantenha **Auto-Deploy desativado**.
2. Compare journal, SQL e migrations aplicadas. Ensaie em cópia isolada a versão nova e a de rollback contra o schema resultante. Registre também a compatibilidade durante a transição. Se houver risco de escrita incompatível, alteração de dados ou schema, abra manutenção, suspenda escritas, confirme o corte e execute o [backup](#backup-operacional). Para publicação sem impacto em dados, registre a justificativa se dispensar nova captura.
3. Para migrations pendentes, execute apenas o conjunto revisado na ordem do journal, no checkout aprovado com dependências de desenvolvimento, usando `npm run db:migrate` com conexão direta protegida. Confira versões, constraints, contagens e conciliação antes de avançar. Em falha, mantenha a janela, confira o que foi efetivado e interrompa repetições automáticas.
4. Confira ambiente, instalação pelo lockfile, build com `npm run build` e início com `npm start`. No serviço correto, escolha publicação manual do commit específico, confira o SHA e acompanhe build, inicialização, memória, conexões e erros sanitizados. Pare diante de revisão inesperada.
5. Exija HTTP 200 e `{"status":"ok"}` em `GET /api/health`. A rota confirma resposta do Fastify. Não consulta o banco nem testa migrations, login, e-mail ou saldos. Confira separadamente login administrativo, dashboard, cinco indicadores, participantes, jogos, extratos, logout e páginas /privacidade e /termos. Com conta e envio autorizados, valide código, isolamento e saída do participante.
6. Em HTTPS no Mac e iPhone, abra pelo navegador e ícone instalado, confira atualização após reabertura, versão esperada, abertura offline sem dados privados, ausência da API no Cache Storage e retomada online. Verifique logout sem reapresentação de dados. Não crie movimentações fictícias em produção.
7. Se houver divergência, siga a contingência. Para encerrar, registre SHA efetivo e anterior, CI, migrations, referência da cópia, resultados, horários, incidentes e pendências em evidência privada sanitizada. Obtenha aceite do proprietário, libere escritas, acompanhe as primeiras consultas e registre o encerramento.

## Área dos participantes em operação (M9)

M9 implantada, com piloto e encerramento registrados no Plano. Em Participantes, confirme a identidade e o endereço com o titular antes de editar. Verifique unicidade no bolão, inclusive entre inativos, ignorando espaços externos e caixa ASCII. Confira a prévia e o detalhe após salvar. Ativo com e-mail fica habilitado automaticamente, ativo sem e-mail não habilitado e inativo bloqueado. A habilitação do serviço alcança todos os elegíveis do bolão.

Solicite o código no login e use uma única vez em até cinco minutos (seis dígitos). A resposta uniforme não confirma cadastro nem entrega. A sessão individual dura 30 dias sem renovação, com elegibilidade revista a cada uso. Sair encerra a sessão daquele dispositivo. Consulte último acesso e sessões válidas. Para invalidar sessões e códigos pendentes, use revogação administrativa e confirme no histórico. Alterar ou remover o endereço ou inativar também invalida o acesso. Revogar não impede nova entrada de quem continuar elegível.

### Configuração e limites do backend

Configure as variáveis exclusivamente no backend autorizado. A falta ou invalidez dos parâmetros obrigatórios de acesso individual mantém essa autenticação indisponível e preserva o login administrativo. As opções de confiança são independentes e têm o tratamento descrito abaixo.

| Variável                                                        | Finalidade                                                                                                                                                                                      |
| --------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `PARTICIPANT_AUTH_ENABLED`                                      | Use `1` somente após validação e autorização. O padrão é desabilitado.                                                                                                                          |
| `PARTICIPANT_AUTH_POOL_ID`                                      | UUID do bolão que a entrada pública atende.                                                                                                                                                     |
| `PARTICIPANT_AUTH_SECRET`                                       | Segredo aleatório exclusivo com 32 bytes em hexadecimal, gerado com `openssl rand -hex 32`. A rotação invalida códigos pendentes e reinicia os orçamentos, mas não invalida sessões existentes. |
| `GMAIL_CLIENT_ID`, `GMAIL_CLIENT_SECRET`, `GMAIL_REFRESH_TOKEN` | Credenciais OAuth mantidas no backend. Autorize exclusivamente o escopo `https://www.googleapis.com/auth/gmail.send`.                                                                           |
| `GMAIL_FROM`                                                    | Endereço autorizado do remetente Controle de Bolão.                                                                                                                                             |
| `RENDER_TRUST_CF_CONNECTING_IP`                                 | Ativa em produção com `1`. Ausente ou `0` desliga o modo Render.                                                                                                                                |
| `TRUSTED_PROXIES`                                               | Ausente no Render. Lista alternativa de endereços ou CIDRs confiáveis para os dois fluxos.                                                                                                      |
| `PARTICIPANT_AUTH_TRUSTED_PROXIES`                              | Ausente no Render. Lista legada que, sozinha, vale apenas para participantes.                                                                                                                   |

Confira remetente, concessão, escopo e URLs públicas no cadastro OAuth. Transfira credenciais diretamente para campos protegidos, sem registrar valores.

Valores padrão por janela de 60 minutos a partir da primeira ocorrência, inclusive para endereços desconhecidos. Cada limite é configurável de 1 a 10.000.

| Grupo       | Por e-mail                                | Por IP                                  | Global                                       |
| ----------- | ----------------------------------------- | --------------------------------------- | -------------------------------------------- |
| Emissão     | `PARTICIPANT_AUTH_LIMIT_SEND_EMAIL` (4)   | `PARTICIPANT_AUTH_LIMIT_SEND_IP` (20)   | `PARTICIPANT_AUTH_LIMIT_SEND_GLOBAL` (120)   |
| Verificação | `PARTICIPANT_AUTH_LIMIT_VERIFY_EMAIL` (5) | `PARTICIPANT_AUTH_LIMIT_VERIFY_IP` (60) | `PARTICIPANT_AUTH_LIMIT_VERIFY_GLOBAL` (360) |

A emissão também tem teto global de 200 solicitações admitidas por janela de 24 horas, ajustável com `PARTICIPANT_AUTH_LIMIT_SEND_DAILY`. O orçamento diário inclui endereços desconhecidos e limita o número de tentativas de envio atribuíveis à autenticação. Os limites por IP e e-mail continuam aplicáveis.

Os limites acima complementam as cinco tentativas por código e os 60 segundos entre emissões para o mesmo endereço. O backend limpa contadores vencidos a cada 15 minutos e elimina códigos e sessões sete dias após o vencimento. O último acesso permanece associado ao cadastro. Uma revogação administrativa é registrada no histórico do bolão.

Em caso de falhas de envio, confira o diagnóstico sanitizado de autorização, quota ou indisponibilidade. Se o Refresh Token tiver sido revogado, repita o procedimento OAuth autorizado antes de substituí-lo. Um timeout pode ocorrer após o aceite do Google. A aplicação aguarda nova solicitação explícita e respeita os limites de emissão. Cada processo aceita até oito envios simultâneos. Em caso de saturação, registra o diagnóstico sem identificar o destinatário. O ensaio automatizado usa remetente simulado e não solicita envio real.

### Origem das requisições e reversão da TEC04

A política ativa pressupõe Web Service Free, domínio padrão `onrender.com`, ingresso público pelo Cloudflare e ausência de ingresso privado. Antes de mudar plano, domínio, proxy ou rede, desative a confiança e reavalie essas garantias. Restrinja o modo Render a esse cenário. Mantenha as duas listas ausentes. Uma lista preenchida em conjunto com o modo Render ativo, listas conflitantes ou configuração inválida fazem ambos os fluxos usarem o endereço imediato e geram aviso sem valores. Se a lista compartilhada estiver explicitamente vazia e a legada preenchida, também há conflito.

1. **Desativação independente.** Com autorização, confira o SHA Live, Auto-Deploy desligado, listas ausentes e ausência de publicação concorrente. Defina `RENDER_TRUST_CF_CONNECTING_IP=0` ou remova a chave. Use [Save and deploy](https://render.com/docs/configure-environment-variables) para reaplicar o build existente. A conexão imediata volta a identificar os clientes e pode concentrar cotas. Para reativar após reavaliação e autorização, use `1` pelo mesmo procedimento.
2. **Verificação.** Confirme o mesmo SHA Live, ausência de conflitos e HTTP 200 em `/api/health`. A rota dispensa o cabeçalho e não consome cotas. Verifique acessos legítimos em redes distintas, sem registrar IPs ou esgotar limites. A saúde e os acessos não comprovam diretamente a separação das chaves.
3. **Rollback do código.** Se necessário e autorizado, selecione o evento de `eb48ce5` após conferir o SHA completo acima. Se o artefato expirou, publique manualmente esse SHA específico. Confira e recomponha a configuração salva, inclusive a remoção ou desativação da chave, pois o [rollback do Render](https://render.com/docs/rollbacks) não sobrescreve permanentemente as variáveis salvas. Reconfirme saúde, SHA e Auto-Deploy desligado. A TEC04 não exige reversão de schema.

**Histórico da TEC15.** Na publicação de 29/12/2026, a referência anterior era `651320cf2d6f444dfc43503f85923d4985a912bb`. O ensaio isolado confirmou leitura e escrita pela versão anterior sem alterar o schema. Essa versão ignora a nova evidência e grava auditoria parcial. Ao retomar a TEC15, preservar esses eventos como parciais, sem preenchimento retroativo.

### Desativação emergencial do acesso individual

Com autorização, definir `PARTICIPANT_AUTH_ENABLED=0` e aplicar com **Save and deploy** no build existente. Confirmar o SHA esperado, `enabled: false` em `/api/participant/session`, a indisponibilidade da área individual e o acesso administrativo. Se o incidente exigir revogação, verificar separadamente a invalidação das sessões e códigos antes de reativar.

Não presuma revogação persistente pela flag. **Investigação pendente** sobre sessões e códigos anteriores após desligamento e reativação. Se houver risco, mantenha o acesso suspenso até comprovar a invalidação dos afetados. Para retomar, corrija a causa, confira bolão, remetente, limites e elegíveis, obtenha autorização, aplique a flag em 1 no SHA conferido e acompanhe um acesso consentido. Verifique isolamento, logout e revogação. Se falhar, desabilite novamente.

## Backup operacional

O proprietário executa e confere os backups. O cumprimento do **RPO de até 24 horas** depende da execução manual. Faça um backup ao encerrar cada dia com movimentação e antes de mudanças de schema ou operações destrutivas. Se houver operações contínuas, mantenha o intervalo entre cópias em até 24 horas.

O **RTO de até quatro horas** inclui obter a cópia, restaurar o banco, reconfigurar o acesso e validar o serviço. O tempo integral de recuperação ainda não foi medido. A TEC06 permanece pendente. Cronometre o processo completo periodicamente e após mudanças relevantes.

Antes de abrir o atalho, confirme a revisão publicada, o checkout, as migrations e a compatibilidade da ferramenta. Registre os indicadores no mesmo corte, sem movimentações concorrentes, em controle privado.

1. Na Mesa do MacBook, abra `Backup Bolão.command` com dois cliques. O atalho executa o modo `backup` do utilitário M6.1 com PostgreSQL 17, fora do Git. O modo `backup-base-real` é específico da posição inicial da M6.7.
2. No Neon, selecione a branch e o banco esperados e copie a conexão direta com pooling desativado. Informe a URL e confirme a frase-senha nos campos ocultos do Terminal. A captura e o dump usam o mesmo snapshot e TLS verificado. O utilitário criptografa o dump completo com AES-256-GCM antes da gravação. Quando solicitado, informe o login e a senha administrativos para validar a restauração local.
3. Aguarde a mensagem de sucesso. O atalho preserva o arquivo `.m61` e seu registro `.m61.verificacao.json` em `~/Backups/Bolao Manager`. Após a validação, copia somente o par da execução atual para `OneDrive-Pessoal/Backups/Bolao Manager` e confere o SHA-256 de ambos.
4. Confirme a presença dos dois arquivos na interface web do OneDrive pessoal. A gravação na pasta local não comprova a sincronização na nuvem.
5. Mantenha a pasta privada e guarde a frase-senha separadamente. Conserve as sete últimas cópias diárias e quatro cópias semanais validadas, além das referências de migrações. Revise mensalmente o acesso aos arquivos, à frase-senha e às instruções.
6. Para comprovar a cópia remota, baixe ambos pela web em pasta privada separada, compare os dois SHA-256 com os originais e o arquivo cifrado com `encryptedSha256` do relatório. Valide o par baixado pelo roteiro isolado abaixo. Registre separadamente captura, verificação local, sincronização e teste independente. Se faltar relatório ou houver diferença, preserve a geração anterior, investigue e não declare sucesso.

### Aceite da TEC12

**TEC12 e AUD-01 encerradas em 26/12/2026.** O proprietário aprovou implementação, sete cenários com nove restaurações fictícias e validação operacional. O M6.1 e a orquestração Python foram adequados sem alterar o lançador Backup Bolão, o formato, AES-256-GCM, scrypt ou os controles de integridade. A captura real utilizou TLS 1.3 e oito migrations. Com VP positivo, os cinco indicadores coincidiram com a aplicação. O par baixado pela web teve os hashes conferidos e a restauração descartável com autenticação local foi aprovada. A suspensão administrativa terminou. O ensaio não mede a retomada integral da TEC06.

Confira o bloco `financial` do novo relatório. A regra e a estrutura devem corresponder ao journal. Compare por bolão SB, FA, SC, VP quando aplicável e D em centavos com o corte e confira `sourceMatchesRestore`. O SHA do checkout identifica o HEAD local. Confirme a revisão publicada separadamente no Render. O JSON contém agregados financeiros em claro. Restrinja ambos os arquivos ao proprietário (0600), inclusive após download, em pasta privada (0700). Não envie relatórios, saídas com valores ou dados de acesso ao Git.

**Rollback das ferramentas.** Suspenda execuções. Confira os hashes das versões anterior e validada na pasta privada TEC12. Preserve mudanças posteriores e, com autorização, reponha em conjunto M6.1 e Python, confira hashes e ensaie com dados fictícios. O lançador permanece igual. A versão anterior volta a omitir VP e não reconhece os novos resumos pós-0007. Preserve a versão validada para essas gerações. Consulte TEC12/LEIA-ME.md na raiz externa. Não altere o banco durante essa reversão.

### Compatibilidade da captura (AUD-04)

Registre em controle privado data e fuso, SHA da aplicação publicada e do checkout de validação, versão ou SHA-256 do M6.1, versões do PostgreSQL de origem e ferramentas, journal com datas e hashes dos SQL, formato lógico cifrado `.m61` (assinatura `BOLAO-M61-GCM1`) e hashes do par. O relatório não reúne todos esses dados. Recupere lacunas pelos registros de publicação e captura ou marque como desconhecidas.

- As sequências conhecidas de 0000 até 0004, 0005 ou 0006 usam D = SB − FA − SC. Antes da 0007, não exija `games.forecast_cents`. A TEC03 de 22/12 tinha sete migrations. Confira os indicadores então existentes sem inventar VP histórico.
- A 0007 introduziu o campo com padrão zero. Com 0007, confira D = SB − FA − SC − VP. Some somente previsões dos jogos em andamento mesmo após o corte da FUN13. Preserve as previsões dos demais estados sem somá-las. Para resumos antigos sem VP nessa estrutura, o utilitário confere o resumo original e os hashes dos registros e recalcula VP e D na restauração. Uma captura entre migration e deploy pode ter schema novo e aplicação anterior. Identifique os dois independentemente da data.
- Em pasta privada nova, fora da árvore de trabalho, faça clone independente com `git clone --no-local "/caminho/do/repositorio" bolao-manager` e use `git -C bolao-manager switch --detach SHA_CONFIRMADO` somente no clone. Confira o SHA completo e rode `npm ci` dentro dele. Coloque a versão verificada de `m6-1.mjs` ao lado da pasta clonada. O script resolve código e journal relativamente a si. Não troque a branch principal nem use o atalho para esse ensaio.
- Compare o diário com as migrations da captura. O M6.1 confere hashes, datas e estrutura na captura e na restauração. Antes de migrations futuras valide a compatibilidade do M6.1 e do Python em ensaio isolado. Em dúvida ou falha, pare e identifique outra combinação documentada. Não edite hashes, ignore verificações ou migre o original para forçar compatibilidade.

### TEC01

**Consulta autenticada em 01/01/2027, por volta das 22h34, horário de Brasília (UTC−3).** O projeto `bolao-manager` estava no plano Free, com uma branch padrão (`production`), um banco e uma instância de computação suspensa, configurada de 0,25 a 2 CU. O painel indicava recuperação desde 16h34min42s do mesmo dia. A retenção configurada de seis horas corresponde ao máximo gratuito. O limite de 1 GB de alterações por projeto pode encurtar o histórico disponível. A suspensão preservava o acesso ao histórico na consulta. Para planejamento, conte horas corridas, sem presumir extensão por inatividade.

**Capacidade observada e limites publicados.** O painel indicava 33,5 MB de armazenamento (1 GB por projeto), 105,52 kB de histórico (1 GB), uma das dez branches e nenhum snapshot. O consumo de 0,05 CU-h das 100 CU-h mensais e de 901,76 kB dos 5 GB mensais de transferência foi consultado no início do período. Esses valores não representam um mês completo. Confira as cotas antes de recuperar, pois o esgotamento pode impedir escritas ou suspender o serviço. Ver [planos](https://neon.com/docs/introduction/plans) e [janela de histórico](https://neon.com/docs/postgres/backup-restore/history-window).

- **Dados e tabelas.** O [PITR](https://neon.com/docs/postgres/backup-restore/branch-restore) permite voltar a um instante anterior ao dano. Uma [branch histórica](https://neon.com/docs/introduction/branching) permite comparar registros e identificar movimentações legítimas posteriores antes de decidir qualquer correção. O Free oferece [um snapshot manual](https://neon.com/docs/guides/backup-restore), sem agendamento gratuito.
- **Exclusões.** A exclusão individual de uma [branch](https://neon.com/docs/manage/branches) é permanente. Um administrador pode recuperar um [projeto elegível](https://neon.com/docs/manage/projects) em até sete dias após a exclusão, prazo independente do PITR. Branches expiradas nesse intervalo podem ficar de fora e integrações podem exigir reconfiguração. Não há garantia identificada para perda definitiva da conta.
- **Proteção independente.** Manter as gerações criptografadas da TEC03 no OneDrive e a frase de recuperação sob custódia separada. Falha na rotina manual, sincronização incompleta, perda da frase e descoberta tardia de corrupção podem inviabilizar a cópia mais recente. A meta de RPO de até 24 horas depende de capturas íntegras e disponíveis. O aceite anterior da cópia não comprova o RPO atual nem o RTO integral de até quatro horas.

**Aceite em 01/01/2027 (Brasília).** A TEC01 confirmou a configuração sem ensaiar restauração nativa. Não foram necessárias intervenções ou contratações. Para a futura TEC06 (AUD-08 parcial), simular perda do acesso ao Neon em ambiente limpo, isolado e descartável, sem custo e sem conexão com produção. Usar o par baixado do OneDrive, PostgreSQL 17 persistente durante o ensaio e a versão compatível da aplicação. Medir a defasagem da captura e cronometrar desde o incidente simulado até a retomada validada, incluindo integridade financeira, login, leitura, escrita e persistência após reinício. Discriminar etapas externas não exercitadas, como republicação, antes de avaliar o RTO.

## Recuperação

### Ensaio isolado

1. Baixe o par de arquivos pela interface web do OneDrive para uma pasta separada dos originais. Preserve os arquivos e compare o SHA-256 do `.m61` com o campo `encryptedSha256` do registro baixado. Interrompa se houver divergência. Use o modo `restaurar` do M6.1 com PostgreSQL 17 e um destino local descartável. Informe a frase-senha e as credenciais administrativas da época da cópia nos campos ocultos.
2. A restauração local usa banco vazio, socket Unix privado e transação única. Compare schema, migrations, restrições, triggers, registros, saldos e indicadores aplicáveis com o snapshot. Confirme login e leitura pela aplicação local. Encerre a instância e descarte a cópia de trabalho.

Na pasta privada que contém o script e o clone compatível, com Node selecionado, use somente sobre cópia de trabalho autorizada:

```sh
node --import ./bolao-manager/node_modules/tsx/dist/loader.mjs ./m6-1.mjs restaurar "/caminho/privado/bolao-DATA.m61"
```

O modo autentica a cifra e usa pg_restore em transação única sem reinstalar donos e privilégios. O cluster temporário é descartado. **Não promove um banco persistente.**

### Recuperação integral desde ambiente limpo (AUD-08)

1. Inicie o cronômetro no incidente. Registre último funcionamento, corte e impacto. Bloqueie escritas, preserve o estado mais recente inclusive se danificado, logs e comprovantes posteriores. Não substitua a origem.
2. Em computador confiável limpo, restabeleça acesso independente às contas, segundo fator, Chaves ou novas concessões. Se perdeu o Mac, revogue acessos do equipamento. Recupere o projeto do GitHub e ativos privados pela salvaguarda verificada do inventário. Identifique diferenças posteriores à C.1 e interrompa se faltar componente essencial.
3. Reinstale o ambiente descrito acima, confirme binários e caminhos. Obtenha do OneDrive o par íntegro mais recente anterior ao dano, confira hashes e compatibilidade, faça o ensaio isolado e registre o intervalo descoberto. Se falhar, preserve evidências e avalie outra geração.
4. Prepare destino persistente novo e restrito, com papéis, privilégios, extensões, TLS e configurações externas recompostos. Se disponível, avalie recuperação nativa em destino separado para reduzir a lacuna. Para usar o dump M6.1, exija procedimento específico autorizado e ensaiado de decifragem autenticada e importação transacional em banco vazio. O modo acima não oferece essa transferência. Sem caminho validado, mantenha a contingência e não improvise escrita em produção.
5. Confira schema original, vínculos, restrições, funções, gatilhos, registros e conciliação do corte. Ensaie migrations posteriores antes de aplicá-las no destino. Reconstrua movimentações posteriores com o proprietário usando registros preservados e comprovantes em ordem, verificando identificadores, duplicidades, estornos e saldos. Documente perdas ou diferenças sem solução e exija decisão explícita antes de prosseguir.
6. Revalide os cinco indicadores atuais, extratos e auditoria. Invalide sessões administrativas, sessões individuais e códigos restaurados antes da exposição. Reconfigure segredos e conexão com acesso restrito, valide a revisão compatível e mantenha o destino anterior preservado. Autorize a troca somente após aceite dos dados.
7. Repita os testes de publicação e M9, reabra escritas sob acompanhamento e registre horário de disponibilidade validada, intervalo efetivamente perdido e duração total. Se falhar, congele novamente e preserve também as novas escritas antes de decidir retorno. Compare com RPO e RTO. **TEC06 aberta** até medição integral.

## Contingências

| Evento                              | Ação e condição de retomada                                                                                                                                                                                                                                                     |
| ----------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Publicação falhou                   | Confira o SHA ainda ativo. Reimplante manualmente o artefato anterior somente se compatível com banco e ambiente atuais. Rollback da aplicação não desfaz migrations. Repita validações e registre a decisão.                                                                   |
| Render indisponível                 | Verifique estado do provedor, eventos, inicialização e capacidade. Diferencie despertar de falha persistente. Suspenda tentativas de escrita e confira operações incertas pelo histórico após recuperação.                                                                      |
| Neon indisponível                   | Confira serviço, branch, conexão, TLS, cotas e saturação. Evite repetição de operações. Após retorno valide leitura autenticada e conciliação. Indisponibilidade isolada não justifica restauração.                                                                             |
| Login administrativo                | Confira origem HTTPS, cookies, expiração de oito horas e limite de cinco tentativas por IP em 60 segundos. Aguarde a janela. Se persistir, verifique conexão e vínculo. Exija recuperação autorizada da conta com identidade confirmada, sem repetir o provisionamento inicial. |
| Login individual                    | Confira flag, bolão, cadastro, último acesso, validade do código e limites compartilhados. Aguarde a janela e teste com titular autorizado. Não peça o código ao participante.                                                                                                  |
| Gmail API                           | Confira diagnóstico sanitizado, cota, remetente, concessão e escopo. Reautorize se necessário, atualize segredos no backend e valide entrega consentida. Mantenha administração independente.                                                                                   |
| Credencial comprometida             | Isole o acesso, preserve evidências restritas, revogue concessões, rotacione credenciais afetadas no provedor e consumidores, invalide sessões e códigos separadamente e confirme rejeição do acesso antigo. Avalie exposição das cópias existentes.                            |
| Corrupção, perda de dados ou do Mac | Siga o roteiro integral. Se apenas o computador foi perdido, reconstrua ferramentas e acessos, confira a base remota íntegra e dispense substituição do banco.                                                                                                                  |

## Arquivo histórico sem vigência operacional

A carga M6.5 (AUD-22), limpeza fictícia M6.3, provisionamento inicial M6.4, posição M6.7, correções da carga, intervenção 3100, scripts de migrations e validações M9.5 e ensaios FUN16 foram específicos dos respectivos cortes. Não reutilize sem revisão, ensaio próprio e autorização. Os roteiros antigos de publicação M9 e UX foram substituídos pela publicação manual acima. A [versão anterior do manual](https://github.com/MateusLauriano/bolao-manager/blob/9613092/docs/Operacao_e_Recuperacao.md) preserva o detalhe histórico, também disponível por `git show 9613092:docs/Operacao_e_Recuperacao.md`.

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

### Aceite da TEC03

O administrador aprovou a TEC03 em 22/12/2026. O backup real foi gerado pelo atalho às 21h09 (horário de Brasília) desse dia. Após confirmar a sincronização, o administrador baixou os dois arquivos pela interface web do OneDrive pessoal. A validação final utilizou exclusivamente esse par baixado em Downloads.

O M6.1 confirmou o SHA-256 e a autenticação criptográfica AES-256-GCM. A restauração isolada conferiu a estrutura (21 tabelas, 76 restrições, 12 triggers e duas funções), as sete migrations e os registros financeiros, incluindo 100 operações. A conciliação confirmou os 39 saldos individuais, o saldo bancário, o saldo dos participantes, a fatura em aberto e a diferença. A autenticação administrativa e as consultas pela API local foram aprovadas.

Nenhuma divergência foi identificada. O ambiente temporário foi descartado e os arquivos foram preservados. Não houve alteração na base de produção nem na infraestrutura. O custo adicional foi zero.

## M9.1 — Migração da unicidade de e-mail

Registro histórico da 0005 já aplicada. A pré-verificação agrupou endereços normalizados por bolão, com interrupção prevista para conflitos e correção administrativa auditada. O índice voltou a verificar unicidade na transação. A 0006 acrescentou as estruturas de autenticação. A implantação M9.5 e o piloto já ocorreram. Consulte a versão anterior para o SQL específico e o Plano para os aceites.
