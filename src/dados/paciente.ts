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
 * Aqui a regra vale sem excecao: `profissional_id = $1` esta em TODAS as queries
 * deste arquivo, inclusive nas de escrita. Buscar por id sem o dono devolveria
 * prontuario alheio; atualizar sem o dono deixaria editar prontuario alheio.
 *
 * NAO EXISTE FUNCAO DE DELETE NESTE ARQUIVO, de proposito. O dever de guarda do
 * prontuario proibe apagar. Tirar de circulacao e `inativar()`. A remocao de
 * identificacao e a anonimizacao (regra 12), um fluxo proprio ainda por escrever.
 */

import { consulta, consultaUma, emTransacao, executa } from "./consulta";

export type SituacaoPaciente = "ativo" | "alta" | "inativo" | "anonimizado";

export type Paciente = {
  id: string;
  // nome e endereco sao nullable: a anonimizacao os apaga preservando o clinico.
  nome: string | null;
  dataNascimento: Date;
  endereco: string | null;
  consentimentoEm: Date | null;
  consentimentoImagemEm: Date | null;
  situacao: SituacaoPaciente;
  /** numeric chega como texto ("150.00"); nulo quando nao ha valor combinado. */
  valorSessao: string | null;
  anonimizadoEm: Date | null;
  criadoEm: Date;
};

const CAMPOS = `
  id,
  nome,
  data_nascimento          as "dataNascimento",
  endereco,
  consentimento_em         as "consentimentoEm",
  consentimento_imagem_em  as "consentimentoImagemEm",
  situacao,
  valor_sessao             as "valorSessao",
  anonimizado_em           as "anonimizadoEm",
  criado_em                as "criadoEm"
`;

/**
 * `%` e `_` sao curingas do LIKE. Sem escapar, digitar "%" na busca casaria com
 * todo mundo — dentro do proprio escopo, entao nao vaza nada, mas nao e busca.
 * A barra invertida e o escape padrao do LIKE no Postgres, e precisa vir
 * primeiro para nao escapar as barras que a propria funcao introduz.
 */
function escaparLike(termo: string): string {
  return termo.replace(/\\/g, "\\\\").replace(/%/g, "\\%").replace(/_/g, "\\_");
}

export function listar(
  profissionalId: string,
  opcoes: { busca?: string; incluirInativos?: boolean } = {},
): Promise<Paciente[]> {
  const busca = opcoes.busca?.trim();
  return consulta<Paciente>(
    "paciente.listar",
    `select ${CAMPOS}
       from paciente
      where profissional_id = $1
        and ($2::boolean or situacao = 'ativo')
        and ($3::text is null or nome ilike '%' || $3 || '%')
      order by nome asc nulls last`,
    [profissionalId, opcoes.incluirInativos ?? false, busca ? escaparLike(busca) : null],
  );
}

export function buscarPorId(profissionalId: string, pacienteId: string): Promise<Paciente | null> {
  return consultaUma<Paciente>(
    "paciente.buscarPorId",
    `select ${CAMPOS} from paciente where id = $2 and profissional_id = $1`,
    [profissionalId, pacienteId],
  );
}

/**
 * `consentimento_em` recebe now() porque o cadastro so chega aqui com o
 * checkbox marcado — quem exige isso e `criarPaciente`. A autorizacao de
 * imagem e separada e opcional.
 */
export async function criar(
  profissionalId: string,
  dados: {
    nome: string;
    dataNascimento: string;
    endereco: string;
    autorizaImagem?: boolean;
    valorSessao?: string | null;
  },
): Promise<Paciente> {
  const linha = await consultaUma<Paciente>(
    "paciente.criar",
    `insert into paciente (profissional_id, nome, data_nascimento, endereco, consentimento_em, consentimento_imagem_em, valor_sessao)
     values ($1, $2, $3, $4, now(), case when $5::boolean then now() end, $6)
     returning ${CAMPOS}`,
    [
      profissionalId,
      dados.nome,
      dados.dataNascimento,
      dados.endereco,
      dados.autorizaImagem ?? false,
      dados.valorSessao ?? null,
    ],
  );
  if (!linha) throw new Error("insert de paciente nao devolveu linha");
  return linha;
}

/**
 * Nao toca em `consentimento_em`: a data e a do momento do cadastro e nao pode
 * ser reescrita por um salvamento posterior.
 *
 * Devolve `null` quando o paciente nao existe OU nao e do profissional — os dois
 * casos sao indistinguiveis de proposito, e viram 404 na tela. Paciente
 * anonimizado tambem devolve `null`: gravar nome ou endereco o reidentificaria
 * (e o CHECK `paciente_anonimizado_coerente` recusaria com erro 500).
 */
export function atualizar(
  profissionalId: string,
  pacienteId: string,
  dados: {
    nome: string;
    dataNascimento: string;
    endereco: string;
    autorizaImagem?: boolean;
    valorSessao?: string | null;
  },
): Promise<Paciente | null> {
  // Autorizacao de imagem: manter marcada preserva a data original (coalesce);
  // desmarcar revoga e so impede fotos novas — as ja registradas ficam no
  // prontuario. `undefined` nao mexe na coluna.
  return consultaUma<Paciente>(
    "paciente.atualizar",
    `update paciente
        set nome = $3, data_nascimento = $4, endereco = $5, valor_sessao = $7,
            consentimento_imagem_em = case
              when $6::boolean is null then consentimento_imagem_em
              when $6::boolean then coalesce(consentimento_imagem_em, now())
              else null
            end
      where id = $2 and profissional_id = $1 and situacao <> 'anonimizado'
      returning ${CAMPOS}`,
    [
      profissionalId,
      pacienteId,
      dados.nome,
      dados.dataNascimento,
      dados.endereco,
      dados.autorizaImagem ?? null,
      dados.valorSessao ?? null,
    ],
  );
}

/** Nunca DELETE. Devolve `true` se alguma linha mudou. */
export async function inativar(profissionalId: string, pacienteId: string): Promise<boolean> {
  const linhas = await executa(
    "paciente.inativar",
    `update paciente set situacao = 'inativo'
      where id = $2 and profissional_id = $1 and situacao <> 'anonimizado'`,
    [profissionalId, pacienteId],
  );
  return linhas > 0;
}

export async function reativar(profissionalId: string, pacienteId: string): Promise<boolean> {
  const linhas = await executa(
    "paciente.reativar",
    `update paciente set situacao = 'ativo'
      where id = $2 and profissional_id = $1 and situacao <> 'anonimizado'`,
    [profissionalId, pacienteId],
  );
  return linhas > 0;
}

/**
 * ANONIMIZACAO (regra 12) — apaga a identificacao e preserva o registro clinico.
 *
 * Sai: nome e endereco do paciente, nome e telefone dos responsaveis, todas as
 * fotos e todas as assinaturas.
 * Fica: avaliacao, objetivos, sessoes e medicoes, agora sem dono identificavel.
 *
 * Tudo numa transacao. Pela metade seria pior que nao ter feito: paciente
 * marcado como anonimizado com nome preenchido nem passa pelo CHECK
 * `paciente_anonimizado_coerente`, e apagar o nome sem apagar o telefone do
 * responsavel deixa o caminho de volta aberto.
 *
 * Devolve as chaves do storage para o chamador apagar. O banco nao alcanca o
 * disco nem o bucket: as linhas somem aqui, e os bytes so somem quando alguem
 * apagar de fato. Por isso existe a rotina de orfaos.
 *
 * Nao apaga `sessao`: a assinatura vai embora, mas a sessao terapeutica e
 * prontuario.
 *
 * Depois daqui, responsavel, foto e assinatura recusam escrita nova para este
 * paciente (`situacao <> 'anonimizado'` em cada INSERT/UPDATE) — senao a
 * identificacao voltaria por uma Server Action chamada direto.
 */
export async function anonimizar(
  profissionalId: string,
  pacienteId: string,
): Promise<{ anonimizado: boolean; chavesParaApagar: string[] }> {
  return emTransacao("paciente.anonimizar", async (tx) => {
    const alvo = await tx.consultaUma<{ id: string }>(
      "paciente.anonimizar.travar",
      // FOR UPDATE segura a linha ate o commit: duas anonimizacoes simultaneas
      // nao se atropelam.
      `select id from paciente
        where id = $2 and profissional_id = $1 and situacao <> 'anonimizado'
        for update`,
      [profissionalId, pacienteId],
    );
    if (!alvo) return { anonimizado: false, chavesParaApagar: [] };

    const fotos = await tx.consulta<{ chave: string }>(
      "paciente.anonimizar.apagarFotos",
      `delete from foto_sessao f
        using sessao s
        where s.id = f.sessao_id and s.paciente_id = $1
       returning f.caminho_arquivo as chave`,
      [pacienteId],
    );

    const assinaturas = await tx.consulta<{ chave: string }>(
      "paciente.anonimizar.apagarAssinaturas",
      `delete from assinatura_sessao a
        using sessao s
        where s.id = a.sessao_id and s.paciente_id = $1
       returning a.caminho_arquivo as chave`,
      [pacienteId],
    );

    await tx.executa(
      "paciente.anonimizar.responsaveis",
      `update responsavel set nome = null, telefone = null where paciente_id = $1`,
      [pacienteId],
    );

    await tx.executa(
      "paciente.anonimizar.paciente",
      `update paciente
          set nome = null, endereco = null, consentimento_imagem_em = null,
              situacao = 'anonimizado', anonimizado_em = now()
        where id = $1`,
      [pacienteId],
    );

    return {
      anonimizado: true,
      chavesParaApagar: [...fotos, ...assinaturas].map((linha) => linha.chave),
    };
  });
}

/**
 * EXCLUSAO FISICA — apaga tudo, inclusive o prontuario.
 *
 * Fluxo separado da anonimizacao e sujeito a dupla confirmacao (regra 12),
 * conferida em `excluirPaciente` (app/app/pacientes/acoes.ts).
 *
 * A ORDEM AQUI NAO E DETALHE. `assinatura_sessao.responsavel_id` e
 * `registro.objetivo_id` sao RESTRICT: apagar o paciente direto cascateia para
 * responsavel e objetivo e o banco recusa com 23503 enquanto assinatura e
 * medicao existirem. Apagar `sessao` primeiro resolve — o cascade dela leva
 * registro, foto e assinatura, liberando o resto.
 */
export async function excluirFisicamente(
  profissionalId: string,
  pacienteId: string,
): Promise<{ excluido: boolean; chavesParaApagar: string[] }> {
  return emTransacao("paciente.excluirFisicamente", async (tx) => {
    const alvo = await tx.consultaUma<{ id: string }>(
      "paciente.excluir.travar",
      `select id from paciente where id = $2 and profissional_id = $1 for update`,
      [profissionalId, pacienteId],
    );
    if (!alvo) return { excluido: false, chavesParaApagar: [] };

    const chaves = await tx.consulta<{ chave: string }>(
      "paciente.excluir.chaves",
      `select f.caminho_arquivo as chave
         from foto_sessao f join sessao s on s.id = f.sessao_id
        where s.paciente_id = $1
       union all
       select a.caminho_arquivo as chave
         from assinatura_sessao a join sessao s on s.id = a.sessao_id
        where s.paciente_id = $1`,
      [pacienteId],
    );

    // Sessao primeiro: o cascade dela desarma os RESTRICT.
    await tx.executa("paciente.excluir.sessoes", `delete from sessao where paciente_id = $1`, [
      pacienteId,
    ]);
    await tx.executa("paciente.excluir.paciente", `delete from paciente where id = $1`, [
      pacienteId,
    ]);

    return { excluido: true, chavesParaApagar: chaves.map((linha) => linha.chave) };
  });
}
