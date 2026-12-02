import type { Metadata } from "next";
import { Figtree } from "next/font/google";
import { cookies } from "next/headers";
import "./globals.css";

const figtree = Figtree({
  variable: "--font-figtree",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: { default: "TeraLar", template: "%s · TeraLar" },
  description: "Registro de sessões e evolução para quem atende em casa",
};

// Cookie "tema" gravado pelo SeletorTema. Lido no servidor para a pagina ja
// chegar no tema certo, sem piscar. Qualquer outro valor = seguir o sistema.
const CLASSE_TEMA: Record<string, string> = { escuro: "dark", claro: "claro" };

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const tema = (await cookies()).get("tema")?.value ?? "";

  return (
    <html
      lang="pt-BR"
      className={`${figtree.variable} ${CLASSE_TEMA[tema] ?? ""} h-full font-sans antialiased`}
    >
      <body className="min-h-full flex flex-col">{children}</body>
    </html>
  );
}
