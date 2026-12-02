"use client";

import { useState } from "react";

/** Input de senha com botao para mostrar o que foi digitado. */
export function CampoSenha({
  name,
  autoComplete,
  className,
}: {
  name: string;
  autoComplete: "current-password" | "new-password";
  className: string;
}) {
  const [visivel, setVisivel] = useState(false);

  return (
    <span className="relative flex">
      <input
        name={name}
        type={visivel ? "text" : "password"}
        autoComplete={autoComplete}
        autoCapitalize="none"
        spellCheck={false}
        className={`${className} pr-12`}
      />
      <button
        type="button"
        onClick={() => setVisivel((v) => !v)}
        aria-label={visivel ? "Ocultar senha" : "Mostrar senha"}
        aria-pressed={visivel}
        className="absolute inset-y-0 right-0 flex w-12 items-center justify-center rounded-r-md text-zinc-500 transition-colors hover:text-foreground focus-visible:outline-2 focus-visible:outline-marca"
      >
        <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z" />
          <circle cx="12" cy="12" r="3" />
          {visivel ? <path d="M4 4l16 16" /> : null}
        </svg>
      </button>
    </span>
  );
}
