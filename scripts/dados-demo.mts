/**
 * Popula o banco LOCAL com uma conta de demonstracao e dados ficticios.
 *
 * Uso: npm run dados:demo
 *
 * Recria tudo a cada execucao: apaga os dados da conta demo e gera de novo.
 * So toca na conta demo — todo delete filtra pelo id dela.
 * Recusa rodar se o banco nao estiver em localhost: dado ficticio em producao
 * se confunde com prontuario de verdade.
 */

import { encerrarPool, obterPool } from "@/dados/conexao";
import { gerarHash } from "@/lib/senha";

const EMAIL = "demo@teralar.local";
const SENHA = "demo-teralar-2026";

const host = new URL(process.env.DATABASE_URL ?? "").hostname;
if (!["localhost", "127.0.0.1", "::1", "[::1]"].includes(host) || process.env.NODE_ENV === "production") {
  console.error(`recusado: banco em "${host}" nao e local`);
  process.exit(1);
}

// Gerador com semente fixa: os mesmos dados a cada execucao.
let semente = 42;
const aleatorio = () => ((semente = (semente * 1103515245 + 12345) % 2 ** 31) / 2 ** 31);
const ruido = (amplitude: number) => (aleatorio() - 0.5) * 2 * amplitude;

type Objetivo = { descricao: string; prazo: "curto" | "medio" | "longo"; atingido?: true };
type PacienteDemo = {
  nome: string;
  nascimento: string;
  endereco: string;
  situacao: "ativo" | "alta" | "inativo";
  semanas: number; // ha quantas semanas comecou
  porSemana: number;
  /** Valor da sessao; `valorAnterior` vale para as sessoes antes do reajuste (meio do periodo). */
  valor: number;
  valorAnterior?: number;
  responsavel?: { nome: string; parentesco: string };
  objetivos: Objetivo[];
};

const PACIENTES: PacienteDemo[] = [
  {
    nome: "Helena Martins Costa", nascimento: "1941-03-12", endereco: "Rua das Acácias, 120 — Vila Mariana",
    situacao: "ativo", semanas: 16, porSemana: 2, valor: 180, valorAnterior: 160, responsavel: { nome: "Paulo Costa", parentesco: "filho" },
    objetivos: [
      { descricao: "Vestir a parte superior do corpo sem ajuda", prazo: "curto", atingido: true },
      { descricao: "Transferência cadeira-cama com segurança", prazo: "curto" },
    ],
  },
  {
    nome: "Miguel Andrade Souza", nascimento: "2019-08-02", endereco: "Av. Brasil, 845 — Jardim América",
    situacao: "ativo", semanas: 12, porSemana: 2, valor: 150, responsavel: { nome: "Carla Andrade", parentesco: "mãe" },
    objetivos: [
      { descricao: "Segurar o lápis com preensão trípode", prazo: "curto" },
      { descricao: "Tolerância a texturas na alimentação", prazo: "medio" },
      { descricao: "Permanecer na atividade por 10 minutos", prazo: "longo" },
    ],
  },
  {
    nome: "José Ribeiro Lima", nascimento: "1952-11-30", endereco: "Rua Tupi, 33 — Centro",
    situacao: "ativo", semanas: 10, porSemana: 1, valor: 160, responsavel: { nome: "Marta Lima", parentesco: "esposa" },
    objetivos: [
      { descricao: "Alimentar-se com talher adaptado", prazo: "curto" },
      { descricao: "Amplitude de movimento do ombro direito", prazo: "medio" },
    ],
  },
  {
    nome: "Ana Clara Ferreira", nascimento: "2016-05-21", endereco: "Rua Ipê Roxo, 210 — Parque das Flores",
    situacao: "ativo", semanas: 8, porSemana: 2, valor: 150, responsavel: { nome: "Renata Ferreira", parentesco: "mãe" },
    objetivos: [
      { descricao: "Organizar a mochila sozinha", prazo: "curto", atingido: true },
      { descricao: "Acertos na sequência de rotina visual", prazo: "medio" },
    ],
  },
  {
    nome: "Benedita Souza Alves", nascimento: "1938-01-09", endereco: "Rua São Bento, 77 — Bela Vista",
    situacao: "ativo", semanas: 6, porSemana: 1, valor: 170, responsavel: { nome: "Lúcia Alves", parentesco: "filha" },
    objetivos: [
      { descricao: "Higiene oral de forma independente", prazo: "curto" },
      { descricao: "Uso correto do andador em casa", prazo: "longo" },
    ],
  },
  {
    nome: "Rafael Nogueira Pinto", nascimento: "1987-07-17", endereco: "Rua dos Pinheiros, 1500 — Pinheiros",
    situacao: "ativo", semanas: 4, porSemana: 2, valor: 200,
    objetivos: [
      { descricao: "Preensão de força da mão esquerda", prazo: "medio" },
      { descricao: "Preparar uma refeição simples", prazo: "curto" },
    ],
  },
  {
    nome: "Lúcia Mendes Rocha", nascimento: "1949-09-25", endereco: "Rua Bahia, 402 — Higienópolis",
    situacao: "alta", semanas: 12, porSemana: 1, valor: 160,
    objetivos: [
      { descricao: "Tomar banho com supervisão mínima", prazo: "curto", atingido: true },
    ],
  },
  {
    nome: "Pedro Henrique Dias", nascimento: "2014-02-14", endereco: "Rua Aurora, 58 — Santa Cecília",
    situacao: "inativo", semanas: 11, porSemana: 1, valor: 140, responsavel: { nome: "Sérgio Dias", parentesco: "pai" },
    objetivos: [
      { descricao: "Amarrar o cadarço", prazo: "longo" },
    ],
  },
];

const OBSERVACOES = [
  "Paciente colaborativo, boa adesão às atividades propostas.",
  "Cansaço no fim da sessão; atividades encurtadas.",
  "Família relatou treino das orientações durante a semana.",
  "Evolução perceptível em relação à sessão anterior.",
  "Ambiente reorganizado para reduzir distrações.",
];

const pool = obterPool();
const cliente = await pool.connect();
try {
  await cliente.query("begin");

  const existente = await cliente.query<{ id: string }>(
    "select id from profissional where lower(email) = lower($1)", [EMAIL],
  );
  let profissionalId = existente.rows[0]?.id;
  if (profissionalId) {
    // Sessao primeiro: o cascade dela leva registro, foto e assinatura, que tem
    // RESTRICT para objetivo e responsavel. Mesma ordem de excluirFisicamente.
    // Os arquivos das fotos e assinaturas ficam no disco: `npm run arquivos:orfaos`.
    await cliente.query(
      "delete from sessao s using paciente p where s.paciente_id = p.id and p.profissional_id = $1",
      [profissionalId],
    );
    await cliente.query("delete from paciente where profissional_id = $1", [profissionalId]);
  } else {
    const criado = await cliente.query<{ id: string }>(
      `insert into profissional (nome, registro_conselho, especialidade, email, senha_hash)
       values ('Dra. Marina Teixeira', 'CREFITO-3 12345-TO', 'terapeuta_ocupacional', $1, $2)
       returning id`,
      [EMAIL, await gerarHash(SENHA)],
    );
    profissionalId = criado.rows[0].id;
  }

  const hoje = new Date();
  let totalSessoes = 0;

  for (const p of PACIENTES) {
    const inicio = new Date(hoje.getTime() - p.semanas * 7 * 86_400_000);
    // Quem teve alta ou parou nao tem sessao nas ultimas semanas.
    const fim = p.situacao === "ativo" ? hoje : new Date(hoje.getTime() - 3 * 7 * 86_400_000);

    const { rows: [paciente] } = await cliente.query<{ id: string }>(
      `insert into paciente (profissional_id, nome, data_nascimento, endereco, consentimento_em, situacao, criado_em, valor_sessao)
       values ($1, $2, $3, $4, $5, $6, $5, $7) returning id`,
      [profissionalId, p.nome, p.nascimento, p.endereco, inicio, p.situacao, p.valor],
    );
    if (p.responsavel) {
      await cliente.query(
        "insert into responsavel (paciente_id, nome, telefone, parentesco) values ($1, $2, $3, $4)",
        [paciente.id, p.responsavel.nome, "(11) 90000-0000", p.responsavel.parentesco],
      );
    }
    const { rows: [avaliacao] } = await cliente.query<{ id: string }>(
      `insert into avaliacao (paciente_id, realizada_em, demanda, historico, observacao_clinica, hipotese, concluida_em)
       values ($1, $2::date, 'Ganho de autonomia nas atividades de vida diária.', 'Dados fictícios de demonstração.',
               'Dados fictícios de demonstração.', 'Dados fictícios de demonstração.', $3)
       returning id`,
      [paciente.id, inicio.toISOString().slice(0, 10), inicio],
    );

    for (const [ordem, o] of p.objetivos.entries()) {
      await cliente.query(
        `insert into objetivo (paciente_id, avaliacao_id, descricao, prazo, ordem, status, atingido_em, criado_em)
         values ($1, $2, $3, $4, $5, $6, $7, $8)`,
        [paciente.id, avaliacao.id, o.descricao, o.prazo, ordem, o.atingido ? "atingido" : "ativo", o.atingido ? hoje : null, inicio],
      );
    }

    const reajuste = (inicio.getTime() + fim.getTime()) / 2;
    const passo = (7 / p.porSemana) * 86_400_000;
    for (let t = inicio.getTime() + 86_400_000; t <= fim.getTime(); t += passo + ruido(0.4 * 86_400_000)) {
      if (aleatorio() < 0.08) continue; // falta ocasional
      const checkin = new Date(t);
      checkin.setHours(8 + Math.floor(aleatorio() * 9), 0, 0, 0);
      if (checkin > hoje) break;
      const checkout = new Date(checkin.getTime() + (45 + Math.floor(aleatorio() * 20)) * 60_000);
      await cliente.query(
        `insert into sessao (paciente_id, checkin_em, checkout_em, observacao, orientacao_casa, criado_em, valor)
         values ($1, $2, $3, $4, 'Repetir o treino da sessão duas vezes ao dia.', $2, $5)`,
        [
          paciente.id,
          checkin,
          checkout,
          OBSERVACOES[Math.floor(aleatorio() * OBSERVACOES.length)],
          t < reajuste ? (p.valorAnterior ?? p.valor) : p.valor,
        ],
      );
      totalSessoes++;
    }
  }

  await cliente.query("commit");
  console.log(`conta demo pronta: ${PACIENTES.length} pacientes, ${totalSessoes} sessoes`);
  console.log(`entre com ${EMAIL} / ${SENHA}`);
} catch (erro) {
  await cliente.query("rollback");
  throw erro;
} finally {
  cliente.release();
  await encerrarPool();
}
