/**
 * REGRA DE ISOLAMENTO POR PROFISSIONAL — obrigatoria em todo arquivo de src/dados/
 *
 * Toda funcao deste diretorio que le ou escreve `paciente`, `objetivo`, `sessao`
 * ou `registro` recebe `profissionalId` como PRIMEIRO parametro e usa esse valor
 * no WHERE, sempre parametrizado ($1).
 *
 * O vinculo de `sessao` com o profissional e indireto, via `paciente`. Toda
 * query daqui amarra `p.profissional_id = $1` na mesma clausula que localiza a
 * linha.
 *
 * ATENCAO: esta e a sessao TERAPEUTICA. A sessao de autenticacao e
 * `sessao_login`, em outro arquivo. Nunca misturar as duas.
 */

import { paraCampoData } from "@/lib/formato";

import { consulta, consultaUma, emTransacao, executa } from "./consulta";

export type Sessao = {
  id: string;
  pacienteId: string;
  checkinEm: Date;
  checkoutEm: Date | null;
  observacao: string | null;
  orientacaoCasa: string | null;
  /** Valor vigente no check-in (numeric como texto); nulo sem valor definido. */
  valor: string | null;
};

export type SessaoComPaciente = Sessao & {
  pacienteNome: string | null;
  consentimentoImagemEm: Date | null;
};

const CAMPOS = `
  s.id,
  s.paciente_id     as "pacienteId",
  s.checkin_em      as "checkinEm",
  s.checkout_em     as "checkoutEm",
  s.observacao,
  s.orientacao_casa as "orientacaoCasa",
  s.valor
`;

/**
 * Check-in: cria a sessao com `checkin_em = now()`, ou devolve a que ja esta
 * aberta para aquele paciente.
 *
 * Retomar em vez de criar e o que impede sessao orfa. O terapeuta esta de pe no
 * celular: recarregar a pagina, voltar e entrar de novo sao acidentes normais, e
 * cada um deles criaria um check-in sem checkout se a funcao so soubesse
 * inserir.
 *
 * Procura a aberta e so insere se nao achou, com o paciente travado: sem a
 * trava, dois check-ins simultaneos (dois aparelhos) nao viam a sessao um do
 * outro e abriam duas. Todas as queries filtram pelo dono.
 */
export function iniciarOuRetomar(
  profissionalId: string,
  pacienteId: string,
): Promise<Sessao | null> {
  return emTransacao("sessao.iniciarOuRetomar", async (tx) => {
    const paciente = await tx.consultaUma<{ id: string }>(
      "sessao.iniciarOuRetomar.travar",
      `select id from paciente where id = $2 and profissional_id = $1 for update`,
      [profissionalId, pacienteId],
    );
    if (!paciente) return null;

    const aberta = await tx.consultaUma<Sessao>(
      "sessao.buscarAberta",
      `select ${CAMPOS}
         from sessao s
         join paciente p on p.id = s.paciente_id
        where s.paciente_id = $2 and p.profissional_id = $1 and s.checkout_em is null
        order by s.checkin_em desc
        limit 1`,
      [profissionalId, pacienteId],
    );
    if (aberta) return aberta;

    return tx.consultaUma<Sessao>(
      "sessao.iniciar",
      `with criada as (
         -- O valor e copiado agora: renegociar o preco depois nao muda esta sessao.
         insert into sessao (paciente_id, checkin_em, valor)
         select p.id, now(), p.valor_sessao
           from paciente p
          where p.id = $2 and p.profissional_id = $1 and p.situacao = 'ativo'
         returning *
       )
       select ${CAMPOS} from criada s`,
      [profissionalId, pacienteId],
    );
  });
}

export function buscarPorId(
  profissionalId: string,
  sessaoId: string,
): Promise<SessaoComPaciente | null> {
  return consultaUma<SessaoComPaciente>(
    "sessao.buscarPorId",
    `select ${CAMPOS},
            p.nome                    as "pacienteNome",
            p.consentimento_imagem_em as "consentimentoImagemEm"
       from sessao s
       join paciente p on p.id = s.paciente_id
      where s.id = $2 and p.profissional_id = $1`,
    [profissionalId, sessaoId],
  );
}

export function listarPorPaciente(profissionalId: string, pacienteId: string): Promise<Sessao[]> {
  return consulta<Sessao>(
    "sessao.listarPorPaciente",
    `select ${CAMPOS}
       from sessao s
       join paciente p on p.id = s.paciente_id
      where s.paciente_id = $2 and p.profissional_id = $1
      order by s.checkin_em desc`,
    [profissionalId, pacienteId],
  );
}

/**
 * `where s.checkout_em is null` impede que um salvamento atrasado do rascunho
 * reescreva os textos de uma sessao ja finalizada — mesmo problema, e mesma
 * solucao, do autossave da avaliacao.
 */
export async function salvarTextos(
  profissionalId: string,
  sessaoId: string,
  textos: { observacao: string | null; orientacaoCasa: string | null },
): Promise<boolean> {
  const linhas = await executa(
    "sessao.salvarTextos",
    `update sessao s
        set observacao = $3, orientacao_casa = $4
       from paciente p
      where s.id = $2
        and p.id = s.paciente_id
        and p.profissional_id = $1
        and s.checkout_em is null`,
    [profissionalId, sessaoId, textos.observacao, textos.orientacaoCasa],
  );
  return linhas > 0;
}

/**
 * Check-out. Grava os textos e fecha na mesma escrita: nao ha janela em que a
 * sessao fique finalizada com o texto anterior.
 *
 * Finalizar duas vezes nao mexe em nada — `checkout_em is null` ja filtrou.
 */
export function finalizar(
  profissionalId: string,
  sessaoId: string,
  textos: { observacao: string | null; orientacaoCasa: string | null },
): Promise<Sessao | null> {
  return consultaUma<Sessao>(
    "sessao.finalizar",
    `with fechada as (
       update sessao s
          set observacao = $3, orientacao_casa = $4, checkout_em = now()
         from paciente p
        where s.id = $2
          and p.id = s.paciente_id
          and p.profissional_id = $1
          and s.checkout_em is null
       returning s.*
     )
     select ${CAMPOS} from fechada s`,
    [profissionalId, sessaoId, textos.observacao, textos.orientacaoCasa],
  );
}

/**
 * Corrige uma sessao ja finalizada: textos, data e valor.
 *
 * Trocar a data desloca check-in e check-out pelo mesmo numero de dias, entao
 * horario e duracao continuam os reais. O dia e calculado no fuso do servidor,
 * o mesmo que `formatarData` usa para exibir a sessao.
 *
 * Sessao aberta se edita pela tela de registro, nao aqui. Paciente anonimizado
 * nao aceita texto novo: poderia reidentifica-lo. Devolve false nos dois casos
 * e quando a sessao nao e do profissional.
 */
export function editar(
  profissionalId: string,
  sessaoId: string,
  dados: { data: string; observacao: string | null; orientacaoCasa: string | null; valor: string | null },
): Promise<boolean> {
  return emTransacao("sessao.editar", async (tx) => {
    const atual = await tx.consultaUma<{ checkinEm: Date }>(
      "sessao.editar.travar",
      `select s.checkin_em as "checkinEm"
         from sessao s
         join paciente p on p.id = s.paciente_id
        where s.id = $2 and p.profissional_id = $1
          and s.checkout_em is not null and p.situacao <> 'anonimizado'
          for update of s`,
      [profissionalId, sessaoId],
    );
    if (!atual) return false;

    const dias = Math.round((diaUTC(dados.data) - diaUTC(paraCampoData(atual.checkinEm))) / 86_400_000);
    await tx.executa(
      "sessao.editar",
      `update sessao
          set observacao = $2, orientacao_casa = $3, valor = $5,
              checkin_em = checkin_em + make_interval(days => $4),
              checkout_em = checkout_em + make_interval(days => $4)
        where id = $1`,
      [sessaoId, dados.observacao, dados.orientacaoCasa, dias, dados.valor],
    );
    return true;
  });
}

function diaUTC(dataISO: string): number {
  const [ano, mes, dia] = dataISO.split("-").map(Number);
  return Date.UTC(ano, mes - 1, dia);
}

/**
 * Desfaz um check-in que nao virou atendimento ("Voltar" logo depois de abrir).
 * So apaga se a sessao esta aberta e sem nada gravado no servidor — medicao,
 * texto, foto ou assinatura. Com qualquer conteudo, nao mexe e devolve false.
 * Sem isso o check-in vazio contaria como visita no painel.
 */
export async function cancelarVazia(profissionalId: string, sessaoId: string): Promise<boolean> {
  const linhas = await executa(
    "sessao.cancelarVazia",
    `delete from sessao s
      using paciente p
      where s.id = $2
        and p.id = s.paciente_id
        and p.profissional_id = $1
        and s.checkout_em is null
        and coalesce(btrim(s.observacao), '') = ''
        and coalesce(btrim(s.orientacao_casa), '') = ''
        and not exists (select 1 from registro r where r.sessao_id = s.id)
        and not exists (select 1 from foto_sessao f where f.sessao_id = s.id)
        and not exists (select 1 from assinatura_sessao a where a.sessao_id = s.id)`,
    [profissionalId, sessaoId],
  );
  return linhas > 0;
}

export type SessaoAberta = { id: string; pacienteId: string; pacienteNome: string | null; checkinEm: Date };

/** Sessoes com check-in e sem check-out, para a tela de nova sessao oferecer "Continuar". */
export function listarAbertas(profissionalId: string): Promise<SessaoAberta[]> {
  return consulta<SessaoAberta>(
    "sessao.listarAbertas",
    `select s.id,
            s.paciente_id as "pacienteId",
            p.nome        as "pacienteNome",
            s.checkin_em  as "checkinEm"
       from sessao s
       join paciente p on p.id = s.paciente_id
      where p.profissional_id = $1 and s.checkout_em is null
      order by s.checkin_em desc`,
    [profissionalId],
  );
}
