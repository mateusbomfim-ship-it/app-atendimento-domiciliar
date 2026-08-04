import Link from "next/link";

export default function Home() {
  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center gap-6 p-6">
      <div className="flex flex-col gap-2">
        <h1 className="text-2xl font-semibold tracking-tight">
          Acompanhamento Terapeutico Domiciliar
        </h1>
        <p className="text-sm text-zinc-600 dark:text-zinc-400">
          Registro de sessoes e objetivos terapeuticos em domicilio.
        </p>
      </div>

      <div className="flex flex-col gap-3">
        <Link
          href="/entrar"
          className="rounded-md bg-zinc-900 px-4 py-2.5 text-center font-medium text-white dark:bg-zinc-100 dark:text-zinc-900"
        >
          Entrar
        </Link>
        <Link
          href="/cadastro"
          className="rounded-md border border-zinc-300 px-4 py-2.5 text-center font-medium dark:border-zinc-700"
        >
          Criar conta
        </Link>
      </div>
    </main>
  );
}
