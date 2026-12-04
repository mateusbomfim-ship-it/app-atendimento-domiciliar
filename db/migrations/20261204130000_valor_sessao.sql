-- migrate:up

-- Valor combinado com a familia. Muda quando o preco e renegociado.
alter table paciente add column valor_sessao numeric(10,2)
  constraint paciente_valor_sessao_nao_negativo check (valor_sessao >= 0);

-- Copia do valor do paciente no check-in: renegociar o preco depois nao
-- reescreve o que ja foi atendido. Nulo nas sessoes antigas e quando o
-- paciente nao tem valor definido.
alter table sessao add column valor numeric(10,2)
  constraint sessao_valor_nao_negativo check (valor >= 0);

-- migrate:down

alter table sessao drop column valor;
alter table paciente drop column valor_sessao;
