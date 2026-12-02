import Image from "next/image";

import { Logo } from "@/componentes/logo";
import { SeletorTema } from "@/componentes/seletor-tema";
import foto from "@/imagens/atendimento-em-casa.webp";

/**
 * Moldura das telas publicas (inicio, entrar, cadastro, esqueci a senha).
 * Celular: foto em faixa no topo e formulario embaixo. Desktop: tela dividida.
 */
export function LayoutAcesso({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex flex-1 flex-col lg:grid lg:min-h-screen lg:grid-cols-[1.1fr_1fr]">
      <section className="relative h-40 overflow-hidden sm:h-56 lg:h-auto">
        <Image
          src={foto}
          alt=""
          fill
          priority
          sizes="(min-width: 1024px) 55vw, 100vw"
          placeholder="blur"
          className="object-cover object-[60%_30%]"
        />
        {/* Veu escuro so para dar leitura ao texto branco sobre a foto */}
        <div className="absolute inset-0 bg-gradient-to-t from-[#0c2523]/90 via-[#0c2523]/20 to-transparent" />

        <div className="relative hidden h-full flex-col justify-end p-12 text-white lg:flex">
          <div className="flex max-w-md flex-col gap-3">
            <p className="text-3xl font-medium leading-tight tracking-tight text-balance">
              A evolução de cada paciente, visita após visita
            </p>
            <p className="text-base text-white/80">
              Registre a sessão ainda na casa do paciente, ligada aos objetivos terapêuticos
              que você definiu.
            </p>
          </div>
        </div>
      </section>

      <main className="relative flex flex-1 flex-col px-6 py-8 lg:justify-center lg:px-16 lg:py-10">
        <SeletorTema className="absolute top-4 right-4 lg:top-6 lg:right-6" />
        <div className="mx-auto flex w-full max-w-sm flex-col gap-6">
          <div className="flex flex-col gap-2 pb-4">
            <Logo className="h-11 text-3xl lg:h-14 lg:text-4xl" />
            <p className="text-secundario">A terapia que chega até o seu lar.</p>
          </div>
          {children}
        </div>
      </main>
    </div>
  );
}
