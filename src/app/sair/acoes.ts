"use server";

import { redirect } from "next/navigation";

import { encerrarSessao } from "@/lib/sessao-login";

export async function sair(): Promise<void> {
  await encerrarSessao();
  redirect("/entrar");
}
