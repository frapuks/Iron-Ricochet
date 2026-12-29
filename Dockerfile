# syntax=docker/dockerfile:1
# Everything is compiled on the machine that builds the image ($BUILDPLATFORM), never on the target:
# Next.js, Tailwind and Prisma have no native tools for linux/arm/v7. The result is plain JavaScript
# and WebAssembly, so the same files run on every architecture.
FROM --platform=$BUILDPLATFORM node:24-bookworm-slim AS build
RUN apt-get update -y && apt-get install -y --no-install-recommends openssl ca-certificates \
 && rm -rf /var/lib/apt/lists/*
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1
# prisma/ and prisma.config.ts are needed because postinstall runs `prisma generate`.
COPY package.json package-lock.json prisma.config.ts ./
COPY prisma ./prisma
RUN npm ci
COPY . .
# src/generated is git-ignored and excluded from the context: generate it here.
RUN npx prisma generate && npm run build
# A native module would be built for this machine and crash on another one.
RUN native="$(find .next/standalone -name '*.node')"; \
    if [ -n "$native" ]; then echo "Native modules in the standalone output:" "$native" >&2; exit 1; fi

# Alpine and not node:24-*: the official Node images stopped at Node 22 for linux/arm/v7,
# Alpine still builds Node 24 for it. Same base on every architecture, so what we test is what runs.
FROM alpine:3.24 AS runner
# icu-data-full: Alpine's Node only knows English otherwise (French dates and lists).
RUN apk add --no-cache "nodejs~24" icu-data-full \
 && addgroup -g 1000 node && adduser -u 1000 -G node -D node
WORKDIR /app
ENV NODE_ENV=production \
    NEXT_TELEMETRY_DISABLED=1 \
    HOSTNAME=0.0.0.0 \
    PORT=3000
COPY --from=build --chown=node:node /app/.next/standalone ./
COPY --from=build --chown=node:node /app/.next/static ./.next/static
COPY --from=build --chown=node:node /app/public ./public
COPY --from=build --chown=node:node /app/messages ./messages
COPY --chown=node:node prisma/migrations ./prisma/migrations
COPY --chown=node:node scripts/migrate.mjs ./scripts/migrate.mjs
COPY --chown=node:node docker/entrypoint.sh ./docker/entrypoint.sh
USER node
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=60s --retries=3 \
  CMD ["node", "-e", "fetch('http://127.0.0.1:3000/api/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"]
ENTRYPOINT ["docker/entrypoint.sh"]
