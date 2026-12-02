/**
 * Leituras agregadas para o painel inicial (/app).
 *
 * Mesma regra de isolamento do resto de src/dados/: `profissional_id = $1` em
 * todas as queries. Paciente anonimizado fica de fora — sem nome, nao ha o que
 * identificar no card.
 */

import { consulta } from "./consulta";
import type { SituacaoPaciente } from "./paciente";
import type { StatusObjetivo, TipoMedida } from "./objetivo";

export type ResumoPaciente = {
  id: string;
  nome: string;
  dataNascimento: Date;
  situacao: Exclude<SituacaoPaciente, "anonimizado">;
  sessoesTotal: number;
  sessoes30Dias: number;
  ultimaSessao: Date | null;
  objetivosAtivos: number;
  objetivosAtingidos: number;
};

/** O mesmo resumo com os anonimizados: sem nome, mas o registro clinico continua acessivel. */
export type ResumoQualquerPaciente = Omit<ResumoPaciente, "nome" | "situacao"> & {
  nome: string | null;
  situacao: SituacaoPaciente;
};

export function resumoPorPaciente(profissionalId: string): Promise<ResumoPaciente[]>;
export function resumoPorPaciente(
  profissionalId: string,
  opcoes: { incluirAnonimizados: true },
): Promise<ResumoQualquerPaciente[]>;
export function resumoPorPaciente(
  profissionalId: string,
  opcoes: { incluirAnonimizados?: boolean } = {},
): Promise<ResumoQualquerPaciente[]> {
  return consulta<ResumoQualquerPaciente>(
    "painel.resumoPorPaciente",
    `select p.id,
            p.nome,
            p.data_nascimento as "dataNascimento",
            p.situacao,
            (select count(*)::int from sessao s where s.paciente_id = p.id) as "sessoesTotal",
            (select count(*)::int from sessao s
              where s.paciente_id = p.id and s.checkin_em >= now() - interval '30 days') as "sessoes30Dias",
            (select max(s.checkin_em) from sessao s where s.paciente_id = p.id) as "ultimaSessao",
            (select count(*)::int from objetivo o
              where o.paciente_id = p.id and o.status = 'ativo') as "objetivosAtivos",
            (select count(*)::int from objetivo o
              where o.paciente_id = p.id and o.status = 'atingido') as "objetivosAtingidos"
       from paciente p
      where p.profissional_id = $1 and ($2::boolean or p.situacao <> 'anonimizado')
      order by (p.situacao = 'ativo') desc, p.nome asc nulls last`,
    [profissionalId, opcoes.incluirAnonimizados ?? false],
  );
}

export type MedicaoPainel = {
  pacienteId: string;
  objetivoId: string;
  descricao: string;
  tipoMedida: TipoMedida;
  status: StatusObjetivo;
  // numeric chega como string do driver.
  metaValor: string | null;
  valor: string;
  em: Date;
};

/** Medicoes de objetivos nao suspensos, em ordem de sessao. Com pacienteId, so as dele. */
export function medicoesPorPaciente(profissionalId: string, pacienteId: string | null = null): Promise<MedicaoPainel[]> {
  return consulta<MedicaoPainel>(
    "painel.medicoesPorPaciente",
    `select o.paciente_id as "pacienteId",
            o.id          as "objetivoId",
            o.descricao,
            o.tipo_medida as "tipoMedida",
            o.status,
            o.meta_valor  as "metaValor",
            r.valor,
            s.checkin_em  as "em"
       from registro r
       join sessao s   on s.id = r.sessao_id
       join objetivo o on o.id = r.objetivo_id and o.paciente_id = s.paciente_id
       join paciente p on p.id = s.paciente_id
      where p.profissional_id = $1 and p.situacao <> 'anonimizado' and o.status <> 'suspenso'
        and ($2::uuid is null or p.id = $2)
      order by o.paciente_id, o.ordem, s.checkin_em`,
    [profissionalId, pacienteId],
  );
}

export type SessoesNaSemana = { pacienteId: string; semana: Date; total: number };

/**
 * Sessoes por semana nas ultimas 12 semanas, por paciente, semanas vazias com 0.
 * Com pacienteId, so as dele.
 * As semanas saem do banco para o corte bater com o fuso do proprio Postgres.
 */
export function sessoesPorSemana(profissionalId: string, pacienteId: string | null = null): Promise<SessoesNaSemana[]> {
  return consulta<SessoesNaSemana>(
    "painel.sessoesPorSemana",
    `select p.id as "pacienteId",
            w.semana,
            count(s.id)::int as total
       from paciente p
      cross join generate_series(date_trunc('week', now()) - interval '11 weeks',
                                 date_trunc('week', now()), interval '1 week') as w(semana)
       left join sessao s on s.paciente_id = p.id
                         and s.checkin_em >= w.semana and s.checkin_em < w.semana + interval '1 week'
      where p.profissional_id = $1 and p.situacao <> 'anonimizado'
        and ($2::uuid is null or p.id = $2)
      group by 1, 2
      order by 1, 2`,
    [profissionalId, pacienteId],
  );
}
