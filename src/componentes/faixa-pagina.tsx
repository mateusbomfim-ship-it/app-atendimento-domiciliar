import Link from "next/link";

/** Estilo e seta do Voltar da faixa, reusados pelo Voltar da sessao aberta (que e um botao). */
export const ESTILO_VOLTAR = "-ml-2 flex min-h-11 items-center gap-1 pr-2 text-sm font-medium opacity-90 hover:opacity-100";

export function SetaVoltar() {
  return (
    <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M15 18l-6-6 6-6" />
    </svg>
  );
}

/**
 * Faixa verde do topo das telas da area logada: Voltar, titulo, subtitulo e
 * uma acao principal. O conteudo da pagina vem logo abaixo, fora da faixa.
 */
export function FaixaPagina({
  titulo,
  subtitulo,
  voltar,
  acaoTopo,
  inicio,
  acao,
  estreita = false,
}: {
  titulo: React.ReactNode;
  subtitulo?: React.ReactNode;
  /** Endereco do Voltar, ou o proprio elemento quando voltar faz mais que navegar. */
  voltar?: string | React.ReactNode;
  /** Link discreto no canto direito, na altura do Voltar (ex.: Editar). */
  acaoTopo?: React.ReactNode;
  /** Antes do titulo (ex.: iniciais do paciente). */
  inicio?: React.ReactNode;
  /** Botao principal, alinhado a direita do titulo. */
  acao?: React.ReactNode;
  /** Alinha com o conteudo das telas de formulario (max-w-md / md:max-w-2xl). */
  estreita?: boolean;
}) {
  const temTopo = voltar || acaoTopo;
  return (
    <header className="bg-marca text-marca-contraste">
      <div className={`mx-auto flex w-full flex-col gap-3 px-4 pb-6 ${estreita ? "max-w-md md:max-w-2xl md:px-6" : "max-w-6xl sm:px-6"} ${temTopo ? "pt-2" : "pt-6"}`}>
        {temTopo ? (
          <div className="flex items-center justify-between">
            {typeof voltar === "string" ? (
              <Link href={voltar} className={ESTILO_VOLTAR}>
                <SetaVoltar />
                Voltar
              </Link>
            ) : (
              (voltar ?? <span />)
            )}
            {acaoTopo}
          </div>
        ) : null}
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex min-w-0 items-center gap-4">
            {inicio}
            <div className="min-w-0">
              <h1 className="text-2xl font-semibold tracking-tight text-balance">{titulo}</h1>
              {subtitulo ? <p className="text-sm opacity-80">{subtitulo}</p> : null}
            </div>
          </div>
          {acao}
        </div>
      </div>
    </header>
  );
}
