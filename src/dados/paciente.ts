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

import { consulta, consultaUma, executa } from "./consulta";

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
 * checkbox marcado — quem exige isso e `esquemaPacienteNovo`.
 */
export async function criar(
  profissionalId: string,
  dados: { nome: string; dataNascimento: string; endereco: string },
): Promise<Paciente> {
  const linha = await consultaUma<Paciente>(
    "paciente.criar",
    `insert into paciente (profissional_id, nome, data_nascimento, endereco, consentimento_em)
     values ($1, $2, $3, $4, now())
     returning ${CAMPOS}`,
    [profissionalId, dados.nome, dados.dataNascimento, dados.endereco],
  );
  if (!linha) throw new Error("insert de paciente nao devolveu linha");
  return linha;
}

/**
 * Nao toca em `consentimento_em`: a data e a do momento do cadastro e nao pode
 * ser reescrita por um salvamento posterior.
 *
 * Devolve `null` quando o paciente nao existe OU nao e do profissional — os dois
 * casos sao indistinguiveis de proposito, e viram 404 na tela.
 */
export function atualizar(
  profissionalId: string,
  pacienteId: string,
  dados: { nome: string; dataNascimento: string; endereco: string },
): Promise<Paciente | null> {
  return consultaUma<Paciente>(
    "paciente.atualizar",
    `update paciente
        set nome = $3, data_nascimento = $4, endereco = $5
      where id = $2 and profissional_id = $1
      returning ${CAMPOS}`,
    [profissionalId, pacienteId, dados.nome, dados.dataNascimento, dados.endereco],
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
