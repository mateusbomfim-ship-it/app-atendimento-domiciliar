-- migrate:up

-- Especialidade deixa de ser texto livre e passa a ser um codigo de lista fechada.
-- Quem escolhe 'outro' descreve a especialidade em especialidade_outra.
alter table profissional add column especialidade_outra text;

-- Cadastros antigos sao convertidos pelo texto; o que nao for reconhecido vira
-- 'outro' e o texto original e preservado em especialidade_outra.
update profissional set
  especialidade_outra = case
    when especialidade ~* 'ocupacional|fisioterap|fonoaudi|psic[oó]log|m[eé]dic' then null
    else especialidade
  end,
  especialidade = case
    when especialidade ~* 'ocupacional' then 'terapeuta_ocupacional'
    when especialidade ~* 'fisioterap'  then 'fisioterapeuta'
    when especialidade ~* 'fonoaudi'    then 'fonoaudiologo'
    when especialidade ~* 'psic[oó]log' then 'psicologo'
    when especialidade ~* 'm[eé]dic'    then 'medico'
    else 'outro'
  end;

alter table profissional
  add constraint profissional_especialidade_valida
  check (especialidade in ('terapeuta_ocupacional', 'fisioterapeuta', 'fonoaudiologo', 'psicologo', 'medico', 'outro')),
  add constraint profissional_especialidade_outra_coerente
  check ((especialidade = 'outro') = (especialidade_outra is not null and btrim(especialidade_outra) <> ''));

-- migrate:down

-- Devolve o texto livre de quem era 'outro'; os demais ficam com o codigo.
update profissional set especialidade = especialidade_outra where especialidade = 'outro';
alter table profissional
  drop constraint if exists profissional_especialidade_outra_coerente,
  drop constraint if exists profissional_especialidade_valida,
  drop column if exists especialidade_outra;
