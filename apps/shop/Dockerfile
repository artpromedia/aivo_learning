# syntax=docker/dockerfile:1
# Build from the monorepo root:
#   docker build -f apps/shop/Dockerfile -t aivo-shop .

FROM node:22-bookworm-slim AS base
ENV PNPM_HOME=/pnpm PATH=/pnpm:$PATH
RUN corepack enable && corepack prepare pnpm@10.26.1 --activate
WORKDIR /app

FROM base AS builder
ENV NEXT_TELEMETRY_DISABLED=1
COPY . .
RUN pnpm install --frozen-lockfile --filter @aivo/shop...
ENV NODE_ENV=production
RUN pnpm --filter @aivo/shop build

FROM node:22-bookworm-slim AS runner
ARG GIT_COMMIT=unknown
RUN echo "security upgrade for ${GIT_COMMIT}" >/dev/null \
    && apt-get update \
    && apt-get upgrade -y --no-install-recommends \
    && rm -rf /var/lib/apt/lists/*

ENV NODE_ENV=production \
    NEXT_TELEMETRY_DISABLED=1 \
    PORT=3300 \
    HOSTNAME=0.0.0.0
ENV GIT_SHA=${GIT_COMMIT}
WORKDIR /app
RUN rm -rf /usr/local/lib/node_modules/npm \
           /usr/local/lib/node_modules/corepack \
           /usr/local/bin/npm /usr/local/bin/npx /usr/local/bin/corepack

COPY --from=builder /app/apps/shop/.next/standalone ./
COPY --from=builder /app/apps/shop/.next/static ./apps/shop/.next/static
COPY --from=builder /app/apps/shop/public ./apps/shop/public

USER node
EXPOSE 3300
CMD ["node", "apps/shop/server.js"]
