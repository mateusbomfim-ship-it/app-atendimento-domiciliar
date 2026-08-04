/**
 * REGRA DE ISOLAMENTO POR PROFISSIONAL — obrigatoria em todo arquivo de src/dados/
 *
 * Toda funcao deste diretorio que le ou escreve `paciente`, `objetivo`, `sessao`
 * ou `registro` recebe `profissionalId` como PRIMEIRO parametro e usa esse valor
 * no WHERE, sempre parametrizado ($1).
 *
 * Este arquivo unifica as duas tabelas que apontam para o storage — foto_sessao
 * e assinatura_sessao — para a rota de entrega e para a rotina de orfaos.
 * Ambas chegam ao dono pelo mesmo caminho: -> sessao -> paciente -> profissional.
 */

import { consulta, consultaUma } from "./consulta";

export type ArquivoDoPaciente = { chave: string; mime: string };

/**
 * Usada pela rota /app/arquivo/[id]. Um SELECT so nas duas tabelas: a rota nao
 * precisa saber se e foto ou assinatura, so se o solicitante pode ver.
 */
export function buscarPorChave(
  profissionalId: string,
  chave: string,
): Promise<ArquivoDoPaciente | null> {
  return consultaUma<ArquivoDoPaciente>(
    "arquivo.buscarPorChave",
    `select f.caminho_arquivo as chave, f.mime
       from foto_sessao f
       join sessao s   on s.id = f.sessao_id
       join paciente p on p.id = s.paciente_id
      where f.caminho_arquivo = $2 and p.profissional_id = $1
     union all
     select a.caminho_arquivo as chave, 'image/png' as mime
       from assinatura_sessao a
       join sessao s   on s.id = a.sessao_id
       join paciente p on p.id = s.paciente_id
      where a.caminho_arquivo = $2 and p.profissional_id = $1
      limit 1`,
    [profissionalId, chave],
  );
}

/**
 * TODAS as chaves conhecidas pelo banco, sem filtro de profissional.
 *
 * E a unica funcao do projeto que ignora o isolamento, e por um motivo que nao
 * abre excecao para o resto: a rotina de orfaos compara o storage inteiro com o
 * banco inteiro. Ela nao devolve nada de clinico — so identificadores opacos —
 * e roda por linha de comando, nunca a partir de uma requisicao.
 */
export function listarTodasAsChaves(): Promise<{ chave: string }[]> {
  return consulta<{ chave: string }>(
    "arquivo.listarTodasAsChaves",
    `select caminho_arquivo as chave from foto_sessao
     union all
     select caminho_arquivo as chave from assinatura_sessao`,
  );
}
