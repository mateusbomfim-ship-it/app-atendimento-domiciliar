import type { Metadata } from "next";

import { LayoutAcesso } from "@/componentes/layout-acesso";

import { FormularioCadastro } from "./formulario";

export const metadata: Metadata = { title: "Criar conta" };

export default function PaginaCadastro() {
  return (
    <LayoutAcesso>
      <div className="flex flex-col gap-2">
        <h1 className="text-2xl font-semibold tracking-tight">Criar conta</h1>
        <p className="text-sm text-zinc-600 dark:text-zinc-400">
          Para terapeutas que atendem em domicílio
        </p>
      </div>
      <FormularioCadastro />
    </LayoutAcesso>
  );
}
