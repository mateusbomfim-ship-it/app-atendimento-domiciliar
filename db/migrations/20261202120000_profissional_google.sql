-- migrate:up

-- Identificador estavel da conta Google (claim `sub`). O e-mail pode mudar no
-- Google; o `sub` nao. Unico: uma conta Google entra em um profissional so.
alter table profissional add column google_sub text;
create unique index profissional_google_sub_unico on profissional (google_sub);

-- Conta criada pelo Google nao tem senha. Ela pode criar uma depois pelo
-- "esqueci a senha". Mas toda conta precisa de ao menos um jeito de entrar.
alter table profissional alter column senha_hash drop not null;
alter table profissional
  add constraint profissional_tem_forma_de_entrar
  check (senha_hash is not null or google_sub is not null);

-- migrate:down

-- Falha se ja existir conta so com Google: nao ha senha para devolver a ela.
alter table profissional drop constraint if exists profissional_tem_forma_de_entrar;
alter table profissional alter column senha_hash set not null;
drop index if exists profissional_google_sub_unico;
alter table profissional drop column if exists google_sub;
