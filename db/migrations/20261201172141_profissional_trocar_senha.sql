-- migrate:up

-- Marcada quando a senha atual e temporaria (definida por outra pessoa). Enquanto
-- estiver true, a area logada so leva a /trocar-senha.
alter table profissional
  add column trocar_senha boolean not null default false;

-- migrate:down

alter table profissional drop column if exists trocar_senha;
