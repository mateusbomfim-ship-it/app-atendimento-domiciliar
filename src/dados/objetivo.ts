/**
 * REGRA DE ISOLAMENTO POR PROFISSIONAL — obrigatoria em todo arquivo de src/dados/
 *
 * Toda funcao deste diretorio que le ou escreve `paciente`, `objetivo`, `sessao`
 * ou `registro` recebe `profissionalId` como PRIMEIRO parametro e usa esse valor
 * no WHERE, sempre parametrizado ($1).
 *
 * Como `responsavel` e `avaliacao`, o vinculo de `objetivo` com o profissional e
 * indireto: passa por `paciente`. Toda query daqui amarra `p.profissional_id =
 * $1` na mesma clausula que localiza a linha, nunca num WHERE a parte.
 *
 * NAO EXISTE FUNCAO DE DELETE, de proposito. A FK `registro -> objetivo` e
 * RESTRICT: apagar um objetivo ja medido destruiria a medicao junto, ou seria
 * recusado pelo banco. Tirar de circulacao e `alterarStatus(..., 'suspenso')`.
 */

import { MAX_OBJETIVOS_ATIVOS } from "@/lib/validacao";

import { consulta, consultaUma, emTransacao, executa } from "./consulta";

export type TipoMedida = "escala_1_5" | "percentual" | "binario";
export type StatusObjetivo = "ativo" | "atingido" | "suspenso";

export type Objetivo = {
  id: string;
  pacienteId: string;
  avaliacaoId: string | null;
  descricao: string;
  tipoMedida: TipoMedida;
  // numeric chega como string do driver, de proposito: converter para number
  // perderia precisao. A conversao acontece na exibicao.
  metaValor: string | null;
  ordem: number;
  status: StatusObjetivo;
  atingidoEm: Date | null;
  criadoEm: Date;
};

const CAMPOS = `
  o.id,
  o.paciente_id  as "pacienteId",
  o.avaliacao_id as "avaliacaoId",
  o.descricao,
  o.tipo_medida  as "tipoMedida",
  o.meta_valor   as "metaValor",
  o.ordem,
  o.status,
  o.atingido_em  as "atingidoEm",
  o.criado_em    as "criadoEm"
`;

/** Todos os objetivos, inclusive atingidos e suspensos — a visao de historico. */
export function listarPorPaciente(profissionalId: string, pacienteId: string): Promise<Objetivo[]> {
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
 * So os ativos. E esta lista que a tela de registro de sessao usa: objetivo
 * atingido ou suspenso sai de circulacao para medicao, mas continua no
 * historico via `listarPorPaciente`.
 *
 * O filtro fica no SQL e nao num `.filter()` do chamador — assim nao ha como
 * uma tela nova esquecer de aplicar e voltar a oferecer objetivo encerrado.
 */
export function listarAtivosPorPaciente(
  profissionalId: string,
  pacienteId: string,
): Promise<Objetivo[]> {
  return consulta<Objetivo>(
    "objetivo.listarAtivosPorPaciente",
    `select ${CAMPOS}
       from objetivo o
       join paciente p on p.id = o.paciente_id
      where o.paciente_id = $2 and p.profissional_id = $1 and o.status = 'ativo'
      order by o.ordem asc, o.criado_em asc`,
    [profissionalId, pacienteId],
  );
}

export function buscarPorId(profissionalId: string, objetivoId: string): Promise<Objetivo | null> {
  return consultaUma<Objetivo>(
    "objetivo.buscarPorId",
    `select ${CAMPOS}
       from objetivo o
       join paciente p on p.id = o.paciente_id
      where o.id = $2 and p.profissional_id = $1`,
    [profissionalId, objetivoId],
  );
}

export function contarAtivos(profissionalId: string, pacienteId: string): Promise<number> {
  return consultaUma<{ total: string }>(
    "objetivo.contarAtivos",
    `select count(*)::text as total
       from objetivo o
       join paciente p on p.id = o.paciente_id
      where o.paciente_id = $2 and p.profissional_id = $1 and o.status = 'ativo'`,
    [profissionalId, pacienteId],
  ).then((linha) => Number(linha?.total ?? 0));
}

/**
 * Devolve `null` quando o paciente nao e do profissional OU quando o limite de
 * ativos ja foi atingido. O chamador distingue os dois com `contarAtivos`.
 *
 * O limite entra na propria clausula do INSERT, e o paciente fica travado antes
 * dele. So a contagem no INSERT nao bastava: dois pedidos simultaneos liam a
 * mesma contagem (7) e os dois gravavam. Travado, o segundo espera o commit do
 * primeiro e ja conta 8.
 *
 * `avaliacao_id` nao e aceito de fora: e resolvido a partir da avaliacao do
 * proprio paciente, para nao ser possivel plantar o id da avaliacao de outro.
 * `ordem` tambem sai do banco, como max + 1 dentro do paciente.
 */
export function criar(
  profissionalId: string,
  pacienteId: string,
  dados: { descricao: string; tipoMedida: TipoMedida; metaValor: string | null },
): Promise<Objetivo | null> {
  return emTransacao("objetivo.criar", async (tx) => {
    const paciente = await tx.consultaUma<{ id: string }>(
      "objetivo.criar.travar",
      `select id from paciente where id = $2 and profissional_id = $1 for update`,
      [profissionalId, pacienteId],
    );
    if (!paciente) return null;

    return tx.consultaUma<Objetivo>(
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
          where p.id = $2
            and p.profissional_id = $1
            and (select count(*) from objetivo o3
                  where o3.paciente_id = p.id and o3.status = 'ativo') < ${MAX_OBJETIVOS_ATIVOS}
         returning *
       )
       select ${CAMPOS} from inserido o`,
      [profissionalId, pacienteId, dados.descricao, dados.tipoMedida, dados.metaValor],
    );
  });
}

/**
 * Devolve `null` quando o objetivo nao e do profissional OU quando a edicao
 * troca o tipo de medida de um objetivo que ja tem medicao. Trocar o tipo
 * reinterpretaria os valores gravados: as notas 3 e 4 da escala virariam 3% e
 * 4%. O chamador distingue os casos com `buscarPorId`.
 */
export function atualizar(
  profissionalId: string,
  objetivoId: string,
  dados: { descricao: string; tipoMedida: TipoMedida; metaValor: string | null },
): Promise<Objetivo | null> {
  return consultaUma<Objetivo>(
    "objetivo.atualizar",
    `with alterado as (
       update objetivo o
          set descricao   = $3,
              tipo_medida = $4::tipo_medida,
              meta_valor  = $5::numeric
         from paciente p
        where o.id = $2 and p.id = o.paciente_id and p.profissional_id = $1
          and (o.tipo_medida = $4::tipo_medida
               or not exists (select 1 from registro r where r.objetivo_id = o.id))
       returning o.*
     )
     select ${CAMPOS} from alterado o`,
    [profissionalId, objetivoId, dados.descricao, dados.tipoMedida, dados.metaValor],
  );
}

/**
 * `atingido_em` acompanha o status na mesma escrita. O CHECK
 * `objetivo_atingido_coerente` exige a data preenchida se e somente se o status
 * for 'atingido' — mexer num campo sem o outro e recusado pelo banco.
 *
 * VOLTAR PARA 'ativo' TAMBEM PASSA PELO LIMITE DE 8. Reativar um suspenso com a
 * cota cheia furaria a regra por um caminho que ninguem olha. Para os outros
 * status a condicao nao se aplica, por isso o `$3 <> 'ativo' or (...)`.
 *
 * O paciente e travado antes, pelo mesmo motivo de `criar`: sem isso, reativar
 * e criar ao mesmo tempo passariam os dois pela contagem.
 */
export function alterarStatus(
  profissionalId: string,
  objetivoId: string,
  status: StatusObjetivo,
): Promise<Objetivo | null> {
  return emTransacao("objetivo.alterarStatus", async (tx) => {
    const paciente = await tx.consultaUma<{ id: string }>(
      "objetivo.alterarStatus.travar",
      `select p.id from objetivo o
         join paciente p on p.id = o.paciente_id
        where o.id = $2 and p.profissional_id = $1
          for update of p`,
      [profissionalId, objetivoId],
    );
    if (!paciente) return null;

    return tx.consultaUma<Objetivo>(
      "objetivo.alterarStatus",
      `with alterado as (
         update objetivo o
            set status = $3::status_objetivo,
                atingido_em = case when $3 = 'atingido' then now() else null end
           from paciente p
          where o.id = $2
            and p.id = o.paciente_id
            and p.profissional_id = $1
            and (
              $3 <> 'ativo'
              or o.status = 'ativo'
              or (select count(*) from objetivo o2
                   where o2.paciente_id = o.paciente_id
                     and o2.status = 'ativo') < ${MAX_OBJETIVOS_ATIVOS}
            )
         returning o.*
       )
       select ${CAMPOS} from alterado o`,
      [profissionalId, objetivoId, status],
    );
  });
}

/**
 * Grava a ordem inteira numa query so, a partir da posicao de cada id no array.
 *
 * `with ordinality` transforma o array em pares (id, posicao). Id que nao seja
 * daquele paciente simplesmente nao casa no WHERE e fica de fora — nao ha como
 * reordenar objetivo alheio nem mover um objetivo para outro paciente.
 *
 * Devolve quantas linhas mudaram, para o chamador conferir contra o que enviou.
 */
export function reordenar(
  profissionalId: string,
  pacienteId: string,
  idsNaOrdem: string[],
): Promise<number> {
  return executa(
    "objetivo.reordenar",
    `update objetivo o
        set ordem = nova.posicao
       from unnest($3::uuid[]) with ordinality as nova(id, posicao),
            paciente p
      where o.id = nova.id
        and o.paciente_id = p.id
        and p.id = $2
        and p.profissional_id = $1`,
    [profissionalId, pacienteId, idsNaOrdem],
  );
}
