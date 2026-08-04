-- migrate:up

-- tipo_medida define como o valor sera coletado na sessao, entao a meta tem de
-- caber na mesma escala. Sem isto e possivel gravar meta 87 num objetivo de
-- escala 1 a 5, e o grafico de evolucao fica sem referencia.
alter table objetivo
  add constraint objetivo_meta_coerente_com_tipo_medida check (
    meta_valor is null
    or (tipo_medida = 'escala_1_5' and meta_valor between 1 and 5)
    or (tipo_medida = 'percentual' and meta_valor between 0 and 100)
    or (tipo_medida = 'binario' and meta_valor in (0, 1))
  );

-- migrate:down

alter table objetivo drop constraint if exists objetivo_meta_coerente_com_tipo_medida;
