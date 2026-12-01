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
 * Este arquivo e a segunda excecao ao primeiro parametro: e ele que PRODUZ o
 * `profissionalId` que as demais funcoes exigem. A busca aqui e pelo hash do
 * token, um segredo de 256 bits que o cliente prova possuir — nao ha id de
 * profissional em que filtrar antes de a sessao ser resolvida.
 *
 * ATENCAO: `sessao_login` e a sessao de AUTENTICACAO. A sessao terapeutica e a
 * tabela `sessao`, tratada em outro arquivo. Nunca misturar as duas.
 */

import { consultaUma, executa } from "./consulta";

export type SessaoComProfissional = {
  id: string;
  profissionalId: string;
  expiraEm: Date;
  nome: string;
  email: string;
  ativo: boolean;
  trocarSenha: boolean;
};

export async function criar(
  profissionalId: string,
  tokenHash: string,
  expiraEm: Date,
): Promise<void> {
  await executa(
    "sessaoLogin.criar",
    `insert into sessao_login (profissional_id, token_hash, expira_em)
     values ($1, $2, $3)`,
    [profissionalId, tokenHash, expiraEm],
  );
}

/**
 * Devolve a sessao so se ainda estiver valida. Expiracao e conta desativada
 * entram no WHERE de proposito: se a filtragem ficasse em JavaScript, um `if`
 * esquecido no chamador viraria acesso liberado. Aqui a linha simplesmente nao
 * volta.
 */
export function buscarValidaPorTokenHash(tokenHash: string): Promise<SessaoComProfissional | null> {
  return consultaUma<SessaoComProfissional>(
    "sessaoLogin.buscarValidaPorTokenHash",
    `select s.id,
            s.profissional_id as "profissionalId",
            s.expira_em       as "expiraEm",
            p.nome,
            p.email,
            p.ativo,
            p.trocar_senha    as "trocarSenha"
     from sessao_login s
     join profissional p on p.id = s.profissional_id
     where s.token_hash = $1
       and s.expira_em > now()
       and p.ativo = true`,
    [tokenHash],
  );
}

export async function renovar(id: string, expiraEm: Date): Promise<void> {
  await executa("sessaoLogin.renovar", `update sessao_login set expira_em = $2 where id = $1`, [
    id,
    expiraEm,
  ]);
}

export async function apagarPorTokenHash(tokenHash: string): Promise<void> {
  await executa("sessaoLogin.apagarPorTokenHash", `delete from sessao_login where token_hash = $1`, [
    tokenHash,
  ]);
}

/** Higiene: sessoes vencidas nao servem para nada e sao dado a mais guardado. */
export function apagarExpiradas(): Promise<number> {
  return executa("sessaoLogin.apagarExpiradas", `delete from sessao_login where expira_em <= now()`);
}
