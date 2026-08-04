import { fileURLToPath } from "node:url";

import { loadEnv } from "vite";
import { defineConfig } from "vitest/config";

// Os testes falam com o Postgres de desenvolvimento, entao precisam do .env.
// loadEnv com prefixo vazio traz todas as variaveis, nao so as VITE_*.
const ambiente = loadEnv("development", process.cwd(), "");
process.env.DATABASE_URL ??= ambiente.DATABASE_URL;
process.env.SESSAO_SECRET ??= ambiente.SESSAO_SECRET;

export default defineConfig({
  resolve: {
    alias: {
      "@": fileURLToPath(new URL("./src", import.meta.url)),
    },
  },
  test: {
    environment: "node",
    include: ["src/**/*.teste.ts", "src/**/*.teste.tsx"],
    // Os testes compartilham o mesmo banco; em paralelo um apagaria as contas
    // do outro no meio da execucao.
    fileParallelism: false,
  },
});
