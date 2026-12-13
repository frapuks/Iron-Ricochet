# syntax=docker/dockerfile:1
# Shared base: OpenSSL 3 must be present before Prisma is installed, so that npm fetches
# the openssl-3.0.x schema engine (the one the runner needs) instead of the 1.1.x one.
FROM node:24-bookworm-slim AS base
RUN apt-get update -y && apt-get install -y --no-install-recommends openssl ca-certificates \
 && rm -rf /var/lib/apt/lists/*

FROM base AS deps
WORKDIR /app
# prisma/ and prisma.config.ts are needed because postinstall runs `prisma generate`.
COPY package.json package-lock.json ./
COPY prisma ./prisma
COPY prisma.config.ts ./
RUN npm ci

# Minimal install of the Prisma CLI (and what prisma.config.ts imports), pinned to
# the versions locked in the project, used only to run migrations at startup.
FROM base AS migrate
WORKDIR /migrate
COPY --from=deps /app/node_modules/prisma/package.json /tmp/prisma.json
COPY --from=deps /app/node_modules/dotenv/package.json /tmp/dotenv.json
RUN node -e 'const v=f=>require(f).version;require("fs").writeFileSync("package.json",JSON.stringify({private:true,dependencies:{prisma:v("/tmp/prisma.json"),dotenv:v("/tmp/dotenv.json")}}))' \
 && npm install --omit=dev --no-audit --no-fund \
 && ls node_modules/@prisma/engines | grep -q "openssl-3.0.x"
COPY prisma ./prisma
COPY prisma.config.ts ./

FROM node:24-bookworm-slim AS build
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1
COPY --from=deps /app/node_modules ./node_modules
COPY . .
# src/generated is git-ignored and excluded from the context: generate it here.
RUN npx prisma generate && npm run build

FROM base AS runner
WORKDIR /app
ENV NODE_ENV=production \
    NEXT_TELEMETRY_DISABLED=1 \
    PRISMA_HIDE_UPDATE_MESSAGE=1 \
    HOSTNAME=0.0.0.0 \
    PORT=3000
COPY --from=build --chown=node:node /app/.next/standalone ./
COPY --from=build --chown=node:node /app/.next/static ./.next/static
COPY --from=build --chown=node:node /app/public ./public
COPY --from=build --chown=node:node /app/messages ./messages
COPY --from=migrate --chown=node:node /migrate /app/migrate
COPY --chown=node:node docker/entrypoint.sh ./docker/entrypoint.sh
USER node
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=30s --retries=3 \
  CMD ["node", "-e", "fetch('http://127.0.0.1:3000/api/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"]
ENTRYPOINT ["docker/entrypoint.sh"]
