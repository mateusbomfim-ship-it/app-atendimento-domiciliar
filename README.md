# TeraLar

SaaS para terapeutas autonomos que atendem em domicilio: avaliacao com
objetivos terapeuticos por prazo, registro de sessoes, relatorio de sessao e
extrato mensal em PDF para a familia, e indicadores de gestao.

O sistema armazena dado de saude — dado pessoal sensivel pela LGPD (Art. 11).
As regras de seguranca estao no `claude.md` e nao sao opcionais.

## Subir o ambiente local

```bash
cp .env.example .env      # veja abaixo o que preencher
docker compose up -d      # Postgres 17 na 5433 + Adminer na 8080
npm install
npm run migracao:subir    # cria as tabelas
npm run dev               # http://localhost:3000
```

### O que preencher no .env

| Variavel | Valor |
| --- | --- |
| `POSTGRES_USER` / `POSTGRES_DB` | qualquer nome, ex. `terapeuta` / `atendimento` |
| `POSTGRES_PASSWORD` | so letras e numeros — caractere especial precisa de percent-encoding na URL |
| `DATABASE_URL` | `postgres://USUARIO:SENHA@localhost:5433/BANCO?sslmode=disable` |
| `SESSAO_SECRET` | `openssl rand -base64 32` |
| `ARMAZENAMENTO` | `disco` |
| `DIRETORIO_ARQUIVOS` | `./arquivos` |
| `APP_URL` | `http://localhost:3000` |

`GOOGLE_*` e `S3_*` podem ficar em branco: sem `GOOGLE_*` o botao de entrar com
Google nao funciona, mas o login por e-mail sim; as variaveis do S3 so sao
lidas quando `ARMAZENAMENTO=s3`.

## Usar o sistema

1. Abra http://localhost:3000 e clique em **Criar conta** (nome, registro do
   conselho, especialidade, e-mail, senha de 10+ caracteres). O cadastro ja
   deixa voce logado.
2. **Pacientes → Novo**. O checkbox de consentimento e obrigatorio; o valor da
   sessao e opcional.
3. Na tela do paciente, **Iniciar avaliacao** e preencha as quatro secoes.
4. Ainda na avaliacao, crie ate 8 objetivos ativos, cada um com prazo curto
   (1 a 3 meses), medio (3 a 6) ou longo (6 a 12), e **Conclua**. Depois de
   concluida, o objetivo so muda de status; para criar ou editar, reabra a
   avaliacao.
5. Volte para o inicio e toque em **Nova sessao**. Sessao finalizada pode ser
   corrigida pelo botao **Editar** (data, textos, fotos e valor).
6. A aba **Gestao** mostra atendimentos, receita, carteira e produtividade por
   periodo, com a comparacao do mes atual com o anterior e exportacao em PDF
   e CSV.
7. Em **Gestao → Extrato para a familia**, escolha o paciente e o mes: sai um
   PDF com as datas atendidas, o valor de cada sessao e o total, para
   compartilhar pelo WhatsApp. Sessao sem valor gera aviso na tela, com link
   para corrigir antes de enviar.

### Fotos exigem consentimento de imagem

O botao de foto so aparece se o paciente autorizou o uso de imagem: marque
**Uso de imagem** no cadastro ou em **Editar paciente**.

## Testar no celular

O ponto do registro de sessao e o uso com uma mao, de pe. Para abrir no
telefone, deixe os dois na mesma rede Wi-Fi e use o IP da maquina:

```bash
npm run dev
# procure a linha "Network:" na saida
```

No celular, acesse `http://SEU_IP:3000`. O cookie de sessao funciona em HTTP
porque `secure` so e ligado em producao.

Se nao abrir, o Firewall do Windows esta bloqueando a porta 3000 — libere o
Node.js para redes privadas.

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
src/lib/          utilidades: sessao, validacao, imagem, armazenamento
scripts/          rotinas de linha de comando
db/migrations/    arquivos .sql puros
db/schema.sql     retrato do schema, gerado pelo dbmate
arquivos/         fotos e assinaturas em desenvolvimento (fora do git)
```

## Armazenamento de imagem

Foto e assinatura nunca ficam em `/public`. Em desenvolvimento vao para
`DIRETORIO_ARQUIVOS`; em producao, para um bucket S3-compativel
(`ARMAZENAMENTO=s3`). A unica saida e `/app/arquivo/[id]`, que confere a sessao
e a posse antes de responder — qualquer falha vira 404, nunca 403.

Toda imagem recebida e reprocessada com sharp: o EXIF morre no caminho, e o GPS
que a camera do celular embute nao chega ao disco.

## Testes

```bash
npm run teste             # roda tudo
npm run teste:observar    # modo interativo
```

Os testes falam com o **Postgres de desenvolvimento**, criando contas
descartaveis com e-mail aleatorio e apagando tudo no fim. Nao ha banco de teste
separado ainda.

## Publicar no servidor compartilhado

Quando o servidor ja tem um nginx nas portas 80/443 (outro sistema hospedado),
o Caddy fica desligado e o nginx repassa para o app em `127.0.0.1:3100`. O
ambiente de teste (`teste.teralar.cloud`) roda assim, com banco e fotos em
volumes proprios (`teralar-teste_*`). **So dados ficticios** nele.

```bash
# .env: secao de producao do .env.example, com DOMINIO=teste.teralar.cloud
docker compose -f docker-compose.producao.yml -f docker-compose.nginx.yml up -d --build
docker compose -f docker-compose.producao.yml -f docker-compose.nginx.yml --profile ferramentas run --rm dbmate up
```

O site do nginx e os comandos do certbot estao em
`deploy/nginx/teste.teralar.cloud.conf`. Em servidor exclusivo, use so o
`docker-compose.producao.yml`, com o Caddy.

## Comandos

| Comando                          | O que faz                                 |
| -------------------------------- | ----------------------------------------- |
| `npm run dev`                    | servidor de desenvolvimento               |
| `npm run build`                  | build de producao                         |
| `npm run lint`                   | ESLint                                    |
| `npm run teste`                  | suite de testes                           |
| `npm run arquivos:orfaos`        | lista arquivos no storage sem linha no banco |
| `npm run arquivos:orfaos -- --apagar` | remove os orfaos encontrados         |
| `docker compose up -d`           | sobe banco e Adminer                      |
| `docker compose down`            | para os containers (mantem o volume)      |
| `docker compose down -v`         | para e **apaga os dados do banco**        |
