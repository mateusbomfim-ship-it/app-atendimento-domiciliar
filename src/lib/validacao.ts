import { z } from "zod";

const SENHA_MINIMA = 10;

// `.trim()` antes de validar: espaco colado no fim do e-mail e erro comum de
// autocomplete no celular e criaria uma conta inalcancavel no login.
// A normalizacao (trim + lowercase) precisa acontecer ANTES da validacao, por
// isso o pipe: o formato so e conferido sobre o valor ja limpo, e o que sai do
// parse e exatamente o que vai para o banco.
const email = z
  .string()
  .trim()
  .toLowerCase()
  .pipe(z.email("e-mail inválido").max(254));

const texto = (rotulo: string, max = 200) =>
  z.string().trim().min(1, `informe ${rotulo}`).max(max);

// Sem limite superior baixo, mas com teto: Argon2 sobre entrada gigante e
// um vetor de negacao de servico barato.
const senhaNova = z
  .string()
  .min(SENHA_MINIMA, `a senha precisa de pelo menos ${SENHA_MINIMA} caracteres`)
  .max(200, "senha longa demais");

/** Codigo gravado no banco -> rotulo da tela. A migration tem um check com os mesmos codigos. */
export const ESPECIALIDADES = {
  terapeuta_ocupacional: "Terapeuta ocupacional",
  fisioterapeuta: "Fisioterapeuta",
  fonoaudiologo: "Fonoaudiólogo",
  psicologo: "Psicólogo",
  medico: "Médico",
  outro: "Outro",
} as const;

export type Especialidade = keyof typeof ESPECIALIDADES;

const especialidade = z.enum(
  Object.keys(ESPECIALIDADES) as [Especialidade, ...Especialidade[]],
  "escolha a especialidade",
);

const camposProfissional = z.object({
  nome: texto("o nome"),
  registroConselho: texto("o registro do conselho", 40),
  especialidade,
  // O campo vai no POST mesmo escondido; so vale quando a escolha e "outro".
  especialidadeOutra: z.string().trim().max(100, "use até 100 caracteres").nullish(),
});

/** "Outro" exige o texto; qualquer outra escolha descarta o texto. */
function comEspecialidadeOutra<T extends z.ZodType<z.infer<typeof camposProfissional>>>(esquema: T) {
  return esquema
    .refine((dados) => dados.especialidade !== "outro" || Boolean(dados.especialidadeOutra), {
      message: "informe a especialidade",
      path: ["especialidadeOutra"],
    })
    .transform((dados) => ({
      ...(dados as z.infer<T>),
      especialidadeOutra: dados.especialidade === "outro" ? dados.especialidadeOutra! : null,
    }));
}

export const esquemaCadastro = comEspecialidadeOutra(camposProfissional.extend({ email, senha: senhaNova }));

/** Cadastro vindo do Google: e-mail e identidade saem do cookie assinado, nao do formulario. */
export const esquemaCadastroGoogle = comEspecialidadeOutra(camposProfissional);

export const esquemaEsqueciSenha = z.object({ email });

/** Token do link de redefinicao: 32 bytes em base64url, como `pedirRedefinicao` gera. */
export const esquemaTokenRedefinicao = z.string().regex(/^[A-Za-z0-9_-]{43}$/);

/** Troca de senha temporaria e redefinicao por e-mail. */
export const esquemaNovaSenha = z
  .object({ senha: senhaNova, confirmacao: z.string() })
  .refine((dados) => dados.senha === dados.confirmacao, {
    message: "as senhas não conferem",
    path: ["confirmacao"],
  });

export const esquemaEntrar = z.object({
  email,
  // No login nao se valida forca de senha: a regra de tamanho minima mudou uma
  // vez e contas antigas continuariam validas. Aqui so interessa nao estar vazia.
  senha: z.string().min(1, "informe a senha").max(200),
});

export type DadosCadastro = z.infer<typeof esquemaCadastro>;
export type DadosEntrar = z.infer<typeof esquemaEntrar>;

/**
 * Todo id que chega pela URL passa por aqui antes de virar parametro de query.
 * Sem isso, `/app/pacientes/qualquer-coisa` chega no Postgres e volta como erro
 * 22P02 (uuid invalido) — barulho de log e 500 no lugar de 404.
 */
export const esquemaId = z.uuid("identificador inválido");

// Aceita so o formato do <input type="date">. A data e mantida como texto ate o
// Postgres: converter para Date no JavaScript aqui reintroduziria o fuso.
const dataISO = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "informe a data de nascimento")
  .refine((valor) => {
    const [ano, mes, dia] = valor.split("-").map(Number);
    const data = new Date(Date.UTC(ano, mes - 1, dia));
    // Rejeita 2025-02-30, que o regex deixa passar e o JS "corrige" para marco.
    return (
      data.getUTCFullYear() === ano && data.getUTCMonth() === mes - 1 && data.getUTCDate() === dia
    );
  }, "data inválida")
  .refine((valor) => valor <= new Date().toISOString().slice(0, 10), "data no futuro")
  .refine((valor) => valor >= "1900-01-01", "data muito antiga");

export const esquemaPaciente = z.object({
  nome: texto("o nome do paciente"),
  dataNascimento: dataISO,
  endereco: texto("o endereço", 300),
  // Checkbox: marcado chega "on", desmarcado nem chega no FormData.
  autorizaImagem: z.unknown().transform((valor) => valor === "on"),
});

/**
 * Checkbox desmarcado nao aparece no FormData — chega `null`, nao `false`.
 * Por isso a checagem e sobre `unknown` e nao sobre `boolean`.
 */
export const esquemaConsentimento = z
  .unknown()
  .refine((valor) => valor === "on", "é obrigatório registrar o consentimento");

export const esquemaPacienteNovo = esquemaPaciente.extend({
  consentimento: esquemaConsentimento,
});

export const esquemaResponsavel = z.object({
  nome: texto("o nome do responsável"),
  telefone: texto("o telefone", 30),
  parentesco: texto("o parentesco", 40),
});

export type DadosPaciente = z.infer<typeof esquemaPaciente>;
export type DadosResponsavel = z.infer<typeof esquemaResponsavel>;

/**
 * Avaliacao tem dois esquemas para o mesmo formulario, e a diferenca e o ponto
 * inteiro do rascunho:
 *
 * - RASCUNHO aceita campo vazio. Autossave nao pode reclamar de texto pela
 *   metade enquanto a pessoa ainda esta escrevendo.
 * - CONCLUSAO exige as quatro secoes preenchidas.
 *
 * O teto de 20 mil caracteres existe nos dois: sao campos de texto livre que
 * chegam por POST, e sem limite viram um jeito barato de encher o disco.
 */
const textoLongoOpcional = z.string().max(20_000, "texto longo demais");
const textoLongoObrigatorio = (rotulo: string) =>
  z.string().trim().min(1, `preencha ${rotulo}`).max(20_000, "texto longo demais");

export const esquemaAvaliacaoRascunho = z.object({
  realizadaEm: dataISO,
  demanda: textoLongoOpcional,
  historico: textoLongoOpcional,
  observacaoClinica: textoLongoOpcional,
  hipotese: textoLongoOpcional,
});

export const esquemaAvaliacaoConclusao = z.object({
  realizadaEm: dataISO,
  demanda: textoLongoObrigatorio("a demanda"),
  historico: textoLongoObrigatorio("o histórico"),
  observacaoClinica: textoLongoObrigatorio("a observação clínica"),
  hipotese: textoLongoObrigatorio("a hipótese"),
});

export const esquemaTipoMedida = z.enum(["escala_1_5", "percentual", "binario"], {
  error: "escolha o tipo de medida",
});

export const esquemaStatusObjetivo = z.enum(["ativo", "atingido", "suspenso"], {
  error: "status inválido",
});

/**
 * Limite de objetivos ativos por paciente.
 *
 * Mora aqui, e nao em src/dados/objetivo.ts, porque a tela precisa do numero
 * para desabilitar o botao e escrever "3 de 8". Importar um valor daquele
 * modulo num Client Component arrastaria o driver `pg` para o bundle do
 * navegador — o build recusa, e com razao.
 */
export const MAX_OBJETIVOS_ATIVOS = 8;

/** Faixa que cada tipo de medida aceita, tanto na meta quanto no registro. */
export const FAIXA_POR_TIPO_MEDIDA = {
  escala_1_5: { minimo: 1, maximo: 5, descricao: "um número de 1 a 5" },
  percentual: { minimo: 0, maximo: 100, descricao: "um número de 0 a 100" },
  binario: { minimo: 0, maximo: 1, descricao: "0 para não ou 1 para sim" },
} as const;

/**
 * A meta so faz sentido dentro da escala do proprio tipo de medida: meta 87 num
 * objetivo de escala 1 a 5 deixaria o acompanhamento sem referencia.
 *
 * A checagem cruza dois campos, por isso vem depois do objeto, num superRefine —
 * `metaValor` sozinho nao sabe qual e o `tipoMedida`.
 */
export const esquemaObjetivo = z
  .object({
    descricao: texto("a descrição do objetivo", 500),
    tipoMedida: esquemaTipoMedida,
    // Campo opcional: string vazia vira null, nao 0. Zero e uma meta legitima.
    metaValor: z
      .string()
      .trim()
      .transform((valor) => (valor === "" ? null : valor))
      .refine(
        (valor) => valor === null || /^\d{1,8}([.,]\d{1,2})?$/.test(valor),
        "meta inválida — use número, com até duas casas decimais",
      )
      .transform((valor) => valor?.replace(",", ".") ?? null),
  })
  .superRefine((dados, contexto) => {
    if (dados.metaValor === null) return;

    const faixa = FAIXA_POR_TIPO_MEDIDA[dados.tipoMedida];
    const numero = Number(dados.metaValor);

    const foraDaFaixa = numero < faixa.minimo || numero > faixa.maximo;
    const naoInteiroEmBinario = dados.tipoMedida === "binario" && !Number.isInteger(numero);

    if (foraDaFaixa || naoInteiroEmBinario) {
      contexto.addIssue({
        code: "custom",
        path: ["metaValor"],
        message: `para este tipo de medida a meta precisa ser ${faixa.descricao}`,
      });
    }
  });

export type ConteudoAvaliacaoValidado = z.infer<typeof esquemaAvaliacaoConclusao>;
export type DadosObjetivo = z.infer<typeof esquemaObjetivo>;

/**
 * Texto opcional que vira NULL quando vazio. Observacao e orientacao ficam em
 * branco na maioria das sessoes rapidas, e string vazia no banco e pior que
 * NULL: obriga todo leitor a testar as duas coisas.
 */
const textoOpcional = (max: number) =>
  z
    .string()
    .max(max, "texto longo demais")
    .transform((valor) => {
      const limpo = valor.trim();
      return limpo === "" ? null : limpo;
    });

export const esquemaTextosSessao = z.object({
  observacao: textoOpcional(20_000),
  orientacaoCasa: textoOpcional(20_000),
});

export const esquemaLegendaFoto = textoOpcional(200);

/**
 * O valor medido chega como texto do formulario. A faixa depende do
 * `tipo_medida` do objetivo, que so o servidor conhece com certeza — por isso
 * aqui se valida so o formato, e a faixa e conferida no INSERT, com o objetivo
 * em maos.
 */
export const esquemaValorRegistro = z
  .string()
  .trim()
  .regex(/^\d{1,3}([.,]\d{1,2})?$/, "valor inválido")
  .transform((valor) => valor.replace(",", "."));

export const esquemaNotaRegistro = textoOpcional(1000);

/**
 * Achata os problemas do Zod em `campo -> primeira mensagem`, que e o formato
 * que os formularios consomem. So a primeira por campo: empilhar tres avisos no
 * mesmo input nao ajuda ninguem.
 */
export function coletarErros(erro: z.ZodError): Record<string, string> {
  const porCampo: Record<string, string> = {};
  for (const problema of erro.issues) {
    const campo = String(problema.path[0] ?? "");
    porCampo[campo] ??= problema.message;
  }
  return porCampo;
}
