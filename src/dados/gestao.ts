/**
 * Indicadores gerenciais do profissional (/app/gestao).
 *
 * Mesma regra de isolamento do resto de src/dados/: `profissional_id = $1` em
 * todas as queries. Conta so sessao finalizada: a aberta ainda nao e atendimento.
 * Paciente anonimizado entra nos numeros (o atendimento aconteceu), sem nome.
 *
 * Periodo: `de` e `ate` em yyyy-mm-dd, os dois inclusivos, comparados com o dia
 * do check-in no FUSO de @/lib/periodo.
 */

import { FUSO, type Periodo } from "@/lib/periodo";

import { consulta, consultaUma } from "./consulta";

export { FUSO };

/** Sessoes finalizadas do profissional no periodo, com o dia local do check-in. */
const SESSOES_DO_PERIODO = `
  select s.id, s.paciente_id, s.valor, s.checkin_em, s.checkout_em,
         (s.checkin_em at time zone '${FUSO}') as local
    from sessao s
    join paciente p on p.id = s.paciente_id
   where p.profissional_id = $1
     and s.checkout_em is not null
     and (s.checkin_em at time zone '${FUSO}')::date between $2::date and $3::date`;

export type ResumoAtendimentos = {
  sessoes: number;
  pacientesAtendidos: number;
  /** numeric chega como texto. */
  receita: string;
  ticketMedio: string | null;
  sessoesSemValor: number;
  duracaoMediaMin: number | null;
};

export async function resumoAtendimentos(profissionalId: string, periodo: Periodo): Promise<ResumoAtendimentos> {
  const linha = await consultaUma<ResumoAtendimentos>(
    "gestao.resumoAtendimentos",
    `with s as (${SESSOES_DO_PERIODO})
     select count(*)::int                                   as sessoes,
            count(distinct paciente_id)::int                as "pacientesAtendidos",
            coalesce(sum(valor), 0)::numeric(12,2)          as receita,
            avg(valor)::numeric(10,2)                       as "ticketMedio",
            count(*) filter (where valor is null)::int      as "sessoesSemValor",
            round(avg(extract(epoch from checkout_em - checkin_em) / 60))::int as "duracaoMediaMin"
       from s`,
    [profissionalId, periodo.de, periodo.ate],
  );
  if (!linha) throw new Error("agregado sem linha");
  return linha;
}

export type TotalDoMes = { mes: Date; sessoes: number; receita: string };

/** Um item por mes do periodo, meses sem sessao com zero. */
export function porMes(profissionalId: string, periodo: Periodo): Promise<TotalDoMes[]> {
  return consulta<TotalDoMes>(
    "gestao.porMes",
    `with s as (${SESSOES_DO_PERIODO})
     select m.mes::date                                  as mes,
            count(s.id)::int                             as sessoes,
            coalesce(sum(s.valor), 0)::numeric(12,2)     as receita
       from generate_series(date_trunc('month', $2::date::timestamp), $3::date::timestamp, interval '1 month') as m(mes)
       left join s on date_trunc('month', s.local) = m.mes
      group by m.mes
      order by m.mes`,
    [profissionalId, periodo.de, periodo.ate],
  );
}

/** Sete itens, segunda (1) a domingo (7). */
export function porDiaDaSemana(profissionalId: string, periodo: Periodo): Promise<{ dia: number; sessoes: number }[]> {
  return consulta(
    "gestao.porDiaDaSemana",
    `with s as (${SESSOES_DO_PERIODO})
     select d.dia, count(s.id)::int as sessoes
       from generate_series(1, 7) as d(dia)
       left join s on extract(isodow from s.local) = d.dia
      group by d.dia
      order by d.dia`,
    [profissionalId, periodo.de, periodo.ate],
  );
}

export type TotalDoPaciente = { pacienteId: string; nome: string | null; sessoes: number; receita: string };

/** Pacientes atendidos no periodo, do mais atendido para o menos. */
export function porPaciente(profissionalId: string, periodo: Periodo): Promise<TotalDoPaciente[]> {
  return consulta<TotalDoPaciente>(
    "gestao.porPaciente",
    `with s as (${SESSOES_DO_PERIODO})
     select p.id as "pacienteId", p.nome,
            count(*)::int as sessoes,
            coalesce(sum(s.valor), 0)::numeric(12,2) as receita
       from s join paciente p on p.id = s.paciente_id
      group by p.id, p.nome
      order by sessoes desc, p.nome nulls last`,
    [profissionalId, periodo.de, periodo.ate],
  );
}

export type Carteira = {
  ativos: number;
  alta: number;
  inativos: number;
  novosNoPeriodo: number;
  semVisita: { id: string; nome: string; ultimaSessao: Date | null }[];
};

/** Ativos sem sessao finalizada ha mais destes dias. */
export const DIAS_SEM_VISITA = 14;

export async function carteira(profissionalId: string, periodo: Periodo): Promise<Carteira> {
  const [contagem, semVisita] = await Promise.all([
    consultaUma<Omit<Carteira, "semVisita">>(
      "gestao.carteira",
      `select count(*) filter (where situacao = 'ativo')::int   as ativos,
              count(*) filter (where situacao = 'alta')::int    as alta,
              count(*) filter (where situacao = 'inativo')::int as inativos,
              count(*) filter (where (criado_em at time zone '${FUSO}')::date between $2::date and $3::date)::int
                as "novosNoPeriodo"
         from paciente
        where profissional_id = $1`,
      [profissionalId, periodo.de, periodo.ate],
    ),
    consulta<Carteira["semVisita"][number]>(
      "gestao.semVisita",
      `select p.id, p.nome, max(s.checkin_em) as "ultimaSessao"
         from paciente p
         left join sessao s on s.paciente_id = p.id and s.checkout_em is not null
        where p.profissional_id = $1 and p.situacao = 'ativo'
        group by p.id, p.nome
       having max(s.checkin_em) is null or max(s.checkin_em) < now() - make_interval(days => $2)
        order by max(s.checkin_em) nulls first`,
      [profissionalId, DIAS_SEM_VISITA],
    ),
  ]);
  if (!contagem) throw new Error("agregado sem linha");
  return { ...contagem, semVisita };
}

export type SessaoExportada = {
  data: string;
  horario: string;
  pacienteNome: string | null;
  duracaoMin: number;
  valor: string | null;
};

/** Uma linha por sessao finalizada no periodo, para o CSV. Data e hora ja no fuso. */
export function sessoesDoPeriodo(profissionalId: string, periodo: Periodo): Promise<SessaoExportada[]> {
  return consulta<SessaoExportada>(
    "gestao.sessoesDoPeriodo",
    `with s as (${SESSOES_DO_PERIODO})
     select to_char(s.local, 'DD/MM/YYYY') as data,
            to_char(s.local, 'HH24:MI')    as horario,
            p.nome                         as "pacienteNome",
            round(extract(epoch from s.checkout_em - s.checkin_em) / 60)::int as "duracaoMin",
            s.valor
       from s join paciente p on p.id = s.paciente_id
      order by s.local`,
    [profissionalId, periodo.de, periodo.ate],
  );
}

export type Extrato = {
  pacienteNome: string;
  sessoes: { id: string; data: string; valor: string | null }[];
  /** Soma das sessoes com valor, como texto ("1440.00"). */
  total: string;
  sessoesSemValor: number;
};

/**
 * Sessoes finalizadas de um paciente num mes (aaaa-mm), para o extrato da
 * familia. Devolve null se o paciente nao e do profissional ou foi anonimizado:
 * extrato sem nome nao tem para quem ir.
 */
export async function extratoDoPaciente(
  profissionalId: string,
  pacienteId: string,
  mes: string,
): Promise<Extrato | null> {
  const paciente = await consultaUma<{ nome: string | null }>(
    "gestao.extrato.paciente",
    `select nome from paciente where id = $2 and profissional_id = $1 and situacao <> 'anonimizado'`,
    [profissionalId, pacienteId],
  );
  if (!paciente?.nome) return null;

  const [ano, numeroMes] = mes.split("-").map(Number);
  const de = `${mes}-01`;
  const ate = new Date(Date.UTC(ano, numeroMes, 0)).toISOString().slice(0, 10);
  const sessoes = await consulta<Extrato["sessoes"][number]>(
    "gestao.extrato.sessoes",
    `with s as (${SESSOES_DO_PERIODO})
     select s.id, to_char(s.local, 'DD/MM/YYYY') as data, s.valor
       from s
      where s.paciente_id = $4
      order by s.local`,
    [profissionalId, de, ate, pacienteId],
  );
  // Em centavos: somar "0.10" em float acumula erro.
  const centavos = sessoes.reduce((soma, sessao) => soma + Math.round(Number(sessao.valor ?? 0) * 100), 0);
  return {
    pacienteNome: paciente.nome,
    sessoes,
    total: (centavos / 100).toFixed(2),
    sessoesSemValor: sessoes.filter((sessao) => sessao.valor === null).length,
  };
}
