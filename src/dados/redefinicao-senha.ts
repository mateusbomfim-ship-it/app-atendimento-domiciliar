/**
 * "Esqueci a senha": pedidos de redefinicao.
 *
 * Como `sessao-login.ts`, este arquivo e excecao ao `profissionalId` como
 * primeiro parametro: quem chega aqui nao esta logado. A busca e pelo hash de um
 * token de 256 bits que so o dono do e-mail recebeu, e nenhuma funcao daqui le
 * dado clinico.
 */

import { consultaUma, emTransacao } from "./consulta";

/** Cria o pedido e invalida os anteriores ainda nao usados: so o link mais novo vale. */
export function criar(profissionalId: string, tokenHash: string, expiraEm: Date): Promise<void> {
  return emTransacao("redefinicaoSenha.criar", async (tx) => {
    await tx.executa(
      "redefinicaoSenha.invalidarAnteriores",
      `delete from redefinicao_senha where profissional_id = $1 and usado_em is null`,
      [profissionalId],
    );
    await tx.executa(
      "redefinicaoSenha.inserir",
      `insert into redefinicao_senha (profissional_id, token_hash, expira_em) values ($1, $2, $3)`,
      [profissionalId, tokenHash, expiraEm],
    );
  });
}

/** Para a pagina decidir entre mostrar o formulario ou "link invalido". Nao consome. */
export async function estaValido(tokenHash: string): Promise<boolean> {
  const linha = await consultaUma<{ id: string }>(
    "redefinicaoSenha.estaValido",
    `select r.id
       from redefinicao_senha r
       join profissional p on p.id = r.profissional_id
      where r.token_hash = $1 and r.usado_em is null and r.expira_em > now() and p.ativo`,
    [tokenHash],
  );
  return linha !== null;
}

/**
 * Consome o token e grava a senha nova, tudo ou nada.
 *
 * O UPDATE com `usado_em is null` no WHERE e o que torna o link de uso unico:
 * dois envios simultaneos do mesmo link, so um encontra a linha ainda livre.
 *
 * Derruba todas as sessoes da conta: quem pediu a redefinicao pode estar
 * justamente tirando de dentro alguem que sabia a senha antiga.
 */
export function redefinir(tokenHash: string, senhaHash: string): Promise<boolean> {
  return emTransacao("redefinicaoSenha.redefinir", async (tx) => {
    const pedido = await tx.consultaUma<{ profissionalId: string }>(
      "redefinicaoSenha.consumir",
      `update redefinicao_senha r
          set usado_em = now()
         from profissional p
        where p.id = r.profissional_id
          and r.token_hash = $1 and r.usado_em is null and r.expira_em > now() and p.ativo
       returning r.profissional_id as "profissionalId"`,
      [tokenHash],
    );
    if (!pedido) return false;

    await tx.executa(
      "redefinicaoSenha.gravarSenha",
      `update profissional set senha_hash = $2, trocar_senha = false where id = $1`,
      [pedido.profissionalId, senhaHash],
    );
    await tx.executa(
      "redefinicaoSenha.encerrarSessoes",
      `delete from sessao_login where profissional_id = $1`,
      [pedido.profissionalId],
    );
    return true;
  });
}
