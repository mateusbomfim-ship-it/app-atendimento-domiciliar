/**
 * REGRA DE ISOLAMENTO POR PROFISSIONAL — obrigatoria em todo arquivo de src/dados/
 *
 * Toda funcao deste diretorio que le ou escreve `paciente`, `objetivo`, `sessao`
 * ou `registro` recebe `profissionalId` como PRIMEIRO parametro e usa esse valor
 * no WHERE, sempre parametrizado ($1).
 *
 * Como em `responsavel`, o vinculo de `objetivo` com o profissional e indireto:
 * passa por `paciente`. O JOIN com `p.profissional_id = $1` faz parte do WHERE.
 *
 * Por enquanto so leitura e criacao. Editar, reordenar e mudar status sao a
 * etapa dos objetivos.
 */

import { consulta, consultaUma } from "./consulta";

export type TipoMedida = "escala_1_5" | "percentual" | "binario";
export type StatusObjetivo = "ativo" | "atingido" | "suspenso";

export type Objetivo = {
  id: string;
  avaliacaoId: string | null;
  descricao: string;
  tipoMedida: TipoMedida;
  // numeric chega como string do driver, de proposito: converter para number
  // perderia precisao. A conversao acontece na exibicao.
  metaValor: string | null;
  ordem: number;
  status: StatusObjetivo;
  atingidoEm: Date | null;
};

const CAMPOS = `
  o.id,
  o.avaliacao_id as "avaliacaoId",
  o.descricao,
  o.tipo_medida  as "tipoMedida",
  o.meta_valor   as "metaValor",
  o.ordem,
  o.status,
  o.atingido_em  as "atingidoEm"
`;

export function listarPorPaciente(
  profissionalId: string,
  pacienteId: string,
): Promise<Objetivo[]> {
  return consulta<Objetivo>(
    "objetivo.listarPorPaciente",
    `select ${CAMPOS}
       from objetivo o
       join paciente p on p.id = o.paciente_id
      where o.paciente_id = $2 and p.profissional_id = $1
      order by o.ordem asc, o.criado_em asc`,
    [profissionalId, pacienteId],
  );
}

/**
 * A posse vem do SELECT sobre `paciente`, como nas demais escritas de vinculo
 * indireto.
 *
 * `avaliacao_id` nao e aceito solto: e resolvido aqui a partir da avaliacao DO
 * PROPRIO paciente. Assim nao ha como plantar num objetivo o id da avaliacao de
 * outro paciente — nem por engano, nem de proposito. Quando nao houver
 * avaliacao, o subselect devolve NULL e a coluna, que e nullable, aceita.
 *
 * `ordem` tambem e calculada no banco: max + 1 dentro do paciente.
 */
export function criar(
  profissionalId: string,
  pacienteId: string,
  dados: { descricao: string; tipoMedida: TipoMedida; metaValor: string | null },
): Promise<Objetivo | null> {
  return consultaUma<Objetivo>(
    "objetivo.criar",
    `with inserido as (
       insert into objetivo (paciente_id, avaliacao_id, descricao, tipo_medida, meta_valor, ordem)
       select p.id,
              (select a.id from avaliacao a where a.paciente_id = p.id),
              $3,
              $4::tipo_medida,
              $5::numeric,
              coalesce((select max(o2.ordem) + 1 from objetivo o2 where o2.paciente_id = p.id), 0)
         from paciente p
        where p.id = $2 and p.profissional_id = $1
       returning *
     )
     select ${CAMPOS} from inserido o`,
    [profissionalId, pacienteId, dados.descricao, dados.tipoMedida, dados.metaValor],
  );
}
