# syntax=docker/dockerfile:1
# =============================================================================
# apps/help-center — production image → ghcr.io/artpromedia/aivo-help-center
# -----------------------------------------------------------------------------
# Build context MUST be the repo root (monorepo lockfile + workspace manifests):
#   docker build -f apps/help-center/Dockerfile -t aivo-help-center .
#
# The public help surface renders from a file-backed seed catalog and needs zero
# external infra to be healthy. Set DATABASE_URL to use the managed Postgres
# content/feedback/support store; the writable /data volume backs the local store
# (support requests, feedback, editorial drafts) when no database is configured.
# Listens on :3100 and serves the probe at /api/health.
# =============================================================================

FROM node:22-bookworm-slim@sha256:4b150b48b4116e2a22f2c39cc27025fbf4f153e2078fd3b14d159fdb5c7279da AS base
ENV PNPM_HOME=/pnpm PATH=/pnpm:$PATH
RUN corepack enable && corepack prepare pnpm@10.26.1 --activate
WORKDIR /app

# --- build -------------------------------------------------------------------
FROM base AS builder
ENV NEXT_TELEMETRY_DISABLED=1
COPY . .
# The help-center has no @aivo/* workspace runtime deps, so only its own
# dependency closure is installed — no other packages' native modules are built.
RUN pnpm install --frozen-lockfile --filter @aivo/help-center...
ENV NODE_ENV=production
RUN pnpm --filter @aivo/help-center build

# --- runtime -----------------------------------------------------------------
FROM node:22-bookworm-slim@sha256:4b150b48b4116e2a22f2c39cc27025fbf4f153e2078fd3b14d159fdb5c7279da AS runner
ARG GIT_COMMIT=unknown
# Apply Debian security updates to the base image; see apps/web/Dockerfile.
RUN echo "security upgrade for ${GIT_COMMIT}" >/dev/null \
    && apt-get update \
    && apt-get upgrade -y --no-install-recommends \
    && rm -rf /var/lib/apt/lists/*

ENV NODE_ENV=production \
    NEXT_TELEMETRY_DISABLED=1 \
    PORT=3100 \
    HOSTNAME=0.0.0.0 \
    HELP_DATA_DIR=/data
WORKDIR /app

# Runtime never executes a package manager (CMD is plain `node server.js`).
# Strip npm + corepack so their bundled dependencies never ship (npm vendors
# node-tar — CVE-2026-59873 tripped the CRITICAL trivy gate) — see
# apps/web/Dockerfile for the full rationale.
RUN rm -rf /usr/local/lib/node_modules/npm \
           /usr/local/lib/node_modules/corepack \
           /usr/local/bin/npm /usr/local/bin/npx /usr/local/bin/corepack

COPY --from=builder /app/apps/help-center/.next/standalone ./
COPY --from=builder /app/apps/help-center/.next/static     ./apps/help-center/.next/static
COPY --from=builder /app/apps/help-center/public           ./apps/help-center/public
# SQL migration applied against the managed Postgres store when DATABASE_URL is set.
COPY --from=builder /app/apps/help-center/src/server/db/migrations ./apps/help-center/src/server/db/migrations

RUN mkdir -p /data && chown node:node /data
USER node

EXPOSE 3100
VOLUME ["/data"]

HEALTHCHECK --interval=30s --timeout=5s --start-period=40s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:'+(process.env.PORT||3100)+'/api/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"

CMD ["node", "apps/help-center/server.js"]
