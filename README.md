# Bolão Manager

Use Node 24 e npm 11. Na raiz do projeto, execute `npm ci`.

## Demonstração local

Execute `npm run dev:demo`, abra [localhost:5173](http://localhost:5173) e clique em
**Entrar como administrador**. A demonstração roda sem PostgreSQL e usa dados fictícios em memória.
**Reiniciar dados** ou recarregar a página restaura o cenário original. O build de produção exclui
o adaptador demonstrativo.

No iPhone, na mesma rede confiável do Mac, abra o endereço **Network** mostrado pelo Vite.
Se o navegador bloquear a área de transferência, selecione e copie o texto manualmente.

## Aplicação local com PostgreSQL

Use PostgreSQL 17. Em um Mac com Homebrew e PostgreSQL 17 instalado, a opção abaixo usa um cluster
descartável que aceita conexões apenas pelo socket Unix no diretório privado criado pelo `mktemp`.
Use dados fictícios.

```sh
export PATH="/opt/homebrew/opt/postgresql@17/bin:$PATH"
bolao_dir=$(mktemp -d /tmp/bolao-dev.XXXXXX)
initdb -D "$bolao_dir/data" --auth-local=trust --auth-host=scram-sha-256
pg_ctl -D "$bolao_dir/data" -l "$bolao_dir/server.log" -o "-h '' -k $bolao_dir" -w start
createdb -h "$bolao_dir" bolao_dev
export DATABASE_URL="postgresql:///bolao_dev?host=$bolao_dir"
export APP_ORIGIN=http://localhost:5173
npm run db:migrate
export ADMIN_LOGIN=admin-ficticio POOL_NAME='Bolão Fictício'
# No zsh, leia uma senha fictícia sem eco e forneça-a via stdin.
read -rs 'bolao_password?Senha fictícia (12–256 caracteres): '
printf '\n'
printf '%s\n' "$bolao_password" | npm run db:provision
unset bolao_password
npm run dev
```

Abra [localhost:5173](http://localhost:5173) para entrar com o administrador provisionado.
A sessão dura oito horas e pode ser encerrada pelo botão **Sair**. A interface autenticada permite cadastrar participantes, registrar movimentações e gerir jogos fictícios
no PostgreSQL. Para um teste manual, cadastre dois participantes fictícios, registre um recebimento e crie um jogo
pelo dashboard. Reinicie a aplicação com o mesmo cluster e a mesma `DATABASE_URL` para conferir
o extrato e o jogo persistidos. Use a mesma origem configurada em `APP_ORIGIN` no navegador.
Ao terminar, encerre o Vite e rode `pg_ctl -D "$bolao_dir/data" -w stop`.

Mantenha URLs e senhas fora do Git. `MIGRATION_DATABASE_URL` pode apontar para uma conexão direta
com privilégios de migração. Rode `npm run db:migrate` uma vez por ambiente antes de iniciar a
aplicação. Gere migrações novas com `npm run db:generate -- --name=descricao`, revise o SQL e
versione também os metadados em `drizzle/`. Em produção, configure `DATABASE_URL` e
`APP_ORIGIN` com a origem HTTPS pública. Execute o provisionamento por CLI usando a conexão de
administração em `DATABASE_URL`. O limite de login da M1 é por IP e por processo.

## Verificações

A integração exige `TEST_DATABASE_URL` apontando para o banco `postgres` de **outra instância
descartável** em loopback. O usuário precisa de `CREATEDB`. A suíte cria e remove seu próprio
banco de nome aleatório. No GitHub Actions, a instância é um serviço PostgreSQL do runner.

```sh
export PATH="/opt/homebrew/opt/postgresql@17/bin:$PATH"
bolao_test_dir=$(mktemp -d /tmp/bolao-test.XXXXXX)
initdb -D "$bolao_test_dir/data" -U bolao_test --auth=trust
pg_ctl -D "$bolao_test_dir/data" -l "$bolao_test_dir/server.log" \
  -o "-h 127.0.0.1 -p 55437 -k $bolao_test_dir" -w start
export TEST_DATABASE_URL=postgresql://bolao_test@127.0.0.1:55437/postgres
npm run format:check && npm run lint && npm run typecheck
npm test
npx playwright install chromium webkit
npm run test:e2e
npm run test:e2e:real
npm run build
npm audit --omit=dev --audit-level=high
npm audit --audit-level=high
pg_ctl -D "$bolao_test_dir/data" -w stop
```

Os valores são calculados em centavos com inteiros exatos. A API usa inteiros seguros no JSON e
limita cada entrada informada a 100.000.000.000 centavos. Saldos e lançamentos resultantes também
precisam caber no intervalo dos inteiros seguros. Os saldos são derivados dos lançamentos.
