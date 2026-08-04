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
 * Nenhum componente ou rota chama `pool.query` direto — todo acesso passa por
 * `consulta.ts`.
 */

import { Pool } from "pg";

// Este modulo abre socket para o banco. Se ele for parar num bundle de client
// component, e falha de arquitetura, nao um detalhe de runtime.
if (typeof window !== "undefined") {
  throw new Error("src/dados/conexao.ts nao pode ser importado no cliente");
}

const MAX_CONEXOES_PADRAO = 10;

declare global {
  // O dev server do Next reavalia os modulos a cada recompilacao. Sem guardar o
  // pool no globalThis, cada hot-reload abriria um pool novo e os antigos
  // ficariam com as conexoes presas ate estourar max_connections do Postgres.
  var __poolBd: Pool | undefined;
}

function criarPool(): Pool {
  const url = process.env.DATABASE_URL;
  if (!url) {
    throw new Error("DATABASE_URL nao definida — copie o .env.example para .env");
  }

  const max = Number(process.env.BD_MAX_CONEXOES) || MAX_CONEXOES_PADRAO;

  const pool = new Pool({
    connectionString: url,
    max,
    idleTimeoutMillis: 30_000,
    connectionTimeoutMillis: 5_000,
  });

  // Erro em conexao ociosa chega por aqui. Loga so o codigo: a mensagem do
  // Postgres pode carregar valor de coluna (regra 5).
  pool.on("error", (erro: unknown) => {
    console.error("[bd] erro em conexao ociosa", { codigo: codigoPostgres(erro) });
  });

  return pool;
}

export function obterPool(): Pool {
  globalThis.__poolBd ??= criarPool();
  return globalThis.__poolBd;
}

export function codigoPostgres(erro: unknown): string {
  if (typeof erro === "object" && erro !== null && "code" in erro) {
    const codigo = (erro as { code: unknown }).code;
    if (typeof codigo === "string") return codigo;
  }
  return "desconhecido";
}

// Nota sobre tipos: `numeric` chega do driver como string, e fica assim de
// proposito. Converter para `number` perderia precisao em `registro.valor` e
// `objetivo.meta_valor`. A conversao acontece na borda, na hora de exibir.

/** Usado em testes e scripts. O servidor de producao nao precisa chamar. */
export async function encerrarPool(): Promise<void> {
  const pool = globalThis.__poolBd;
  if (!pool) return;
  globalThis.__poolBd = undefined;
  await pool.end();
}
