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

type Objetivo = { descricao: string; tipo: "escala_1_5" | "percentual" | "binario"; inicio: number; meta: number };
type PacienteDemo = {
  nome: string;
  nascimento: string;
  endereco: string;
  situacao: "ativo" | "alta" | "inativo";
  semanas: number; // ha quantas semanas comecou
  porSemana: number;
  ritmo: number; // fracao da distancia ate a meta percorrida no periodo
  responsavel?: { nome: string; parentesco: string };
  objetivos: Objetivo[];
};

const PACIENTES: PacienteDemo[] = [
  {
    nome: "Helena Martins Costa", nascimento: "1941-03-12", endereco: "Rua das Acácias, 120 — Vila Mariana",
    situacao: "ativo", semanas: 12, porSemana: 2, ritmo: 0.8, responsavel: { nome: "Paulo Costa", parentesco: "filho" },
    objetivos: [
      { descricao: "Vestir a parte superior do corpo sem ajuda", tipo: "escala_1_5", inicio: 2, meta: 5 },
      { descricao: "Transferência cadeira-cama com segurança", tipo: "percentual", inicio: 30, meta: 90 },
    ],
  },
  {
    nome: "Miguel Andrade Souza", nascimento: "2019-08-02", endereco: "Av. Brasil, 845 — Jardim América",
    situacao: "ativo", semanas: 12, porSemana: 2, ritmo: 0.6, responsavel: { nome: "Carla Andrade", parentesco: "mãe" },
    objetivos: [
      { descricao: "Segurar o lápis com preensão trípode", tipo: "escala_1_5", inicio: 1, meta: 4 },
      { descricao: "Tolerância a texturas na alimentação", tipo: "percentual", inicio: 20, meta: 70 },
      { descricao: "Permanecer na atividade por 10 minutos", tipo: "binario", inicio: 0, meta: 1 },
    ],
  },
  {
    nome: "José Ribeiro Lima", nascimento: "1952-11-30", endereco: "Rua Tupi, 33 — Centro",
    situacao: "ativo", semanas: 10, porSemana: 1, ritmo: 0.5, responsavel: { nome: "Marta Lima", parentesco: "esposa" },
    objetivos: [
      { descricao: "Alimentar-se com talher adaptado", tipo: "escala_1_5", inicio: 2, meta: 5 },
      { descricao: "Amplitude de movimento do ombro direito", tipo: "percentual", inicio: 40, meta: 80 },
    ],
  },
  {
    nome: "Ana Clara Ferreira", nascimento: "2016-05-21", endereco: "Rua Ipê Roxo, 210 — Parque das Flores",
    situacao: "ativo", semanas: 8, porSemana: 2, ritmo: 0.95, responsavel: { nome: "Renata Ferreira", parentesco: "mãe" },
    objetivos: [
      { descricao: "Organizar a mochila sozinha", tipo: "escala_1_5", inicio: 2, meta: 4 },
      { descricao: "Acertos na sequência de rotina visual", tipo: "percentual", inicio: 35, meta: 85 },
    ],
  },
  {
    nome: "Benedita Souza Alves", nascimento: "1938-01-09", endereco: "Rua São Bento, 77 — Bela Vista",
    situacao: "ativo", semanas: 6, porSemana: 1, ritmo: 0.55, responsavel: { nome: "Lúcia Alves", parentesco: "filha" },
    objetivos: [
      { descricao: "Higiene oral de forma independente", tipo: "escala_1_5", inicio: 3, meta: 5 },
      { descricao: "Uso correto do andador em casa", tipo: "binario", inicio: 0, meta: 1 },
    ],
  },
  {
    nome: "Rafael Nogueira Pinto", nascimento: "1987-07-17", endereco: "Rua dos Pinheiros, 1500 — Pinheiros",
    situacao: "ativo", semanas: 4, porSemana: 2, ritmo: 0.35,
    objetivos: [
      { descricao: "Preensão de força da mão esquerda", tipo: "percentual", inicio: 25, meta: 75 },
      { descricao: "Preparar uma refeição simples", tipo: "escala_1_5", inicio: 1, meta: 4 },
    ],
  },
  {
    nome: "Lúcia Mendes Rocha", nascimento: "1949-09-25", endereco: "Rua Bahia, 402 — Higienópolis",
    situacao: "alta", semanas: 12, porSemana: 1, ritmo: 1.05,
    objetivos: [
      { descricao: "Tomar banho com supervisão mínima", tipo: "escala_1_5", inicio: 2, meta: 5 },
    ],
  },
  {
    nome: "Pedro Henrique Dias", nascimento: "2014-02-14", endereco: "Rua Aurora, 58 — Santa Cecília",
    situacao: "inativo", semanas: 11, porSemana: 1, ritmo: 0.3, responsavel: { nome: "Sérgio Dias", parentesco: "pai" },
    objetivos: [
      { descricao: "Amarrar o cadarço", tipo: "binario", inicio: 0, meta: 1 },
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

function valorDaSessao(o: Objetivo, progresso: number): number {
  if (o.tipo === "binario") return progresso > 0.6 + ruido(0.2) ? 1 : 0;
  const bruto = o.inicio + (o.meta - o.inicio) * progresso * 0.95;
  if (o.tipo === "escala_1_5") return Math.min(5, Math.max(1, Math.round(bruto + ruido(0.7))));
  return Math.min(100, Math.max(0, Math.round(bruto + ruido(8))));
}

const pool = obterPool();
const cliente = await pool.connect();
try {
  await cliente.query("begin");

  const existente = await cliente.query<{ id: string }>(
    "select id from profissional where lower(email) = lower($1)", [EMAIL],
  );
  let profissionalId = existente.rows[0]?.id;
  if (profissionalId) {
    // registro aponta para objetivo com RESTRICT: sai antes do paciente.
    await cliente.query(
      `delete from registro r using sessao s, paciente p
        where r.sessao_id = s.id and s.paciente_id = p.id and p.profissional_id = $1`,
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
      `insert into paciente (profissional_id, nome, data_nascimento, endereco, consentimento_em, situacao, criado_em)
       values ($1, $2, $3, $4, $5, $6, $5) returning id`,
      [profissionalId, p.nome, p.nascimento, p.endereco, inicio, p.situacao],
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

    const objetivos: (Objetivo & { id: string })[] = [];
    for (const [ordem, o] of p.objetivos.entries()) {
      const { rows: [linha] } = await cliente.query<{ id: string }>(
        `insert into objetivo (paciente_id, avaliacao_id, descricao, tipo_medida, meta_valor, ordem, criado_em)
         values ($1, $2, $3, $4, $5, $6, $7) returning id`,
        [paciente.id, avaliacao.id, o.descricao, o.tipo, o.meta, ordem, inicio],
      );
      objetivos.push({ ...o, id: linha.id });
    }

    const passo = (7 / p.porSemana) * 86_400_000;
    const ultimoValor = new Map<string, number>();
    for (let t = inicio.getTime() + 86_400_000; t <= fim.getTime(); t += passo + ruido(0.4 * 86_400_000)) {
      if (aleatorio() < 0.08) continue; // falta ocasional
      const checkin = new Date(t);
      checkin.setHours(8 + Math.floor(aleatorio() * 9), 0, 0, 0);
      if (checkin > hoje) break;
      const checkout = new Date(checkin.getTime() + (45 + Math.floor(aleatorio() * 20)) * 60_000);
      const { rows: [sessao] } = await cliente.query<{ id: string }>(
        `insert into sessao (paciente_id, checkin_em, checkout_em, observacao, orientacao_casa, criado_em)
         values ($1, $2, $3, $4, 'Repetir o treino da sessão duas vezes ao dia.', $2) returning id`,
        [paciente.id, checkin, checkout, OBSERVACOES[Math.floor(aleatorio() * OBSERVACOES.length)]],
      );
      totalSessoes++;
      const progresso = (p.ritmo * (t - inicio.getTime())) / (hoje.getTime() - inicio.getTime());
      for (const o of objetivos) {
        const valor = valorDaSessao(o, progresso);
        ultimoValor.set(o.id, valor);
        await cliente.query(
          "insert into registro (sessao_id, objetivo_id, valor, criado_em) values ($1, $2, $3, $4)",
          [sessao.id, o.id, valor, checkin],
        );
      }
    }

    // Objetivo cuja ultima medicao bateu a meta vira atingido.
    for (const o of objetivos) {
      if ((ultimoValor.get(o.id) ?? -1) >= o.meta) {
        await cliente.query(
          "update objetivo set status = 'atingido', atingido_em = now() where id = $1", [o.id],
        );
      }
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
