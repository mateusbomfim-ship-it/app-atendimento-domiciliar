import Link from "next/link";

import { LayoutAcesso } from "@/componentes/layout-acesso";

export default function Home() {
  return (
    <LayoutAcesso>
      <div className="flex flex-col gap-2">
        <h1 className="text-2xl font-semibold tracking-tight text-balance">
          Prontuário para quem atende em casa
        </h1>
        <p className="text-secundario">
          Sessões registradas no celular, ligadas a objetivos terapêuticos mensuráveis.
        </p>
      </div>

      <div className="flex flex-col gap-3">
        <Link
          href="/entrar"
          className="rounded-md bg-marca px-4 py-2.5 text-center font-medium text-marca-contraste transition-colors hover:bg-marca-hover"
        >
          Entrar
        </Link>
        <Link
          href="/cadastro"
          className="rounded-md border border-borda bg-painel px-4 py-2.5 text-center font-medium transition-colors hover:border-marca hover:text-marca"
        >
          Criar conta
        </Link>
      </div>
    </LayoutAcesso>
  );
}
