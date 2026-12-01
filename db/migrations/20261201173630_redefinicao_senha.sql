-- migrate:up

-- Pedido de "esqueci a senha". Como em sessao_login, o banco guarda so o hash
-- do token: um dump vazado nao contem link utilizavel.
create table redefinicao_senha (
  id              uuid primary key default gen_random_uuid(),
  profissional_id uuid not null references profissional (id) on delete cascade,
  token_hash      text not null unique,
  expira_em       timestamptz not null,
  -- Preenchido no uso: o link vale uma vez so.
  usado_em        timestamptz,
  criado_em       timestamptz not null default now()
);

create index redefinicao_senha_profissional_id_idx on redefinicao_senha (profissional_id);

-- migrate:down

drop table if exists redefinicao_senha;
