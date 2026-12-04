-- migrate:up

-- Sessoes anteriores ao campo de valor recebem o valor ATUAL do paciente.
-- Decisao do produto: pode nao ser o que foi cobrado na epoca, mas e a melhor
-- estimativa para a receita e o extrato. Corrigir uma a uma pela edicao de sessao.
-- Paciente sem valor cadastrado: a sessao continua sem valor.
update sessao s
   set valor = p.valor_sessao
  from paciente p
 where p.id = s.paciente_id
   and s.valor is null
   and p.valor_sessao is not null;

-- migrate:down

-- Sem volta: depois do preenchimento nao ha como separar o valor estimado do
-- gravado no check-in. Desfazer exigiria um backup anterior.
select 1;
