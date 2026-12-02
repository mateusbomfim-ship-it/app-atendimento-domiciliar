"use client";

import Link from "next/link";
import { useActionState, useRef, useState } from "react";

import type { FotoSessao } from "@/dados/foto-sessao";

import { definirLegenda, enviarFoto, removerFoto, type EstadoUpload } from "./acoes";

const MAX_FOTOS = 6;

function Miniatura({
  sessaoId,
  foto,
  somenteLeitura,
}: {
  sessaoId: string;
  foto: FotoSessao;
  somenteLeitura: boolean;
}) {
  const [mostrarLegenda, setMostrarLegenda] = useState(Boolean(foto.legenda));
  const [estadoRemocao, remover, removendo] = useActionState<EstadoUpload, FormData>(
    removerFoto.bind(null, sessaoId, foto.id),
    {},
  );
  const [estadoLegenda, salvarLegenda, salvandoLegenda] = useActionState<EstadoUpload, FormData>(
    definirLegenda.bind(null, sessaoId, foto.id),
    {},
  );

  return (
    <li className="flex flex-col gap-2 rounded-md border border-borda bg-painel p-2">
      <div className="flex items-start gap-3">
        {/*
          <img> comum, nao next/image: a rota exige sessao e o otimizador do Next
          buscaria a imagem sem o cookie. Alem disso, otimizar imagem de paciente
          significaria copia-la para o cache do .next, fora do diretorio privado.
        */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={`/app/arquivo/${foto.caminhoArquivo}`}
          alt={foto.legenda ?? "Foto da sessão"}
          className="size-20 shrink-0 rounded object-cover"
        />

        <div className="flex flex-1 flex-col gap-1">
          {foto.legenda ? <span className="text-sm">{foto.legenda}</span> : null}

          {somenteLeitura ? null : (
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => setMostrarLegenda((atual) => !atual)}
                className="min-h-11 text-sm underline"
              >
                {foto.legenda ? "Editar legenda" : "Legenda"}
              </button>
              <form action={remover}>
                <button
                  type="submit"
                  disabled={removendo}
                  className="min-h-11 text-sm underline disabled:opacity-60"
                >
                  Remover
                </button>
              </form>
            </div>
          )}
        </div>
      </div>

      {mostrarLegenda && !somenteLeitura ? (
        <form action={salvarLegenda} className="flex gap-2">
          <input
            name="legenda"
            type="text"
            defaultValue={foto.legenda ?? ""}
            placeholder="Legenda"
            className="min-h-11 flex-1 rounded-md border border-campo bg-painel px-3 text-base outline-none focus:border-marca"
          />
          <button
            type="submit"
            disabled={salvandoLegenda}
            className="min-h-11 rounded-md border border-borda px-3 text-sm disabled:opacity-60"
          >
            Salvar
          </button>
        </form>
      ) : null}

      {estadoRemocao.erroGeral ?? estadoLegenda.erroGeral ? (
        <span role="alert" className="text-sm text-red-700 dark:text-red-300">
          {estadoRemocao.erroGeral ?? estadoLegenda.erroGeral}
        </span>
      ) : null}
    </li>
  );
}

export function Fotos({
  sessaoId,
  pacienteId,
  fotos,
  temConsentimentoImagem,
  somenteLeitura,
}: {
  sessaoId: string;
  pacienteId: string;
  fotos: FotoSessao[];
  temConsentimentoImagem: boolean;
  somenteLeitura: boolean;
}) {
  const refEntrada = useRef<HTMLInputElement>(null);
  const [estado, enviar, enviando] = useActionState<EstadoUpload, FormData>(
    enviarFoto.bind(null, sessaoId),
    {},
  );

  // Sessao encerrada sem foto: nao ha o que mostrar nem o que oferecer.
  if (somenteLeitura && fotos.length === 0) return null;

  // Sem consentimento de imagem nao ha botao nenhum — nao adianta oferecer algo
  // que o servidor vai recusar (regra 9 e o consentimento do paciente).
  if (!temConsentimentoImagem && !somenteLeitura) {
    return (
      <section className="flex flex-col gap-2">
        <h2 className="text-base font-medium">Fotos</h2>
        <p className="rounded-md bg-amber-50 px-3 py-2 text-sm text-amber-900 dark:bg-amber-950 dark:text-amber-100">
          Este paciente não tem autorização de uso de imagem. Para anexar fotos,{" "}
          <Link href={`/app/pacientes/${pacienteId}/editar`} className="font-medium underline">
            autorize em Editar paciente
          </Link>
          .
        </p>
      </section>
    );
  }

  const cheio = fotos.length >= MAX_FOTOS;

  return (
    <section className="flex flex-col gap-2">
      <h2 className="text-base font-medium">
        Fotos{" "}
        <span className="font-normal text-secundario">
          ({fotos.length} de {MAX_FOTOS})
        </span>
      </h2>

      {fotos.length > 0 ? (
        <ul className="flex flex-col gap-2">
          {fotos.map((foto) => (
            <Miniatura
              key={foto.id}
              sessaoId={sessaoId}
              foto={foto}
              somenteLeitura={somenteLeitura}
            />
          ))}
        </ul>
      ) : null}

      {somenteLeitura || cheio ? null : (
        <form action={enviar}>
          {/*
            `capture="environment"` faz o celular abrir a camera traseira direto,
            sem passar pelo seletor de arquivos. No desktop o atributo e ignorado
            e vira um seletor comum.
          */}
          <input
            ref={refEntrada}
            name="foto"
            type="file"
            accept="image/jpeg,image/png,image/webp"
            capture="environment"
            className="hidden"
            onChange={(evento) => evento.currentTarget.form?.requestSubmit()}
          />
          <button
            type="button"
            disabled={enviando}
            onClick={() => refEntrada.current?.click()}
            className="min-h-14 w-full rounded-md border border-borda px-4 text-base font-medium disabled:opacity-60"
          >
            {enviando ? "Enviando..." : "Tirar foto"}
          </button>
        </form>
      )}

      {estado.erroGeral ? (
        <p role="alert" className="text-sm text-red-700 dark:text-red-300">
          {estado.erroGeral}
        </p>
      ) : null}
    </section>
  );
}
