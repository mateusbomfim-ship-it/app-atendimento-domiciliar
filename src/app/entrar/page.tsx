import type { Metadata } from "next";

import { LayoutAcesso } from "@/componentes/layout-acesso";

import { FormularioEntrar } from "./formulario";

export const metadata: Metadata = { title: "Entrar" };

export default async function PaginaEntrar({
  searchParams,
}: {
  searchParams: Promise<{ senha?: string; google?: string }>;
}) {
  const { senha, google } = await searchParams;

  return (
    <LayoutAcesso>
      <div className="flex flex-col gap-2">
        <h1 className="text-2xl font-semibold tracking-tight">Entrar</h1>
        <p className="text-sm text-secundario">
          Acesse seus pacientes, sessões e objetivos
        </p>
      </div>
      {senha === "redefinida" ? (
        <p
          role="status"
          className="rounded-md bg-green-50 px-3 py-2 text-sm text-green-900 dark:bg-green-950 dark:text-green-100"
        >
          Senha redefinida. Entre com a senha nova.
        </p>
      ) : null}
      {google === "falhou" || google === "expirou" ? (
        <p
          role="alert"
          className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-800 dark:bg-red-950 dark:text-red-200"
        >
          {google === "expirou"
            ? "O tempo para concluir o cadastro acabou. Entre com o Google de novo."
            : "Não foi possível entrar com o Google. Tente de novo."}
        </p>
      ) : null}
      <FormularioEntrar />
    </LayoutAcesso>
  );
}
