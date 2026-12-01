-- migrate:up

-- gen_random_uuid() e nativa desde o Postgres 13, nao precisa de pgcrypto.

create type tipo_medida as enum ('escala_1_5', 'percentual', 'binario');
create type status_objetivo as enum ('ativo', 'atingido', 'suspenso');
create type situacao_paciente as enum ('ativo', 'alta', 'inativo', 'anonimizado');

create function definir_atualizado_em() returns trigger as $$
begin
  new.atualizado_em = now();
  return new;
end;
$$ language plpgsql;


create table profissional (
  id                uuid primary key default gen_random_uuid(),
  nome              text not null,
  registro_conselho text not null,
  especialidade     text not null,
  email             text not null,
  senha_hash        text not null,
  ativo             boolean not null default true,
  criado_em         timestamptz not null default now(),
  atualizado_em     timestamptz not null default now()
);

-- Unicidade sobre lower(email): senao Maria@x.com e maria@x.com viram duas contas.
create unique index profissional_email_unico on profissional (lower(email));


-- Sessao de AUTENTICACAO. Nao confundir com a tabela sessao (sessao terapeutica).
create table sessao_login (
  id              uuid primary key default gen_random_uuid(),
  profissional_id uuid not null references profissional (id) on delete cascade,
  token_hash      text not null unique,
  expira_em       timestamptz not null,
  criado_em       timestamptz not null default now(),
  atualizado_em   timestamptz not null default now()
);

create index sessao_login_profissional_id_idx on sessao_login (profissional_id);


create table paciente (
  id                      uuid primary key default gen_random_uuid(),
  -- restrict: apagar profissional que ainda tem prontuario tem que falhar.
  profissional_id         uuid not null references profissional (id) on delete restrict,
  -- nome e endereco sao nullable porque a anonimizacao os apaga (regra 12),
  -- preservando o registro clinico. NULL e a ausencia honesta do dado.
  nome                    text,
  data_nascimento         date not null,
  endereco                text,
  consentimento_em        timestamptz,
  consentimento_imagem_em timestamptz,
  situacao                situacao_paciente not null default 'ativo',
  anonimizado_em          timestamptz,
  criado_em               timestamptz not null default now(),
  atualizado_em           timestamptz not null default now(),

  constraint paciente_anonimizado_coerente check (
    (anonimizado_em is null and situacao <> 'anonimizado')
    or (anonimizado_em is not null and situacao = 'anonimizado' and nome is null and endereco is null)
  )
);

create index paciente_profissional_id_idx on paciente (profissional_id);


create table responsavel (
  id            uuid primary key default gen_random_uuid(),
  paciente_id   uuid not null references paciente (id) on delete cascade,
  -- nullable pelo mesmo motivo de paciente.nome: a anonimizacao apaga os contatos.
  nome          text,
  telefone      text,
  parentesco    text not null,
  criado_em     timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);

create index responsavel_paciente_id_idx on responsavel (paciente_id);


create table avaliacao (
  id                 uuid primary key default gen_random_uuid(),
  paciente_id        uuid not null references paciente (id) on delete cascade,
  realizada_em       timestamptz not null,
  demanda            text not null,
  historico          text not null,
  observacao_clinica text not null,
  hipotese           text not null,
  concluida_em       timestamptz,
  criado_em          timestamptz not null default now(),
  atualizado_em      timestamptz not null default now()
);

-- Uma avaliacao inicial por paciente.
create unique index avaliacao_paciente_id_unico on avaliacao (paciente_id);


create table objetivo (
  id            uuid primary key default gen_random_uuid(),
  paciente_id   uuid not null references paciente (id) on delete cascade,
  -- set null: o objetivo sobrevive a avaliacao que o originou.
  avaliacao_id  uuid references avaliacao (id) on delete set null,
  descricao     text not null,
  tipo_medida   tipo_medida not null,
  meta_valor    numeric(10, 2),
  ordem         integer not null default 0,
  status        status_objetivo not null default 'ativo',
  atingido_em   timestamptz,
  criado_em     timestamptz not null default now(),
  atualizado_em timestamptz not null default now(),

  constraint objetivo_atingido_coerente check (
    (status = 'atingido' and atingido_em is not null)
    or (status <> 'atingido' and atingido_em is null)
  )
);

create index objetivo_paciente_id_idx on objetivo (paciente_id);
create index objetivo_avaliacao_id_idx on objetivo (avaliacao_id);


-- Sessao TERAPEUTICA. Nao confundir com sessao_login.
create table sessao (
  id              uuid primary key default gen_random_uuid(),
  paciente_id     uuid not null references paciente (id) on delete cascade,
  checkin_em      timestamptz not null,
  checkout_em     timestamptz,
  observacao      text,
  orientacao_casa text,
  criado_em       timestamptz not null default now(),
  atualizado_em   timestamptz not null default now(),

  constraint sessao_checkout_apos_checkin check (
    checkout_em is null or checkout_em >= checkin_em
  )
);

create index sessao_paciente_id_idx on sessao (paciente_id);
create index sessao_checkin_em_idx on sessao (checkin_em desc);


create table registro (
  id            uuid primary key default gen_random_uuid(),
  sessao_id     uuid not null references sessao (id) on delete cascade,
  -- restrict: um valor sem o objetivo e ininterpretavel. Para tirar um objetivo
  -- de circulacao use status = 'suspenso', nao delete.
  objetivo_id   uuid not null references objetivo (id) on delete restrict,
  valor         numeric(10, 2) not null,
  nota          text,
  criado_em     timestamptz not null default now(),
  atualizado_em timestamptz not null default now(),

  -- Uma medicao por objetivo por sessao.
  constraint registro_sessao_objetivo_unico unique (sessao_id, objetivo_id)
);

create index registro_sessao_id_idx on registro (sessao_id);
create index registro_objetivo_id_idx on registro (objetivo_id);


-- ATENCAO: o cascade abaixo apaga a LINHA, nunca o arquivo em disco.
-- A aplicacao apaga a linha primeiro e o arquivo do storage depois; o que
-- sobrar por falha no meio e recolhido por `npm run arquivos:orfaos`.
create table foto_sessao (
  id              uuid primary key default gen_random_uuid(),
  sessao_id       uuid not null references sessao (id) on delete cascade,
  -- Identificador opaco (32 bytes aleatorios em hex), nunca o nome enviado.
  -- O CHECK faz o banco recusar qualquer tentativa de gravar nome de arquivo real.
  caminho_arquivo text not null unique,
  nome_original   text not null,
  tamanho_bytes   integer not null,
  mime            text not null,
  legenda         text,
  criado_em       timestamptz not null default now(),
  atualizado_em   timestamptz not null default now(),

  constraint foto_sessao_caminho_opaco check (caminho_arquivo ~ '^[0-9a-f]{64}$'),
  constraint foto_sessao_tamanho_valido check (tamanho_bytes > 0 and tamanho_bytes <= 5242880),
  constraint foto_sessao_mime_permitido check (mime in ('image/jpeg', 'image/png', 'image/webp'))
);

create index foto_sessao_sessao_id_idx on foto_sessao (sessao_id);


create table assinatura_sessao (
  id              uuid primary key default gen_random_uuid(),
  sessao_id       uuid not null references sessao (id) on delete cascade,
  -- restrict: a assinatura e prova de quem assinou. A anonimizacao limpa os
  -- campos do responsavel na propria linha, nao apaga a linha.
  responsavel_id  uuid not null references responsavel (id) on delete restrict,
  caminho_arquivo text not null unique,
  assinado_em     timestamptz not null,
  criado_em       timestamptz not null default now(),
  atualizado_em   timestamptz not null default now(),

  constraint assinatura_sessao_caminho_opaco check (caminho_arquivo ~ '^[0-9a-f]{64}$')
);

create index assinatura_sessao_sessao_id_idx on assinatura_sessao (sessao_id);
create index assinatura_sessao_responsavel_id_idx on assinatura_sessao (responsavel_id);


create trigger profissional_atualizado_em before update on profissional
  for each row execute function definir_atualizado_em();
create trigger sessao_login_atualizado_em before update on sessao_login
  for each row execute function definir_atualizado_em();
create trigger paciente_atualizado_em before update on paciente
  for each row execute function definir_atualizado_em();
create trigger responsavel_atualizado_em before update on responsavel
  for each row execute function definir_atualizado_em();
create trigger avaliacao_atualizado_em before update on avaliacao
  for each row execute function definir_atualizado_em();
create trigger objetivo_atualizado_em before update on objetivo
  for each row execute function definir_atualizado_em();
create trigger sessao_atualizado_em before update on sessao
  for each row execute function definir_atualizado_em();
create trigger registro_atualizado_em before update on registro
  for each row execute function definir_atualizado_em();
create trigger foto_sessao_atualizado_em before update on foto_sessao
  for each row execute function definir_atualizado_em();
create trigger assinatura_sessao_atualizado_em before update on assinatura_sessao
  for each row execute function definir_atualizado_em();


-- migrate:down

drop table if exists assinatura_sessao;
drop table if exists foto_sessao;
drop table if exists registro;
drop table if exists sessao;
drop table if exists objetivo;
drop table if exists avaliacao;
drop table if exists responsavel;
drop table if exists paciente;
drop table if exists sessao_login;
drop table if exists profissional;

drop function if exists definir_atualizado_em();

drop type if exists situacao_paciente;
drop type if exists status_objetivo;
drop type if exists tipo_medida;
