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
 * Este arquivo e uma das duas excecoes ao primeiro parametro, e por um motivo
 * estreito: `profissional` e a propria tabela de contas, nao dado clinico. Aqui
 * o id do profissional e o alvo da busca, nao o filtro dela. Nenhuma funcao
 * daqui devolve dado de paciente.
 */

import type { Especialidade } from "@/lib/validacao";
import { consultaUma, ErroBanco, executa } from "./consulta";
import { EmailJaCadastrado } from "@/lib/erros";

export type Profissional = {
  id: string;
  nome: string;
  email: string;
  registroConselho: string;
  especialidade: Especialidade;
  especialidadeOutra: string | null;
  ativo: boolean;
};

/** Só o login usa. O hash nunca sai junto do resto da aplicacao. Conta so com Google nao tem senha. */
export type ProfissionalComHash = Profissional & { senhaHash: string | null };

const CAMPOS = `
  id,
  nome,
  email,
  registro_conselho as "registroConselho",
  especialidade,
  especialidade_outra as "especialidadeOutra",
  ativo
`;

export async function criar(dados: {
  nome: string;
  registroConselho: string;
  especialidade: Especialidade;
  especialidadeOutra?: string | null;
  email: string;
  senhaHash: string | null;
  googleSub?: string | null;
}): Promise<Profissional> {
  try {
    const linha = await consultaUma<Profissional>(
      "profissional.criar",
      `insert into profissional (nome, registro_conselho, especialidade, especialidade_outra, email, senha_hash, google_sub)
       values ($1, $2, $3, $4, $5, $6, $7)
       returning ${CAMPOS}`,
      [
        dados.nome,
        dados.registroConselho,
        dados.especialidade,
        dados.especialidadeOutra ?? null,
        dados.email,
        dados.senhaHash,
        dados.googleSub ?? null,
      ],
    );
    if (!linha) throw new Error("insert de profissional nao devolveu linha");
    return linha;
  } catch (erro) {
    // 23505 = unique_violation. A constraint diz qual: so o e-mail vira erro de
    // dominio, qualquer outra colisao continua sendo falha inesperada.
    if (erro instanceof ErroBanco && erro.codigo === "23505" && erro.constraint === "profissional_email_unico") {
      throw new EmailJaCadastrado();
    }
    throw erro;
  }
}

/**
 * `lower(email)` dos dois lados para bater com o indice unico. O Zod ja
 * normaliza a entrada, mas a query nao depende disso.
 */
export function buscarPorEmail(email: string): Promise<ProfissionalComHash | null> {
  return consultaUma<ProfissionalComHash>(
    "profissional.buscarPorEmail",
    `select ${CAMPOS}, senha_hash as "senhaHash"
     from profissional
     where lower(email) = lower($1)`,
    [email],
  );
}

/** Conta ja ligada a esta conta Google. */
export function buscarPorGoogleSub(sub: string): Promise<Profissional | null> {
  return consultaUma<Profissional>(
    "profissional.buscarPorGoogleSub",
    `select ${CAMPOS} from profissional where google_sub = $1`,
    [sub],
  );
}

/**
 * Liga a conta Google a um cadastro feito com senha. So grava se a conta ainda
 * nao tem Google: nunca troca um vinculo existente por outro.
 */
export async function vincularGoogle(id: string, sub: string): Promise<boolean> {
  const linhas = await executa(
    "profissional.vincularGoogle",
    `update profissional set google_sub = $2 where id = $1 and google_sub is null`,
    [id, sub],
  );
  return linhas > 0;
}

/**
 * Os dados do proprio profissional logado (o id vem da sessao, nunca do
 * cliente). Usado pelo relatorio, que precisa de especialidade e registro.
 */
export function buscarPorId(id: string): Promise<Profissional | null> {
  return consultaUma<Profissional>("profissional.buscarPorId", `select ${CAMPOS} from profissional where id = $1`, [id]);
}

/** Grava a senha nova e encerra a obrigacao de troca, na mesma escrita. */
export async function definirSenha(id: string, senhaHash: string): Promise<boolean> {
  const linhas = await executa(
    "profissional.definirSenha",
    `update profissional set senha_hash = $2, trocar_senha = false where id = $1`,
    [id, senhaHash],
  );
  return linhas > 0;
}
