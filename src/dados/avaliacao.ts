/**
 * REGRA DE ISOLAMENTO POR PROFISSIONAL — obrigatoria em todo arquivo de src/dados/
 *
 * Toda funcao deste diretorio que le ou escreve `paciente`, `objetivo`, `sessao`
 * ou `registro` recebe `profissionalId` como PRIMEIRO parametro e usa esse valor
 * no WHERE, sempre parametrizado ($1).
 *
 * Como `responsavel` e `objetivo`, `avaliacao` nao tem coluna `profissional_id`:
 * o vinculo passa por `paciente`. Toda query daqui amarra `p.profissional_id =
 * $1` na mesma clausula que localiza a linha, nunca num WHERE a parte.
 *
 * A avaliacao e uma por paciente — garantido pelo indice unico
 * `avaliacao_paciente_id_unico`, que tambem e o alvo do ON CONFLICT do rascunho.
 */

import { consultaUma, executa } from "./consulta";

export type Avaliacao = {
  id: string;
  pacienteId: string;
  realizadaEm: Date;
  demanda: string;
  historico: string;
  observacaoClinica: string;
  hipotese: string;
  concluidaEm: Date | null;
  atualizadoEm: Date;
};

export type ConteudoAvaliacao = {
  realizadaEm: string;
  demanda: string;
  historico: string;
  observacaoClinica: string;
  hipotese: string;
};

const CAMPOS = `
  a.id,
  a.paciente_id        as "pacienteId",
  a.realizada_em       as "realizadaEm",
  a.demanda,
  a.historico,
  a.observacao_clinica as "observacaoClinica",
  a.hipotese,
  a.concluida_em       as "concluidaEm",
  a.atualizado_em      as "atualizadoEm"
`;

export function buscarPorPaciente(
  profissionalId: string,
  pacienteId: string,
): Promise<Avaliacao | null> {
  return consultaUma<Avaliacao>(
    "avaliacao.buscarPorPaciente",
    `select ${CAMPOS}
       from avaliacao a
       join paciente p on p.id = a.paciente_id
      where a.paciente_id = $2 and p.profissional_id = $1`,
    [profissionalId, pacienteId],
  );
}

/**
 * Cria ou sobrescreve o rascunho, numa ida so ao banco.
 *
 * A posse fica no SELECT: paciente de outro profissional nao produz linha,
 * entao nao ha insert e nem se chega ao ON CONFLICT. O `do update` nao repete o
 * filtro de posse porque so e alcancado depois que o SELECT passou.
 *
 * `where a.concluida_em is null` no update impede que um autossave atrasado —
 * disparado antes de o profissional clicar em concluir — reabra ou sobrescreva
 * uma avaliacao ja finalizada. Nesse caso devolve null e a tela recarrega.
 */
export function salvarRascunho(
  profissionalId: string,
  pacienteId: string,
  conteudo: ConteudoAvaliacao,
): Promise<Avaliacao | null> {
  return consultaUma<Avaliacao>(
    "avaliacao.salvarRascunho",
    `with gravado as (
       insert into avaliacao
         (paciente_id, realizada_em, demanda, historico, observacao_clinica, hipotese)
       select p.id, $3::date, $4, $5, $6, $7
         from paciente p
        where p.id = $2 and p.profissional_id = $1
       on conflict (paciente_id) do update
          set realizada_em       = excluded.realizada_em,
              demanda            = excluded.demanda,
              historico          = excluded.historico,
              observacao_clinica = excluded.observacao_clinica,
              hipotese           = excluded.hipotese
        where avaliacao.concluida_em is null
       returning *
     )
     select ${CAMPOS} from gravado a`,
    [
      profissionalId,
      pacienteId,
      conteudo.realizadaEm,
      conteudo.demanda,
      conteudo.historico,
      conteudo.observacaoClinica,
      conteudo.hipotese,
    ],
  );
}

/**
 * Grava o conteudo final e marca a conclusao no mesmo comando. Nao ha janela
 * entre "salvar" e "concluir" em que a avaliacao pudesse ficar concluida com o
 * texto antigo.
 *
 * O CHECK `avaliacao_conteudo_ao_concluir` recusa conteudo vazio aqui — o Zod
 * ja barra antes, mas a garantia final e do banco.
 */
export function concluir(
  profissionalId: string,
  pacienteId: string,
  conteudo: ConteudoAvaliacao,
): Promise<Avaliacao | null> {
  return consultaUma<Avaliacao>(
    "avaliacao.concluir",
    `with finalizada as (
       update avaliacao a
          set realizada_em       = $3::date,
              demanda            = $4,
              historico          = $5,
              observacao_clinica = $6,
              hipotese           = $7,
              concluida_em       = now()
         from paciente p
        where a.paciente_id = $2 and p.id = a.paciente_id and p.profissional_id = $1
       returning a.*
     )
     select ${CAMPOS} from finalizada a`,
    [
      profissionalId,
      pacienteId,
      conteudo.realizadaEm,
      conteudo.demanda,
      conteudo.historico,
      conteudo.observacaoClinica,
      conteudo.hipotese,
    ],
  );
}

/**
 * Volta a avaliacao para rascunho. Os objetivos ja criados mantem o
 * `avaliacao_id`: eles continuam tendo saido desta avaliacao.
 */
export async function reabrir(profissionalId: string, pacienteId: string): Promise<boolean> {
  const linhas = await executa(
    "avaliacao.reabrir",
    `update avaliacao a
        set concluida_em = null
       from paciente p
      where a.paciente_id = $2 and p.id = a.paciente_id and p.profissional_id = $1`,
    [profissionalId, pacienteId],
  );
  return linhas > 0;
}
