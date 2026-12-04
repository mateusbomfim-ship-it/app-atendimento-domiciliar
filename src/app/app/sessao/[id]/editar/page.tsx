import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { FaixaPagina } from "@/componentes/faixa-pagina";
import * as dadosAssinatura from "@/dados/assinatura-sessao";
import * as dadosFoto from "@/dados/foto-sessao";
import * as dadosSessao from "@/dados/sessao";
import { formatarData, paraCampoData, paraCampoValor } from "@/lib/formato";
import { exigirProfissional } from "@/lib/sessao-login";
import { esquemaId } from "@/lib/validacao";

import { Assinatura } from "../assinatura";
import { Fotos } from "../fotos";
import { FormularioEdicao } from "./formulario-edicao";

export const metadata: Metadata = { title: "Editar sessão" };

export default async function PaginaEditarSessao({ params }: { params: Promise<{ id: string }> }) {
  const profissional = await exigirProfissional();
  const { id } = await params;

  const sessaoId = esquemaId.safeParse(id);
  if (!sessaoId.success) notFound();

  const sessao = await dadosSessao.buscarPorId(profissional.id, sessaoId.data);
  // Sessao aberta se edita na tela de registro; anonimizada nao recebe texto novo.
  if (!sessao?.checkoutEm || sessao.pacienteNome === null) notFound();

  const [fotos, assinaturas] = await Promise.all([
    dadosFoto.listarPorSessao(profissional.id, sessao.id),
    dadosAssinatura.listarPorSessao(profissional.id, sessao.id),
  ]);

  return (
    <main className="flex flex-1 flex-col">
      <FaixaPagina
        estreita
        voltar={`/app/sessao/${sessao.id}`}
        titulo="Editar sessão"
        subtitulo={
          <span className="tabular-nums">
            {sessao.pacienteNome} · {formatarData(sessao.checkinEm)}
          </span>
        }
      />
      <div className="mx-auto flex w-full max-w-md flex-1 flex-col gap-6 p-4 md:max-w-2xl md:p-6">
        <FormularioEdicao
          sessaoId={sessao.id}
          hoje={paraCampoData(new Date())}
          valoresIniciais={{
            data: paraCampoData(sessao.checkinEm),
            observacao: sessao.observacao ?? "",
            orientacaoCasa: sessao.orientacaoCasa ?? "",
            valor: paraCampoValor(sessao.valor),
          }}
        />

        <div className="flex flex-col gap-6 border-t border-borda pt-6">
          <p className="text-sm text-secundario">As fotos são salvas na hora, sem precisar do botão acima.</p>
          <Fotos
            sessaoId={sessao.id}
            pacienteId={sessao.pacienteId}
            fotos={fotos}
            temConsentimentoImagem={sessao.consentimentoImagemEm !== null}
            somenteLeitura={false}
          />
          {/* Assinatura e o aceite da familia sobre o que foi feito: nao se troca depois. */}
          <Assinatura sessaoId={sessao.id} responsaveis={[]} assinaturas={assinaturas} somenteLeitura />
        </div>
      </div>
    </main>
  );
}
