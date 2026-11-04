# syntax=docker/dockerfile:1
# =============================================================================
# apps/platform-admin — production image → ghcr.io/artpromedia/aivo-web-platform-admin
# -----------------------------------------------------------------------------
# The INTERNAL Platform Admin control plane. Deployed ONLY to
# admin.aivolearning.com behind Cloudflare Access. This is a separate build
# output, image, and deployment from the customer-facing apps/web (§14).
#
# Build context MUST be the repo root (monorepo lockfile + workspace manifests):
#   docker build -f apps/platform-admin/Dockerfile -t aivo-web-platform-admin .
#
# Listens on :3000 and serves the probe at /api/health.
# =============================================================================

FROM node:22-bookworm-slim@sha256:4b150b48b4116e2a22f2c39cc27025fbf4f153e2078fd3b14d159fdb5c7279da AS base
ENV PNPM_HOME=/pnpm PATH=/pnpm:$PATH
RUN corepack enable && corepack prepare pnpm@10.26.1 --activate
WORKDIR /app

# --- build -------------------------------------------------------------------
FROM base AS builder
ENV NEXT_TELEMETRY_DISABLED=1
COPY . .
# Install the platform-admin dependency closure (includes the @aivo/security
# workspace package). Lifecycle scripts are skipped for reproducibility; the
# workspace build below compiles @aivo/security's dist via turbo (^build).
RUN pnpm install --frozen-lockfile --ignore-scripts --filter "@aivo/platform-admin..."
ENV NODE_ENV=production
# turbo builds @aivo/security (dependsOn ^build) before the Next.js app.
RUN pnpm turbo build --filter=@aivo/platform-admin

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
    PORT=3000 \
    HOSTNAME=0.0.0.0 \
    DEPLOYMENT_MARKER=platform-admin
# Exact-SHA identity (UX pack 2026-10-19, Q01/Q17): CI passes GIT_COMMIT
# (platform-admin-image.yml, reusable-docker-build); /api/health exposes it
# as `sha` so a release check can tie admin evidence to the build, as the web
# app already does. The ARG default "unknown" reports as null, never a match.
ENV GIT_SHA=${GIT_COMMIT}
WORKDIR /app

# Runtime never executes a package manager (CMD is plain `node server.js`).
# Strip npm + corepack so their bundled dependencies never ship (npm vendors
# node-tar — CVE-2026-59873 tripped the CRITICAL trivy gate) — see
# apps/web/Dockerfile for the full rationale.
RUN rm -rf /usr/local/lib/node_modules/npm \
           /usr/local/lib/node_modules/corepack \
           /usr/local/bin/npm /usr/local/bin/npx /usr/local/bin/corepack

# Security: run as a non-root user.
RUN useradd --system --uid 1001 --gid 0 nextjs

COPY --from=builder /app/apps/platform-admin/.next/standalone ./
COPY --from=builder /app/apps/platform-admin/.next/static     ./apps/platform-admin/.next/static
COPY --from=builder /app/apps/platform-admin/public           ./apps/platform-admin/public

USER 1001
EXPOSE 3000

HEALTHCHECK --interval=30s --timeout=5s --start-period=40s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:'+(process.env.PORT||3000)+'/api/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"

CMD ["node", "apps/platform-admin/server.js"]
