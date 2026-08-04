# Acompanhamento Terapeutico Domiciliar

SaaS para terapeutas autonomos que atendem em domicilio: registro de sessoes
vinculadas a objetivos terapeuticos mensuraveis.

O sistema armazena dado de saude — dado pessoal sensivel pela LGPD (Art. 11).
As regras de seguranca estao no `claude.md` e nao sao opcionais.

## Subir o ambiente local

```bash
cp .env.example .env      # preencha POSTGRES_*, DATABASE_URL e SESSAO_SECRET
docker compose up -d      # Postgres 17 na 5433 + Adminer na 8080
npm install
npm run migracao:subir    # cria as tabelas
npm run dev               # http://localhost:3000
```

### Por que a porta 5433

O container publica no host em `5433`, nao em `5432`. Instalacao nativa do
Postgres no Windows costuma ocupar a `5432`, e o conflito e traicoeiro: o
Adminer e o dbmate falam com `banco:5432` pela rede do Docker e funcionam
normalmente, enquanto so a aplicacao falha com `28P01 password authentication
failed` — contra outro servidor, nao contra o nosso.

Ajuste com `PORTA_BANCO_HOST` no `.env` se precisar.

## Migrations

Arquivos `.sql` puros em `db/migrations/`, rodados pelo dbmate em container
(nada para instalar na maquina). O servico fica atras do profile `ferramentas`,
entao nao sobe no `docker compose up -d`.

```bash
npm run migracao:nova -- nome_da_migration
npm run migracao:subir
npm run migracao:voltar
npm run migracao:status
```

`db/schema.sql` e gerado automaticamente pelo dbmate a cada migration e vai
versionado — serve como retrato do schema atual.

## Inspecionar o banco

Abra http://localhost:8080. No formulario do Adminer:

| Campo    | Valor                           |
| -------- | ------------------------------- |
| Sistema  | PostgreSQL                      |
| Servidor | `banco`                         |
| Usuario  | o `POSTGRES_USER` do `.env`     |
| Senha    | a `POSTGRES_PASSWORD` do `.env` |
| Base     | o `POSTGRES_DB` do `.env`       |

O servidor e `banco` (nome do servico no compose), nao `localhost` — o Adminer
roda dentro da rede do Docker.

## Estrutura

```
src/app/          rotas e telas (App Router)
src/dados/        acesso ao banco — unico lugar que fala com o Postgres
src/lib/          utilidades: sessao, validacao, erros
db/migrations/    arquivos .sql puros
db/schema.sql     retrato do schema, gerado pelo dbmate
```

## Comandos

| Comando                  | O que faz                            |
| ------------------------ | ------------------------------------ |
| `npm run dev`            | servidor de desenvolvimento          |
| `npm run build`          | build de producao                    |
| `npm run lint`           | ESLint                               |
| `docker compose up -d`   | sobe banco e Adminer                 |
| `docker compose down`    | para os containers (mantem o volume) |
| `docker compose down -v` | para e **apaga os dados do banco**   |
