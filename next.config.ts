import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  experimental: {
    // O padrao e 1 MB, e foto de celular chega com 2-5 MB. Folga acima dos 5 MB
    // da regra 11 para o envelope multipart; o limite real e conferido em imagem.ts.
    serverActions: { bodySizeLimit: "6mb" },
  },
};

export default nextConfig;
