# syntax=docker/dockerfile:1
# =============================================================================
# apps/web — production image  →  ghcr.io/artpromedia/aivo-web-learner
# -----------------------------------------------------------------------------
# Build context MUST be the repo root (monorepo lockfile + workspace manifests):
#   docker build -f apps/web/Dockerfile -t aivo-web-learner .
#
# Runtime defaults to in-process PGlite (writable /data) so the container is healthy
# with zero external infra; set DATABASE_URL to switch to managed Postgres 16.
# Listens on :3000 and serves the liveness/readiness probe at /api/health (matches
# infra/rollouts/web-learner-rollout.yaml + infra/k8s).
# =============================================================================

FROM node:22-bookworm-slim AS base
ENV PNPM_HOME=/pnpm PATH=/pnpm:$PATH
RUN corepack enable && corepack prepare pnpm@10.26.1 --activate
WORKDIR /app

# --- build -------------------------------------------------------------------
FROM base AS builder
ENV NEXT_TELEMETRY_DISABLED=1
COPY . .
# Install only the @aivo/web dependency closure. The app has no @aivo/* workspace deps,
# so none of the other packages' native modules (argon2/sharp/…) are fetched or built.
RUN pnpm install --frozen-lockfile --filter @aivo/web...
ENV NODE_ENV=production
# NODE_OPTIONS: the web Next.js build sits right at Node's default ~2 GB
# old-space ceiling and OOMs (exit 134 "Ineffective mark-compacts near heap
# limit"), the same class ci.yml and e2e-realinfra.yml already mitigate for
# their build steps; buildkit gives this process no more than they do. Builder
# stage only: the runner stage starts from a fresh base image and inherits
# nothing set here.
# NEXT_SKIP_BUILD_CHECKS: even with the raised heap the in-build lint + type-check pass OOMs
# the build worker; CI's turbo typecheck/lint gates already cover this commit
# (see next.config.mjs), so the image build only compiles.
#
# The heap ceiling and NEXT_BUILD_CACHE are the settings ci.yml measured for
# this build on the 2-core, 7.9 GB hosted runner (verify-build-target
# @aivo/web): with an 8192 MB ceiling and webpack's on-disk cache the build
# peaks near 9.1 GB and the kernel kills it; with 5120 MB and the cache off it
# peaks near 6.2 GB. The image build hit that limit on 91d1e9d7c (Web image
# run 43743687016: "Next.js build worker exited with ... SIGKILL", "cannot
# allocate memory"). The builder stage is thrown away, so the cache it would
# write is never read again.
ENV NODE_OPTIONS=--max-old-space-size=5120
ENV NEXT_BUILD_CACHE=off
ENV NEXT_SKIP_BUILD_CHECKS=1
RUN pnpm --filter @aivo/web build

# --- runtime -----------------------------------------------------------------
FROM node:22-bookworm-slim AS runner
# Exact-SHA identity: CI passes GIT_COMMIT (reusable-docker-build appends it;
# web-image.yml passes it explicitly). /api/health exposes it as `sha`, which
# the deploy-staging journey-evidence gate asserts against the deployed commit.
ARG GIT_COMMIT
ENV GIT_SHA=${GIT_COMMIT}
# node:22-bookworm-slim can lag Debian security fixes; Build & Publish gates on
# fixable CRITICALs, so upgrade its packages against the current archive.
RUN echo "security upgrade for ${GIT_COMMIT}" >/dev/null \
    && apt-get update \
    && apt-get upgrade -y --no-install-recommends \
    && rm -rf /var/lib/apt/lists/*

ENV NODE_ENV=production \
    NEXT_TELEMETRY_DISABLED=1 \
    PORT=3000 \
    HOSTNAME=0.0.0.0 \
    PGLITE_DATA_DIR=/data
WORKDIR /app

# Runtime never executes a package manager (CMD is plain `node server.js`;
# the healthcheck uses node fetch). Strip npm + corepack so their BUNDLED
# dependencies never ship: npm vendors its own node_modules (e.g. node-tar —
# CVE-2026-59873 tripped the CRITICAL trivy gate on every node image), which
# no lockfile of ours can patch. Removing the package managers removes the
# vulnerable code, the whole future class of npm-vendored CVEs, and a
# supply-chain attack surface (no installs possible inside a running pod).
RUN rm -rf /usr/local/lib/node_modules/npm \
           /usr/local/lib/node_modules/corepack \
           /usr/local/bin/npm /usr/local/bin/npx /usr/local/bin/corepack

# Self-contained Next.js server + the assets the file tracer does not bundle.
COPY --from=builder /app/apps/web/.next/standalone ./
COPY --from=builder /app/apps/web/.next/static     ./apps/web/.next/static
COPY --from=builder /app/apps/web/public           ./apps/web/public
# Drizzle reads .sql migrations at runtime from <cwd>/src/server/db/migrations
# (server.js chdir's into apps/web). This is a runtime path the tracer never copies,
# so bring it in explicitly — without it DB init and /api/health (503) fail.
COPY --from=builder /app/apps/web/src/server/db/migrations ./apps/web/src/server/db/migrations
# LegalPage reads src/content/legal/*.md at runtime via fs.readFile (process.cwd()).
# The standalone tracer doesn't bundle non-JS content, so copy it explicitly —
# otherwise /privacy, /terms, /coppa, … throw a server-side exception.
COPY --from=builder /app/apps/web/src/content ./apps/web/src/content
COPY --from=builder /app/scripts/release ./scripts/release
COPY --from=builder /app/scripts/ci ./scripts/ci
COPY --from=builder /app/apps/mobile/scripts/e2e-test-plan.mjs ./apps/mobile/scripts/e2e-test-plan.mjs

# Unprivileged runtime; /data holds the demo PGlite DB (ignored when DATABASE_URL is set).
RUN mkdir -p /data && chown node:node /data
USER node

EXPOSE 3000
VOLUME ["/data"]

# Container-level health mirrors the k8s probes.
HEALTHCHECK --interval=30s --timeout=5s --start-period=60s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:'+(process.env.PORT||3000)+'/api/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"

CMD ["node", "apps/web/server.js"]
