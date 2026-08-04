-- migrate:up

-- `realizada_em` guarda o DIA da avaliacao, nao um instante. Como timestamptz,
-- gravar '2026-07-15' produzia meia-noite UTC, que o Brasil (UTC-3) le como 21h
-- do dia 14 — a data voltava um dia antes do que foi digitado.
--
-- `date` nao tem fuso: e o mesmo tratamento de paciente.data_nascimento.
alter table avaliacao
  alter column realizada_em type date using realizada_em::date;

-- migrate:down

alter table avaliacao
  alter column realizada_em type timestamptz using realizada_em::timestamptz;
