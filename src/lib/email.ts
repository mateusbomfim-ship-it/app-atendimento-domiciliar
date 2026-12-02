/**
 * Envio de e-mail.
 *
 * shortcut: ainda nao ha provedor. Em desenvolvimento a mensagem inteira vai
 * para o terminal do `npm run dev`; em producao nada e enviado e so um aviso sem
 * conteudo vai para o log. Ligar um provedor (SMTP ou API) aqui antes de abrir
 * o "esqueci a senha" para usuarios reais.
 *
 * A mensagem nunca carrega dado clinico (regra 5), so o link de acesso.
 */
export async function enviarEmail(mensagem: {
  para: string;
  assunto: string;
  texto: string;
}): Promise<void> {
  if (process.env.NODE_ENV === "production") {
    console.error("[email] nenhum provedor configurado — mensagem não enviada");
    return;
  }

  console.log(
    `\n[email] (desenvolvimento, não enviado)\nPara: ${mensagem.para}\nAssunto: ${mensagem.assunto}\n\n${mensagem.texto}\n`,
  );
}
