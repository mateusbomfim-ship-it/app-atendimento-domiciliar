/**
 * REGRA DE ISOLAMENTO POR PROFISSIONAL — obrigatoria em todo arquivo de src/dados/
 *
 * Toda funcao deste diretorio que le ou escreve `paciente`, `objetivo`, `sessao`
 * ou `registro` recebe `profissionalId` como PRIMEIRO parametro e usa esse valor
 * no WHERE, sempre parametrizado ($1).
 *
 * Caminho ate o dono: foto_sessao -> sessao -> paciente -> profissional.
 *
 * Regra 9: a foto so pode existir se o paciente tiver `consentimento_imagem_em`.
 * Isso esta no WHERE do INSERT, nao numa checagem da tela — assim nao ha como
 * uma rota nova gravar foto de paciente que nunca consentiu com imagem.
 */

import { consulta, consultaUma, emTransacao } from "./consulta";

/** Regra 11: no maximo 6 imagens por sessao. Aplicado dentro do INSERT, com a sessao travada. */
export const MAX_FOTOS_POR_SESSAO = 6;

export type FotoSessao = {
  id: string;
  sessaoId: string;
  caminhoArquivo: string;
  nomeOriginal: string;
  tamanhoBytes: number;
  mime: string;
  legenda: string | null;
  criadoEm: Date;
};

const CAMPOS = `
  f.id,
  f.sessao_id       as "sessaoId",
  f.caminho_arquivo as "caminhoArquivo",
  f.nome_original   as "nomeOriginal",
  f.tamanho_bytes   as "tamanhoBytes",
  f.mime,
  f.legenda,
  f.criado_em       as "criadoEm"
`;

export function listarPorSessao(profissionalId: string, sessaoId: string): Promise<FotoSessao[]> {
  return consulta<FotoSessao>(
    "fotoSessao.listarPorSessao",
    `select ${CAMPOS}
       from foto_sessao f
       join sessao s   on s.id = f.sessao_id
       join paciente p on p.id = s.paciente_id
      where f.sessao_id = $2 and p.profissional_id = $1
      order by f.criado_em asc`,
    [profissionalId, sessaoId],
  );
}

/**
 * Devolve `null` quando a sessao nao e do profissional, quando o paciente nao
 * consentiu com imagem, ou quando as 6 fotos ja foram usadas. O chamador
 * distingue os casos consultando a sessao.
 */
export function criar(
  profissionalId: string,
  sessaoId: string,
  dados: { caminhoArquivo: string; nomeOriginal: string; tamanhoBytes: number; mime: string },
): Promise<FotoSessao | null> {
  return emTransacao("fotoSessao.criar", async (tx) => {
    // Contar dentro do INSERT nao basta: dois envios simultaneos leem a mesma
    // contagem (5) e os dois gravam. Com a sessao travada, o segundo espera o
    // commit do primeiro e o INSERT dele ja conta 6.
    const sessao = await tx.consultaUma<{ id: string }>(
      "fotoSessao.criar.travar",
      `select s.id from sessao s
         join paciente p on p.id = s.paciente_id
        where s.id = $2 and p.profissional_id = $1
          for update of s`,
      [profissionalId, sessaoId],
    );
    if (!sessao) return null;

    return tx.consultaUma<FotoSessao>(
      "fotoSessao.criar",
      `with inserida as (
         insert into foto_sessao (sessao_id, caminho_arquivo, nome_original, tamanho_bytes, mime)
         select s.id, $3, $4, $5, $6
           from sessao s
           join paciente p on p.id = s.paciente_id
          where s.id = $2
            and p.profissional_id = $1
            and p.consentimento_imagem_em is not null
            and p.situacao <> 'anonimizado'
            and (select count(*) from foto_sessao f2
                  where f2.sessao_id = s.id) < ${MAX_FOTOS_POR_SESSAO}
         returning *
       )
       select ${CAMPOS} from inserida f`,
      [
        profissionalId,
        sessaoId,
        dados.caminhoArquivo,
        dados.nomeOriginal,
        dados.tamanhoBytes,
        dados.mime,
      ],
    );
  });
}

export function definirLegenda(
  profissionalId: string,
  fotoId: string,
  legenda: string | null,
): Promise<FotoSessao | null> {
  return consultaUma<FotoSessao>(
    "fotoSessao.definirLegenda",
    `with alterada as (
       update foto_sessao f
          set legenda = $3
         from sessao s, paciente p
        where f.id = $2
          and s.id = f.sessao_id
          and p.id = s.paciente_id
          and p.profissional_id = $1
       returning f.*
     )
     select ${CAMPOS} from alterada f`,
    [profissionalId, fotoId, legenda],
  );
}

/**
 * Apaga a linha e devolve o caminho, para o chamador apagar o arquivo em
 * seguida. A ordem importa: se o arquivo sumisse antes da linha e o DELETE
 * falhasse, sobraria registro apontando para nada.
 */
export function remover(profissionalId: string, fotoId: string): Promise<{ caminho: string } | null> {
  return consultaUma<{ caminho: string }>(
    "fotoSessao.remover",
    `with apagada as (
       delete from foto_sessao f
        using sessao s, paciente p
        where f.id = $2
          and s.id = f.sessao_id
          and p.id = s.paciente_id
          and p.profissional_id = $1
       returning f.caminho_arquivo
     )
     select caminho_arquivo as caminho from apagada`,
    [profissionalId, fotoId],
  );
}

/**
 * Usada pela rota que serve o arquivo. O identificador ja e imprevisivel, mas
 * isso nunca substitui a checagem de posse: sem o `p.profissional_id = $1`, um
 * caminho vazado valeria para qualquer conta.
 */
export function buscarPorCaminho(
  profissionalId: string,
  caminhoArquivo: string,
): Promise<{ mime: string } | null> {
  return consultaUma<{ mime: string }>(
    "fotoSessao.buscarPorCaminho",
    `select f.mime
       from foto_sessao f
       join sessao s   on s.id = f.sessao_id
       join paciente p on p.id = s.paciente_id
      where f.caminho_arquivo = $2 and p.profissional_id = $1`,
    [profissionalId, caminhoArquivo],
  );
}
