/**
 * REGRA DE ISOLAMENTO POR PROFISSIONAL — obrigatoria em todo arquivo de src/dados/
 *
 * Toda funcao deste diretorio que le ou escreve `paciente`, `objetivo`, `sessao`
 * ou `registro` recebe `profissionalId` como PRIMEIRO parametro e usa esse valor
 * no WHERE, sempre parametrizado ($1).
 *
 * `registro` esta a duas tabelas de distancia do dono: registro -> sessao ->
 * paciente -> profissional. As queries daqui percorrem esse caminho inteiro
 * dentro do WHERE, e ainda conferem que o objetivo pertence AO MESMO PACIENTE
 * da sessao — senao seria possivel medir o objetivo de um paciente dentro da
 * sessao de outro.
 */

import { consulta, consultaUma } from "./consulta";
import type { TipoMedida } from "./objetivo";

export type Registro = {
  id: string;
  sessaoId: string;
  objetivoId: string;
  // numeric chega como string do driver, de proposito.
  valor: string;
  nota: string | null;
};

export type RegistroComObjetivo = Registro & {
  descricao: string;
  tipoMedida: TipoMedida;
  metaValor: string | null;
};

/**
 * Grava a medicao de um objetivo na sessao. Repetir o mesmo objetivo sobrescreve
 * — o indice unico (sessao_id, objetivo_id) e o alvo do ON CONFLICT.
 *
 * Sobrescrever e o comportamento certo aqui: o terapeuta toca 3, percebe que
 * era 4 e toca de novo. Nao existe "desfazer" nem historico de toque.
 *
 * TRES CONDICOES no mesmo WHERE, e nenhuma delas pode virar um `if` no chamador:
 *
 *   1. a sessao e do profissional logado
 *   2. o objetivo e do MESMO paciente daquela sessao
 *   3. o valor cabe na escala do tipo_medida do objetivo
 *
 * A terceira nao poderia ser um CHECK: a faixa depende de outra tabela. Fica
 * aqui, no insert, onde o objetivo ja esta em maos.
 *
 * Objetivo atingido ou suspenso tambem nao entra — a tela nao oferece, e o SQL
 * confirma.
 */
export function salvar(
  profissionalId: string,
  sessaoId: string,
  objetivoId: string,
  valor: string,
  nota: string | null,
): Promise<Registro | null> {
  return consultaUma<Registro>(
    "registro.salvar",
    `with gravado as (
       insert into registro (sessao_id, objetivo_id, valor, nota)
       select s.id, o.id, $4::numeric, $5
         from sessao s
         join paciente p on p.id = s.paciente_id
         join objetivo o on o.id = $3 and o.paciente_id = s.paciente_id
        where s.id = $2
          and p.profissional_id = $1
          and s.checkout_em is null
          and o.status = 'ativo'
          and (
            (o.tipo_medida = 'escala_1_5' and $4::numeric between 1 and 5)
            or (o.tipo_medida = 'percentual' and $4::numeric between 0 and 100)
            or (o.tipo_medida = 'binario' and $4::numeric in (0, 1))
          )
       on conflict (sessao_id, objetivo_id) do update
          set valor = excluded.valor, nota = excluded.nota
       returning *
     )
     select id, sessao_id as "sessaoId", objetivo_id as "objetivoId", valor, nota
       from gravado`,
    [profissionalId, sessaoId, objetivoId, valor, nota],
  );
}

export function listarPorSessao(
  profissionalId: string,
  sessaoId: string,
): Promise<RegistroComObjetivo[]> {
  return consulta<RegistroComObjetivo>(
    "registro.listarPorSessao",
    `select r.id,
            r.sessao_id   as "sessaoId",
            r.objetivo_id as "objetivoId",
            r.valor,
            r.nota,
            o.descricao,
            o.tipo_medida as "tipoMedida",
            o.meta_valor  as "metaValor"
       from registro r
       join sessao s   on s.id = r.sessao_id
       join paciente p on p.id = s.paciente_id
       join objetivo o on o.id = r.objetivo_id
      where r.sessao_id = $2 and p.profissional_id = $1
      order by o.ordem asc`,
    [profissionalId, sessaoId],
  );
}
