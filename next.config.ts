import type { NextConfig } from "next";

// Horarios de sessao sao formatados no servidor. Sem isto, um container em UTC
// mostra a sessao das 14h como 17h e a das 22h30 no dia seguinte. O ambiente
// ainda pode sobrescrever (ex.: profissional em Manaus).
process.env.TZ ??= "America/Sao_Paulo";

const nextConfig: NextConfig = {
  // Build enxuto para a imagem Docker de producao (Dockerfile).
  output: "standalone",
  experimental: {
    // O padrao e 1 MB, e foto de celular chega com 2-5 MB. Folga acima dos 5 MB
    // da regra 11 para o envelope multipart; o limite real e conferido em imagem.ts.
    serverActions: { bodySizeLimit: "6mb" },
  },
};

export default nextConfig;
