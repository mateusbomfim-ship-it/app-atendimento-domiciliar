"use client";

import { useSyncExternalStore } from "react";

type Tema = "claro" | "escuro" | "sistema";

const OPCOES: { tema: Tema; rotulo: string; icone: React.ReactNode }[] = [
  {
    tema: "claro",
    rotulo: "Tema claro",
    icone: (
      <>
        <circle cx="12" cy="12" r="4" />
        <path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />
      </>
    ),
  },
  {
    tema: "escuro",
    rotulo: "Tema escuro",
    icone: <path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z" />,
  },
  {
    tema: "sistema",
    rotulo: "Seguir o sistema",
    icone: (
      <>
        <rect x="3" y="4" width="18" height="12" rx="2" />
        <path d="M8 20h8M12 16v4" />
      </>
    ),
  },
];

const ouvintes = new Set<() => void>();

function lerCookie(): Tema {
  const valor = document.cookie.match(/(?:^|; )tema=([^;]*)/)?.[1];
  return valor === "claro" || valor === "escuro" ? valor : "sistema";
}

function aplicar(tema: Tema) {
  document.cookie = `tema=${tema}; path=/; max-age=31536000; samesite=lax`;
  const html = document.documentElement;
  html.classList.remove("dark", "claro");
  if (tema === "escuro") html.classList.add("dark");
  if (tema === "claro") html.classList.add("claro");
  ouvintes.forEach((avisar) => avisar());
}

/** Alterna claro / escuro / sistema. A escolha vai para o cookie que o layout raiz le. */
export function SeletorTema({ className = "" }: { className?: string }) {
  const atual = useSyncExternalStore(
    (avisar) => {
      ouvintes.add(avisar);
      return () => ouvintes.delete(avisar);
    },
    lerCookie,
    () => "sistema" as Tema,
  );

  return (
    <div role="group" aria-label="Tema" className={`flex rounded-lg border border-borda bg-painel p-0.5 ${className}`}>
      {OPCOES.map(({ tema, rotulo, icone }) => (
        <button
          key={tema}
          type="button"
          title={rotulo}
          aria-label={rotulo}
          aria-pressed={atual === tema}
          onClick={() => aplicar(tema)}
          className="flex size-9 items-center justify-center rounded-md text-apagado pointer-coarse:size-11 transition-colors hover:text-foreground focus-visible:outline-2 focus-visible:outline-marca aria-pressed:bg-marca-suave aria-pressed:text-marca"
        >
          <svg viewBox="0 0 24 24" className="size-4" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            {icone}
          </svg>
        </button>
      ))}
    </div>
  );
}
