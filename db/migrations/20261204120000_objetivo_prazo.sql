-- migrate:up

-- O objetivo passa a ser definido na avaliacao com um prazo, e deixa de ser
-- medido a cada sessao. A tabela `registro` fica como historico das medicoes
-- antigas e nao recebe mais escrita.
create type prazo_objetivo as enum ('curto', 'medio', 'longo');

-- Nulo so nos objetivos criados antes desta migration; a validacao exige o
-- prazo nos novos.
alter table objetivo add column prazo prazo_objetivo;

-- Objetivo novo nao tem tipo de medida. O CHECK de meta ja aceita meta nula.
alter table objetivo alter column tipo_medida drop not null;

-- migrate:down

update objetivo set tipo_medida = 'escala_1_5' where tipo_medida is null;
alter table objetivo alter column tipo_medida set not null;
alter table objetivo drop column prazo;
drop type prazo_objetivo;
