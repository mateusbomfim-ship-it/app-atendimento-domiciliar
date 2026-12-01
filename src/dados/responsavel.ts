/**
 * REGRA DE ISOLAMENTO POR PROFISSIONAL — obrigatoria em todo arquivo de src/dados/
 *
 * Toda funcao deste diretorio que le ou escreve `paciente`, `objetivo`, `sessao`
 * ou `registro` recebe `profissionalId` como PRIMEIRO parametro e usa esse valor
 * no WHERE, sempre parametrizado ($1).
 *
 * AQUI O VINCULO E INDIRETO: `responsavel` nao tem coluna `profissional_id`. Ele
 * pertence a um paciente, e o paciente e que tem dono. Por isso toda query deste
 * arquivo passa pela tabela `paciente` e amarra `p.profissional_id = $1` no
 * proprio WHERE.
 *
 * As escritas usam `INSERT ... SELECT` e `UPDATE ... FROM` justamente para que
 * nao exista um WHERE separado que alguem possa esquecer: a posse faz parte da
 * mesma clausula que localiza a linha. Paciente de outro profissional produz
 * zero linhas afetadas, nunca uma escrita.
 *
 * Nao confiar no `paciente_id` que vem do cliente e o ponto inteiro deste
 * arquivo. Ele so entra na query ao lado de `$1`.
 */

import { consulta, consultaUma, executa } from "./consulta";

export type Responsavel = {
  id: string;
  pacienteId: string;
  // nullable: a anonimizacao apaga nome e telefone do responsavel (regra 12).
  nome: string | null;
  telefone: string | null;
  parentesco: string;
  criadoEm: Date;
};

const CAMPOS = `
  r.id,
  r.paciente_id as "pacienteId",
  r.nome,
  r.telefone,
  r.parentesco,
  r.criado_em   as "criadoEm"
`;

export function listarPorPaciente(
  profissionalId: string,
  pacienteId: string,
): Promise<Responsavel[]> {
  return consulta<Responsavel>(
    "responsavel.listarPorPaciente",
    `select ${CAMPOS}
       from responsavel r
       join paciente p on p.id = r.paciente_id
      where r.paciente_id = $2 and p.profissional_id = $1
      order by r.criado_em asc`,
    [profissionalId, pacienteId],
  );
}

/**
 * Devolve `null` se o paciente nao for do profissional: o SELECT nao produz
 * linha e o INSERT nao insere nada.
 */
export function criar(
  profissionalId: string,
  pacienteId: string,
  dados: { nome: string; telefone: string; parentesco: string },
): Promise<Responsavel | null> {
  return consultaUma<Responsavel>(
    "responsavel.criar",
    `with inserido as (
       insert into responsavel (paciente_id, nome, telefone, parentesco)
       select p.id, $3, $4, $5
         from paciente p
        where p.id = $2 and p.profissional_id = $1 and p.situacao <> 'anonimizado'
       returning *
     )
     select ${CAMPOS} from inserido r`,
    [profissionalId, pacienteId, dados.nome, dados.telefone, dados.parentesco],
  );
}

/**
 * O `paciente_id` nem aparece nos parametros: ele e descoberto a partir do
 * proprio responsavel e conferido contra o dono na mesma clausula.
 */
export function atualizar(
  profissionalId: string,
  responsavelId: string,
  dados: { nome: string; telefone: string; parentesco: string },
): Promise<Responsavel | null> {
  return consultaUma<Responsavel>(
    "responsavel.atualizar",
    `with alterado as (
       update responsavel r
          set nome = $3, telefone = $4, parentesco = $5
         from paciente p
        where r.id = $2 and p.id = r.paciente_id and p.profissional_id = $1
          and p.situacao <> 'anonimizado'
       returning r.*
     )
     select ${CAMPOS} from alterado r`,
    [profissionalId, responsavelId, dados.nome, dados.telefone, dados.parentesco],
  );
}

/**
 * Diferente de paciente, responsavel pode ser apagado: e dado de contato, nao
 * registro clinico. Mas se ele ja assinou alguma sessao, a FK
 * `assinatura_sessao.responsavel_id` e RESTRICT e o banco recusa — a assinatura
 * precisa continuar apontando para quem assinou. O chamador trata o erro 23503.
 */
export async function remover(profissionalId: string, responsavelId: string): Promise<boolean> {
  const linhas = await executa(
    "responsavel.remover",
    `delete from responsavel r
      using paciente p
      where r.id = $2 and p.id = r.paciente_id and p.profissional_id = $1`,
    [profissionalId, responsavelId],
  );
  return linhas > 0;
}
