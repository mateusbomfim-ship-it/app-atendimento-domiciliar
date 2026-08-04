/**
 * REGRA DE ISOLAMENTO POR PROFISSIONAL — obrigatoria em todo arquivo de src/dados/
 *
 * Toda funcao deste diretorio que le ou escreve `paciente`, `objetivo`, `sessao`
 * ou `registro` recebe `profissionalId` como PRIMEIRO parametro e usa esse valor
 * no WHERE, sempre parametrizado ($1).
 *
 * Um id vindo do cliente (URL, formulario, corpo da requisicao) nunca vale
 * sozinho: ele so pode entrar na query acompanhado do `profissionalId` da sessao
 * autenticada. Um WHERE esquecido vaza prontuario de outro profissional.
 *
 * Nenhum componente ou rota chama `pool.query` direto — todo acesso passa pelas
 * funcoes deste arquivo.
 */

import type { QueryResultRow } from "pg";
import { codigoPostgres, obterPool } from "./conexao";

/**
 * Erro de banco sem conteudo sensivel.
 *
 * O erro original do `pg` nunca sobe: `message` e `detail` do Postgres embutem o
 * valor da coluna que falhou (`Key (email)=(maria@x.com) already exists`,
 * `Failing row contains (..., 'Joao', 'Rua X', ...)`). Se esse erro escapasse,
 * o log de erro do Next imprimiria dado de paciente — exatamente o que a regra 5
 * proibe. Aqui sobrevivem so o codigo SQLSTATE e o nome da constraint.
 */
export class ErroBanco extends Error {
  readonly identificador: string;
  readonly codigo: string;
  readonly constraint?: string;

  constructor(identificador: string, codigo: string, constraint?: string) {
    super(`falha na consulta "${identificador}" (codigo ${codigo})`);
    this.name = "ErroBanco";
    this.identificador = identificador;
    this.codigo = codigo;
    this.constraint = constraint;
  }
}

function nomeConstraint(erro: unknown): string | undefined {
  if (typeof erro === "object" && erro !== null && "constraint" in erro) {
    const constraint = (erro as { constraint: unknown }).constraint;
    if (typeof constraint === "string") return constraint;
  }
  return undefined;
}

/**
 * Envolve `pool.query`. O `identificador` e um rotulo curto e estavel da query
 * (`paciente.listarPorProfissional`) usado no log — e a unica coisa, junto da
 * duracao, que sai daqui. Os parametros NUNCA sao logados: eles carregam nome de
 * paciente, observacao de sessao e valor de objetivo.
 */
export async function consulta<L extends QueryResultRow>(
  identificador: string,
  sql: string,
  parametros: readonly unknown[] = [],
): Promise<L[]> {
  const inicio = performance.now();
  try {
    const resultado = await obterPool().query<L>(sql, parametros as unknown[]);
    registrarSucesso(identificador, inicio, resultado.rowCount ?? 0);
    return resultado.rows;
  } catch (erro) {
    throw registrarFalha(identificador, inicio, erro);
  }
}

/** Espera no maximo uma linha. Devolve `null` quando nao acha. */
export async function consultaUma<L extends QueryResultRow>(
  identificador: string,
  sql: string,
  parametros: readonly unknown[] = [],
): Promise<L | null> {
  const linhas = await consulta<L>(identificador, sql, parametros);
  if (linhas.length > 1) {
    throw new Error(`consulta "${identificador}" devolveu ${linhas.length} linhas, esperava no maximo 1`);
  }
  return linhas[0] ?? null;
}

/** Para INSERT/UPDATE/DELETE sem RETURNING. Devolve o numero de linhas afetadas. */
export async function executa(
  identificador: string,
  sql: string,
  parametros: readonly unknown[] = [],
): Promise<number> {
  const inicio = performance.now();
  try {
    const resultado = await obterPool().query(sql, parametros as unknown[]);
    const afetadas = resultado.rowCount ?? 0;
    registrarSucesso(identificador, inicio, afetadas);
    return afetadas;
  } catch (erro) {
    throw registrarFalha(identificador, inicio, erro);
  }
}

/**
 * As mesmas tres funcoes, presas a um unico cliente dentro de uma transacao.
 */
export type Transacao = {
  consulta<L extends QueryResultRow>(
    identificador: string,
    sql: string,
    parametros?: readonly unknown[],
  ): Promise<L[]>;
  consultaUma<L extends QueryResultRow>(
    identificador: string,
    sql: string,
    parametros?: readonly unknown[],
  ): Promise<L | null>;
  executa(identificador: string, sql: string, parametros?: readonly unknown[]): Promise<number>;
};

/**
 * Roda tudo numa transacao. Erro faz ROLLBACK e sobe.
 *
 * Existe para operacoes que nao podem ficar pela metade. A anonimizacao e o
 * caso: apagar o nome do paciente mas nao os contatos do responsavel deixaria
 * dado identificavel para tras, e um paciente marcado como anonimizado com
 * nome preenchido nem passaria pelo CHECK.
 *
 * O cliente e devolvido ao pool no `finally` sempre — vazar conexao aqui
 * derrubaria a aplicacao depois de algumas falhas.
 */
export async function emTransacao<T>(
  identificador: string,
  executar: (transacao: Transacao) => Promise<T>,
): Promise<T> {
  const cliente = await obterPool().connect();

  const rodar = async <L extends QueryResultRow>(
    rotulo: string,
    sql: string,
    parametros: readonly unknown[] = [],
  ): Promise<{ linhas: L[]; total: number }> => {
    const inicio = performance.now();
    try {
      const resultado = await cliente.query<L>(sql, parametros as unknown[]);
      registrarSucesso(rotulo, inicio, resultado.rowCount ?? 0);
      return { linhas: resultado.rows, total: resultado.rowCount ?? 0 };
    } catch (erro) {
      throw registrarFalha(rotulo, inicio, erro);
    }
  };

  // Metodos com generico proprio, nao arrow functions: a arrow herdaria o `L`
  // do escopo e o tipo da linha se perderia em QueryResultRow.
  const transacao: Transacao = {
    async consulta<L extends QueryResultRow>(
      rotulo: string,
      sql: string,
      parametros?: readonly unknown[],
    ): Promise<L[]> {
      return (await rodar<L>(rotulo, sql, parametros)).linhas;
    },
    async consultaUma<L extends QueryResultRow>(
      rotulo: string,
      sql: string,
      parametros?: readonly unknown[],
    ): Promise<L | null> {
      const { linhas } = await rodar<L>(rotulo, sql, parametros);
      if (linhas.length > 1) {
        throw new Error(`consulta "${rotulo}" devolveu ${linhas.length} linhas, esperava no maximo 1`);
      }
      return linhas[0] ?? null;
    },
    async executa(rotulo: string, sql: string, parametros?: readonly unknown[]): Promise<number> {
      return (await rodar(rotulo, sql, parametros)).total;
    },
  };

  try {
    await cliente.query("begin");
    const resultado = await executar(transacao);
    await cliente.query("commit");
    return resultado;
  } catch (erro) {
    try {
      await cliente.query("rollback");
    } catch {
      // A conexao pode ja estar morta; o erro original e o que importa.
    }
    console.error(`[bd] transacao ${identificador} revertida`);
    throw erro;
  } finally {
    cliente.release();
  }
}

function duracaoMs(inicio: number): number {
  return Math.round(performance.now() - inicio);
}

function registrarSucesso(identificador: string, inicio: number, linhas: number): void {
  console.log(`[bd] ${identificador} ${duracaoMs(inicio)}ms ${linhas} linhas`);
}

function registrarFalha(identificador: string, inicio: number, erro: unknown): ErroBanco {
  const codigo = codigoPostgres(erro);
  const constraint = nomeConstraint(erro);
  console.error(
    `[bd] ${identificador} FALHOU ${duracaoMs(inicio)}ms codigo=${codigo}` +
      (constraint ? ` constraint=${constraint}` : ""),
  );
  return new ErroBanco(identificador, codigo, constraint);
}
