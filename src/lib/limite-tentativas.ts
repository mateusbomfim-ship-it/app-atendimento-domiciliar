/**
 * Rate limit do login: 5 tentativas por e-mail a cada 15 minutos. Login
 * bem-sucedido zera a conta.
 *
 * Em memoria, como combinado enquanto houver um servidor so. Com mais de uma
 * instancia cada uma teria seu proprio contador e o limite efetivo viraria
 * 5 x numero de instancias — nessa hora isto vai para o Postgres ou Redis.
 */

const MAX_TENTATIVAS = 5;
const JANELA_MS = 15 * 60 * 1000;
const LIMPEZA_A_CADA_MS = 5 * 60 * 1000;

type Registro = { tentativas: number[] };

const porEmail = new Map<string, Registro>();
let ultimaLimpeza = Date.now();

function agora(): number {
  return Date.now();
}

function descartarAntigas(registro: Registro, momento: number): void {
  registro.tentativas = registro.tentativas.filter((t) => momento - t < JANELA_MS);
}

/**
 * Sem isto o Map cresce sem limite: cada e-mail tentado uma unica vez deixaria
 * uma entrada permanente, e o e-mail vem de fora.
 */
function limparSeNecessario(momento: number): void {
  if (momento - ultimaLimpeza < LIMPEZA_A_CADA_MS) return;
  ultimaLimpeza = momento;
  for (const [chave, registro] of porEmail) {
    descartarAntigas(registro, momento);
    if (registro.tentativas.length === 0) porEmail.delete(chave);
  }
}

export type Situacao =
  | { bloqueado: false }
  | { bloqueado: true; liberaEmSegundos: number };

/** Consulta sem consumir tentativa. */
export function verificarLimite(email: string): Situacao {
  const momento = agora();
  limparSeNecessario(momento);

  const registro = porEmail.get(email);
  if (!registro) return { bloqueado: false };

  descartarAntigas(registro, momento);
  if (registro.tentativas.length < MAX_TENTATIVAS) return { bloqueado: false };

  const maisAntiga = Math.min(...registro.tentativas);
  return {
    bloqueado: true,
    liberaEmSegundos: Math.ceil((JANELA_MS - (momento - maisAntiga)) / 1000),
  };
}

/**
 * Registra uma tentativa. O chamador conta ANTES de verificar a senha: contar
 * so depois do Argon2 (~50ms) deixaria pedidos simultaneos passarem todos por
 * `verificarLimite` antes de o primeiro ser contado.
 *
 * Contabiliza tambem e-mail que nao existe: contar so os cadastrados faria o
 * proprio bloqueio revelar quais e-mails tem conta.
 */
export function registrarTentativa(email: string): void {
  const momento = agora();
  const registro = porEmail.get(email) ?? { tentativas: [] };
  descartarAntigas(registro, momento);
  registro.tentativas.push(momento);
  porEmail.set(email, registro);
}

/** Login bem-sucedido zera o contador. */
export function limparTentativas(email: string): void {
  porEmail.delete(email);
}
