/**
 * REGRA DE ISOLAMENTO POR PROFISSIONAL — obrigatoria em todo arquivo de src/dados/
 *
 * Toda funcao deste diretorio que le ou escreve `paciente`, `objetivo`, `sessao`
 * ou `registro` recebe `profissionalId` como PRIMEIRO parametro e usa esse valor
 * no WHERE, sempre parametrizado ($1).
 *
 * Caminho ate o dono: assinatura_sessao -> sessao -> paciente -> profissional.
 *
 * O `responsavel_id` vem da tela, entao e conferido contra o MESMO paciente da
 * sessao dentro do INSERT. Sem isso daria para registrar que o responsavel de
 * outro paciente assinou esta sessao — e a assinatura e prova de quem assinou.
 */

import { consulta, consultaUma, executa } from "./consulta";

export type AssinaturaSessao = {
  id: string;
  sessaoId: string;
  responsavelId: string;
  caminhoArquivo: string;
  assinadoEm: Date;
  responsavelNome: string | null;
};

const CAMPOS = `
  a.id,
  a.sessao_id       as "sessaoId",
  a.responsavel_id  as "responsavelId",
  a.caminho_arquivo as "caminhoArquivo",
  a.assinado_em     as "assinadoEm",
  r.nome            as "responsavelNome"
`;

export function listarPorSessao(
  profissionalId: string,
  sessaoId: string,
): Promise<AssinaturaSessao[]> {
  return consulta<AssinaturaSessao>(
    "assinaturaSessao.listarPorSessao",
    `select ${CAMPOS}
       from assinatura_sessao a
       join responsavel r on r.id = a.responsavel_id
       join sessao s      on s.id = a.sessao_id
       join paciente p    on p.id = s.paciente_id
      where a.sessao_id = $2 and p.profissional_id = $1
      order by a.assinado_em asc`,
    [profissionalId, sessaoId],
  );
}

export function criar(
  profissionalId: string,
  sessaoId: string,
  responsavelId: string,
  caminhoArquivo: string,
): Promise<AssinaturaSessao | null> {
  return consultaUma<AssinaturaSessao>(
    "assinaturaSessao.criar",
    `with inserida as (
       insert into assinatura_sessao (sessao_id, responsavel_id, caminho_arquivo, assinado_em)
       select s.id, r.id, $4, now()
         from sessao s
         join paciente p    on p.id = s.paciente_id
         join responsavel r on r.id = $3 and r.paciente_id = s.paciente_id
        where s.id = $2 and p.profissional_id = $1 and s.checkout_em is null
          and p.situacao <> 'anonimizado'
       returning *
     )
     select ${CAMPOS}
       from inserida a
       join responsavel r on r.id = a.responsavel_id`,
    [profissionalId, sessaoId, responsavelId, caminhoArquivo],
  );
}

/**
 * So para desfazer um `criar` cujo arquivo nao chegou ao storage. Assinatura
 * valida nao e apagada pela tela: e prova de que a sessao aconteceu.
 */
export async function remover(profissionalId: string, assinaturaId: string): Promise<boolean> {
  const linhas = await executa(
    "assinaturaSessao.remover",
    `delete from assinatura_sessao a
      using sessao s, paciente p
      where a.id = $2
        and s.id = a.sessao_id
        and p.id = s.paciente_id
        and p.profissional_id = $1`,
    [profissionalId, assinaturaId],
  );
  return linhas > 0;
}

export function buscarPorCaminho(
  profissionalId: string,
  caminhoArquivo: string,
): Promise<{ existe: boolean } | null> {
  return consultaUma<{ existe: boolean }>(
    "assinaturaSessao.buscarPorCaminho",
    `select true as existe
       from assinatura_sessao a
       join sessao s   on s.id = a.sessao_id
       join paciente p on p.id = s.paciente_id
      where a.caminho_arquivo = $2 and p.profissional_id = $1`,
    [profissionalId, caminhoArquivo],
  );
}
