import { hash, verify } from "@node-rs/argon2";

// 2 = Algorithm.Argon2id. O valor vai literal porque o pacote exporta esse enum
// como `const enum`, e o isolatedModules que o Next exige nao deixa le-lo.
// Ha um teste conferindo que o hash gerado comeca com "$argon2id$".
const ARGON2ID = 2;

// Parametros do OWASP Password Storage Cheat Sheet para Argon2id.
const OPCOES = {
  algorithm: ARGON2ID,
  memoryCost: 19456, // 19 MiB
  timeCost: 2,
  parallelism: 1,
} as const;

export function gerarHash(senha: string): Promise<string> {
  return hash(senha, OPCOES);
}

/**
 * Nunca lanca. Hash corrompido ou em formato desconhecido devolve `false`, que e
 * o mesmo resultado de senha errada — nao vale distinguir os dois casos para
 * quem esta tentando entrar.
 */
export async function verificarSenha(hashArmazenado: string | null, senha: string): Promise<boolean> {
  // Conta so com Google: gasta o mesmo tempo, para o relogio nao denunciar que ela nao tem senha.
  if (!hashArmazenado) {
    await gastarTempoDeVerificacao(senha);
    return false;
  }
  try {
    return await verify(hashArmazenado, senha, OPCOES);
  } catch {
    return false;
  }
}

/**
 * Hash descartavel, usado quando o e-mail do login nao existe.
 *
 * Sem isso o login responde rapido para e-mail inexistente (nao ha hash para
 * conferir) e devagar para e-mail existente (~50ms de Argon2). Essa diferenca e
 * mensuravel e transforma o formulario num verificador de cadastro, anulando a
 * mensagem de erro generica.
 *
 * Gerado na carga do modulo com uma senha aleatoria: nenhuma senha real casa.
 */
let hashIsca: Promise<string> | undefined;

export async function gastarTempoDeVerificacao(senha: string): Promise<void> {
  hashIsca ??= gerarHash(crypto.randomUUID());
  await verificarSenha(await hashIsca, senha);
}
