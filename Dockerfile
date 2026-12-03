# Imagem de producao do app. Usada pelo docker-compose.producao.yml.
# Debian slim, nao Alpine: sharp e @node-rs/argon2 sao nativos e os binarios
# prontos para glibc sao os mais testados.

FROM node:24-slim AS dependencias
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci

FROM node:24-slim AS build
WORKDIR /app
COPY --from=dependencias /app/node_modules ./node_modules
COPY . .
ENV NEXT_TELEMETRY_DISABLED=1
RUN npm run build

FROM node:24-slim AS execucao
WORKDIR /app
ENV NODE_ENV=production \
    NEXT_TELEMETRY_DISABLED=1 \
    PORT=3000 \
    HOSTNAME=0.0.0.0 \
    # O next.config.ts define o TZ, mas o servidor standalone nao o executa ao subir.
    TZ=America/Sao_Paulo

COPY --from=build --chown=node:node /app/.next/standalone ./
COPY --from=build --chown=node:node /app/.next/static ./.next/static
COPY --from=build --chown=node:node /app/public ./public
# Lidas do disco pelo relatorio PDF (process.cwd()/src/fontes).
COPY --from=build --chown=node:node /app/src/fontes ./src/fontes

# Diretorio dos arquivos quando ARMAZENAMENTO=disco; o compose monta um volume aqui.
RUN mkdir -p /app/arquivos && chown node:node /app/arquivos

USER node
EXPOSE 3000
CMD ["node", "server.js"]
