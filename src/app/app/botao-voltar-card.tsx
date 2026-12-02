"use client";

/** Fecha o <details> do card e devolve a rolagem para ele. */
export function BotaoVoltarCard() {
  return (
    <button
      type="button"
      onClick={(e) => {
        const card = e.currentTarget.closest("details");
        if (!card) return;
        card.open = false;
        card.scrollIntoView({ block: "nearest", behavior: "smooth" });
      }}
      className="flex min-h-11 items-center self-start gap-2 rounded-md border border-zinc-300 bg-white px-4 font-medium transition-colors hover:border-marca hover:text-marca dark:border-zinc-700 dark:bg-transparent"
    >
      <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M15 18l-6-6 6-6" />
      </svg>
      Voltar
    </button>
  );
}
