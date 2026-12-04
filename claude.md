# Projeto: Sistema de acompanhamento terapêutico domiciliar

## Contexto

SaaS para terapeutas autônomos (principalmente Terapia Ocupacional) que atendem

em domicílio. O profissional registra cada sessão vinculada a objetivos

terapêuticos mensuráveis. Depois, gera relatórios em PDF para a família e para

convênios.

**O sistema armazena dado de saúde — dado pessoal sensível pela LGPD (Art. 11).**

Segurança e isolamento entre profissionais não são opcionais.

## Stack (não substituir sem me perguntar)

- Next.js (App Router) + TypeScript

- PostgreSQL 17 em Docker

- Acesso a dados: biblioteca `pg` com SQL escrito à mão. **NÃO usar ORM**

  (nada de Prisma, Drizzle, TypeORM, Sequelize)

- Migrations: arquivos `.sql` puros, executados por `dbmate` via container

- Autenticação: sessão própria com cookie httpOnly. Dar opção de conectar pelo gmail. **NÃO usar Auth.js/NextAuth**

- Senhas: Argon2id

- Validação de entrada: Zod

- UI: Tailwind CSS com componentes próprios em `src/componentes/`, mobile-first

- Proxy/TLS em produção: Caddy em servidor exclusivo; no VPS compartilhado,
  o nginx existente com certbot (`docker-compose.nginx.yml`)

## Idioma

**Tudo em português**: tabelas, colunas, variáveis, funções, rotas, comentários.

Sem acentos e sem cedilha em identificadores de código e de banco

(`sessao`, `orientacao`, `responsavel`).

⚠️ **Cuidado com colisão de nomes:** `sessao` = sessão terapêutica.

A sessão de autenticação é `sessao_login`. Nunca misturar as duas.

## Regras de segurança — inegociáveis

1. **Isolamento por profissional.** Toda consulta que toca dados clínicos

   filtra por `profissional_id` da sessão autenticada. Nunca confiar num id

   vindo do cliente sem verificar o dono. Um `WHERE` esquecido vaza prontuário

   de outro profissional.

2. **Camada de acesso obrigatória.** Nenhum componente ou rota faz `pool.query`

   direto. Todo acesso passa por funções em `src/dados/`, e toda função que lê

   ou escreve dado clínico recebe `profissionalId` como primeiro parâmetro.

3. **SQL sempre parametrizado.** `$1`, `$2`. Nunca concatenar string em query.

4. **Zod em toda entrada** vinda de formulário, rota ou parâmetro de URL.

5. **Nunca logar dado clínico.** Nada de nome de paciente, observação de sessão

   ou valor de objetivo em `console.log` ou em log de erro. Logue apenas ids.

6. **Segredos só em variáveis de ambiente.** `.env` no `.gitignore`.

   Manter um `.env.example` sem valores reais.

7. **Cookies de sessão:** `httpOnly`, `secure` em produção, `sameSite: lax`.

8. **Rate limit no login** — máximo 5 tentativas por e-mail a cada 15 minutos.

9. **Arquivos nunca são públicos.** Foto e assinatura são servidas apenas por

   rota autenticada que valida se o paciente pertence ao profissional logado.

   Nada de URL direta do storage, nada de nome de arquivo previsível.

10. **Metadados de imagem são removidos no servidor.** Toda foto recebida passa

    por reprocessamento que descarta EXIF — o GPS embutido pela câmera do

    celular não pode chegar ao disco.

11. **Validação de upload:** apenas image/jpeg, image/png e image/webp,

    verificados pelo conteúdo do arquivo e não pela extensão. Máximo 5 MB por

    imagem e 6 imagens por sessão.

12. **Exclusão de paciente é anonimização.** Apaga identificação (nome,

    endereço, contatos do responsável, fotos, assinaturas) e preserva os

    registros clínicos sem identificação, por causa do dever de guarda do

    prontuário. A exclusão física é um fluxo separado, com confirmação dupla,

    e apaga também os arquivos do storage.

## Fora de escopo (não implemente, mesmo que pareça útil)

- Modo offline e sincronização

- Agenda, cobrança, pagamento, telemedicina

  (Valor de sessão e receita estimada estão no escopo; cobrança não.)

- Multi-profissional por paciente

- Geolocalização do check-in

- Portal da família (fase posterior)


- Emissão de guia de convênio (a assinatura é apenas capturada e guardada)

## Como trabalhar comigo

- Faça **uma etapa por vez** e pare para revisão

- Antes de criar arquivos, **liste o que pretende criar** e espere confirmação

- Não instale dependência sem justificar em uma linha

- Comentários apenas onde a intenção não é óbvia

- Se algo neste arquivo conflitar com o que eu pedir no chat, **me avise**

  em vez de escolher sozinho
