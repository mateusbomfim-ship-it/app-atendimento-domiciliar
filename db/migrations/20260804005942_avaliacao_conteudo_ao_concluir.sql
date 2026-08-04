-- migrate:up

-- A avaliacao pode ficar em rascunho, e rascunho tem campo vazio. As colunas
-- continuam NOT NULL (rascunho grava string vazia), mas concluir exige conteudo
-- de verdade em todas elas. A regra fica no banco, nao so no Zod: nenhuma
-- avaliacao concluida sai vazia, independente de por onde a escrita chegou.
alter table avaliacao
  add constraint avaliacao_conteudo_ao_concluir check (
    concluida_em is null
    or (
      length(trim(demanda)) > 0
      and length(trim(historico)) > 0
      and length(trim(observacao_clinica)) > 0
      and length(trim(hipotese)) > 0
    )
  );

-- migrate:down

alter table avaliacao drop constraint if exists avaliacao_conteudo_ao_concluir;
