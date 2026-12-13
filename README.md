---
status: current
owner: engineering-platform
last_verified: 2026-11-27
---

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="apps/web/public/assets/aivo-logo-white.png">
    <img src="apps/web/public/assets/aivo-logo-purple.png" alt="AIVO Learning logo" width="420">
  </picture>
</p>

<h1 align="center">AIVO Learning</h1>

<p align="center"><strong>Adaptive learning platform: multi-source assessment evidence, a governed per-learner learning brain, structured adaptive lessons in 14 specialized tutor shells, family and care-team collaboration, a Living IEP workflow, and enterprise administration — on web and mobile.</strong></p>

<p align="center">
  <a href="https://github.com/artpromedia/aivo_learning/actions/workflows/ci.yml"><img src="https://github.com/artpromedia/aivo_learning/actions/workflows/ci.yml/badge.svg?branch=main" alt="CI workflow status on main"></a>
  <a href="https://github.com/artpromedia/aivo_learning/actions/workflows/e2e.yml"><img src="https://github.com/artpromedia/aivo_learning/actions/workflows/e2e.yml/badge.svg?branch=main" alt="E2E workflow status on main"></a>
  <a href="https://github.com/artpromedia/aivo_learning/actions/workflows/build-artifacts.yml"><img src="https://github.com/artpromedia/aivo_learning/actions/workflows/build-artifacts.yml/badge.svg?branch=main" alt="Build and publish artifacts workflow status on main"></a>
  <a href="https://github.com/artpromedia/aivo_learning/actions/workflows/security.yml"><img src="https://github.com/artpromedia/aivo_learning/actions/workflows/security.yml/badge.svg?branch=main" alt="Security and supply-chain workflow status on main"></a>
</p>

AIVO Learning builds an evidence-backed picture of how each learner actually learns — from an adaptive baseline plus parent, caregiver, teacher, and therapist input — and uses it to shape structured lessons delivered by specialized AI tutors. Lessons apply the presentation settings recorded for the learner, such as read-aloud, larger text, a dyslexia-friendly font and low stimulation. Progress evidence flows back into the learner's profile and, where an IEP applies, into a governed review workflow.

**Responsible use.** AI in this platform provides decision support and instructional adaptation. Parents, educators, therapists, administrators, and formally authorized IEP teams retain human authority: AI never determines eligibility, diagnoses a learner, selects placement, or activates or amends an IEP on its own.

> **Private repository.** This is a proprietary AIVO codebase for authorized contributors. See [Access, contribution, and licensing](#access-contribution-and-licensing).

## Contents

[Overview](#overview) · [Product flow](#product-flow) · [Core capabilities](#core-capabilities) · [User and administrative surfaces](#user-and-administrative-surfaces) · [Architecture](#architecture) · [Repository map](#repository-map) · [Source-of-truth contracts](#source-of-truth-contracts) · [Technology stack](#technology-stack) · [Prerequisites](#prerequisites) · [Quick start](#quick-start) · [Development modes](#development-modes) · [Environment configuration](#environment-configuration) · [Database and migrations](#database-and-migrations) · [Common commands](#common-commands) · [Testing and release gates](#testing-and-release-gates) · [Design system, accessibility, and localization](#design-system-accessibility-and-localization) · [Security, privacy, and tenancy](#security-privacy-and-tenancy) · [Living IEP and responsible AI](#living-iep-and-responsible-ai) · [Deployment](#deployment) · [Engineering invariants](#engineering-invariants) · [Documentation map](#documentation-map) · [Troubleshooting](#troubleshooting) · [Project status](#project-status) · [Access, contribution, and licensing](#access-contribution-and-licensing)

## Overview

AIVO is designed on the premise that learners differ in how they communicate, process and regulate, so instruction should adapt on those axes and not only on difficulty. Which learner groups that design has been evaluated for, and which public claims stay withdrawn until it has, is recorded in [docs/release/launch-coverage-matrix.json](docs/release/launch-coverage-matrix.json).

The pipeline works like this:

1. **Assessments** — an adaptive baseline ("Discovery Adventure") plus structured input from parents, caregivers, teachers, and therapists — land in an append-only **evidence ledger** ([ADR 0009](docs/adr/0009-assessment-evidence-ledger-and-profile-synthesis.md)). Contradictions are retained as ranges, never averaged; adult reports can never alter a learner's directly measured performance.
2. A deterministic synthesizer composes the versioned **learning brain** (the "Main Brain"): per-subject mastery, a functioning-level record (one of five levels), accommodations, and sensory and communication settings. The functioning level is meant to change presentation only, never what is taught; the [2026-12-05 special-needs red-team audit](docs/release/2026-12-05-special-needs-redteam-audit.md) (finding LM1) found that it still changes content, and no evaluation of learning per level exists. Brains are **parent-governed** — only approved or amended brains admit a lesson ([docs/learning-brain-tutor-adaptation.md](docs/learning-brain-tutor-adaptation.md)).
3. The brain feeds a read-only adaptation profile into **structured adaptive lessons** rendered by one of **14 specialized tutor shells** (plus a homework mode) — not an open-ended chatbot ([docs/tutor-registry.md](docs/tutor-registry.md)).
4. Mastery and progress evidence flows back into the brain and, for learners with an IEP, into the **Living IEP** lifecycle, where AI-drafted content and typed change proposals move only through human review, parent consent, and version-bound signatures ([ADR 0010](docs/adr/0010-automated-iep-lifecycle.md)).

Two separations run through everything: **learner-facing vs. adult-facing information** (pedagogy rationale and brain internals are shown to adults, never to learners), and **AI assistance vs. human authority** (every consequential change is proposed, reviewed, and approved by people).

## Product flow

```mermaid
flowchart LR
    A["Baseline and multi-informant assessments"] --> B["Append-only evidence ledger with immutable snapshots"]
    B --> C["Deterministic learning-profile synthesis"]
    C --> D["Learning brain: versioned, parent-approved"]
    D --> E["Structured adaptive lessons in 14 tutor shells plus homework mode"]
    E --> F["Mastery and progress evidence"]
    F --> D
    F --> G["Typed change proposals from the Main Brain"]
    G --> H["Human review: team approval, parent consent, version-bound signatures"]
    H -- "approved amendments only" --> D
```

Proposals never mutate an active IEP or learning profile directly; an approved change produces an immutable amendment version and a profile update atomically, or not at all.

## Core capabilities

| Capability | Where it lives |
| --- | --- |
| Adaptive baseline and multi-informant assessments with an append-only evidence ledger | `services/assessment-svc`, [ADR 0009](docs/adr/0009-assessment-evidence-ledger-and-profile-synthesis.md) |
| Versioned, parent-governed learning brain with provenance and rollback | `services/brain-svc`, [docs/brain-clone-state-machine.md](docs/brain-clone-state-machine.md), [docs/brain-profile-provenance.md](docs/brain-profile-provenance.md) |
| 14 specialized tutor shells; homework is a mode, not a 15th tutor | [`packages/billing-entitlements`](packages/billing-entitlements) (identity), [`packages/lesson-shell`](packages/lesson-shell) (shells), [docs/tutor-registry.md](docs/tutor-registry.md) |
| Structured lesson runtime and Stage presentation layer | [`packages/lesson-shell`](packages/lesson-shell), [`packages/stage-engine`](packages/stage-engine), [docs/adaptive-tutor-lesson-shell.md](docs/adaptive-tutor-lesson-shell.md) |
| Homework intake with deterministic subject routing and never-do-it-for-them guardrails | [docs/homework-tutor-flow.md](docs/homework-tutor-flow.md) |
| Learning supports: scratch pad with handwriting and math recognition, and the accessibility profile. AAC boards and speech practice exist in code but are not ready for learners: no AAC symbol images ship (audit AT1) and audio capture is off (audit AT4) | [`packages/scratch-pad`](packages/scratch-pad), [`packages/aac-bridge`](packages/aac-bridge), [`packages/accessibility-contract`](packages/accessibility-contract), `services/math-recognizer-svc`, `services/speech-eval-svc` |
| Mastery and progress tracking feeding adaptation and recommendations | `services/mastery-svc`, `services/recommendation-svc` |
| Living IEP lifecycle: evidence-gated drafting, review, consent, signatures, policy-gated activation | [ADR 0010](docs/adr/0010-automated-iep-lifecycle.md), IEP domain in `apps/web/src/server/services/iep` and `services/assessment-svc` |
| Family and care-team collaboration for parents, caregivers, teachers, therapists | `services/family-svc`, role surfaces in `apps/web` |
| District, school, and sponsor-organization administration with seat licensing | `apps/web` admin consoles, [docs/enterprise/tenancy-and-rbac.md](docs/enterprise/tenancy-and-rbac.md) |
| Billing, plans, entitlements, seats, pilots, and device administration | `services/billing-svc`, [`packages/billing-entitlements`](packages/billing-entitlements) |
| SSO and LTI 1.3 integration surfaces | `services/integration-svc`, [`packages/sso`](packages/sso) |
| Audit hash chains, consent, residency, and data-governance controls | `services/audit-svc`, `services/data-governance-svc`, `packages/db` audit-chain modules |
| Localization contract (10 locales, Arabic RTL) and accessibility contract | [`packages/i18n-contract`](packages/i18n-contract), [`packages/accessibility-contract`](packages/accessibility-contract) |
| Internal platform operations: tenants, impersonation, feature flags, security ops, system health | [`apps/platform-admin`](apps/platform-admin), [docs/admin/platform-admin-separation.md](docs/admin/platform-admin-separation.md) |

Implementation depth varies by area; the generated inventories and readiness reports in [Project status](#project-status) are the honest source for what is wired end to end today.

## User and administrative surfaces

| Surface | Primary users | Location | Purpose |
| --- | --- | --- | --- |
| Web super-app | Learners, parents, caregivers, teachers, therapists, school/district admins, staff | [`apps/web`](apps/web) | The main product: learning, family, care-team, staff IEP, and organization admin surfaces plus the BFF API layer |
| Mobile super-app | Learner, parent, caregiver, teacher, therapist | [`apps/mobile`](apps/mobile) | Expo/React Native app sharing the web BFF API and canonical contracts |
| Help Center | Customers and support users | [`apps/help-center`](apps/help-center) | Independently deployable support site (`help.aivolearning.com`) |
| Shop / hardware storefront | Families and districts | [`apps/shop`](apps/shop) | Hardware storefront app (Aivo Pad deposits remain flag-gated off in production) |
| Platform Admin | Authorized internal operators only | [`apps/platform-admin`](apps/platform-admin) | Internal control plane (`admin.aivolearning.com`): tenants, impersonation, billing ops, feature flags, security, compliance |
| District and school administration | Organization administrators, SPED leads | `apps/web` under `/admin/district/**` and `/admin/school/**` | Customer-facing enterprise administration, deliberately separate from Platform Admin |

The current generated inventory ([docs/journey-inventory.json](docs/journey-inventory.json)) records **396 routes and 749 controls** in the web app. Platform Admin routes are inventoried separately in [docs/admin/platform-admin-route-inventory.json](docs/admin/platform-admin-route-inventory.json).

**Platform Admin is physically and logically separate** from customer-facing organization administration: its own Next.js app, session cookie, role set, container image, deployment pipeline, and network protections, with disjoint role lists enforced in [`packages/security`](packages/security). See [docs/admin/platform-admin-separation.md](docs/admin/platform-admin-separation.md).

## Architecture

```mermaid
flowchart TB
    subgraph Clients
        WEB["apps/web"]
        MOB["apps/mobile"]
        HELP["apps/help-center"]
        SHOP["apps/shop"]
        PADM["apps/platform-admin"]
    end
    subgraph BFF["Next.js BFF layer in apps/web"]
        RH["Route handlers under /api plus a single per-service proxy seam"]
    end
    subgraph Services["32 service directories: Fastify 5 and FastAPI"]
        IDT["Identity, tenancy, family, admin"]
        LRN["Learning, curriculum, mastery, assessment, homework, engagement"]
        AIS["AI, brain, tutor, model-serving, subject solvers, speech, recommendations"]
        BIZ["Billing, comms, integrations, i18n"]
        GOV["Audit, data governance, responsible AI, reports, research, status, alerts"]
    end
    subgraph Data["Data and messaging"]
        PG[("PostgreSQL 16 with RLS")]
        RD[("Redis 7")]
        NT[("NATS 2.10 JetStream")]
        OS[("S3-compatible object storage")]
    end
    subgraph Deploy["Delivery and operations"]
        GHCR["GHCR digest-pinned images"]
        K8S["Helm and Kustomize on Kubernetes (k3s)"]
        CFA["Cloudflare Access in front of Platform Admin"]
        OBS["Prometheus, Grafana, Sentry seams"]
    end
    WEB --> RH
    MOB --> RH
    PADM --> IDT
    HELP -.optional.-> BIZ
    RH --> Services
    Services --> Data
    GHCR --> K8S
    CFA --> PADM
```

How the pieces fit:

- **Shared contracts live in `packages/*`** — tutor identity, navigation, design tokens, states, locales, permissions — so every surface consumes one registry. Duplicating any of these lists is a review-blocking defect.
- **The browser never calls a service directly.** The web app's route handlers form a BFF; one proxy seam (`apps/web/src/app/api/bff/[svc]`) forwards to configured service URLs (`apps/web/src/lib/services/registry.ts`) and returns 503 when a service is unconfigured, letting local development fall back to the in-process backend.
- **Mobile shares contracts without duplicating business rules**: `apps/mobile` sits outside the pnpm workspace but aliases contract packages directly and calls the same `/api/**` handlers as the web app.
- **Platform Admin is isolated** end to end: separate app, cookie, audience-pinned session, image, pipeline, and Cloudflare Access at the edge (dashboard-managed, verified again by the app), with the role split enforced in `@aivo/security`.
- **Synchronous and event-driven communication coexist**: HTTP through the BFF and typed clients ([`packages/api-client`](packages/api-client), committed OpenAPI specs) plus NATS messaging — a durable JetStream event transport in the web tier and core NATS pub/sub for service realtime buses, typed in [`packages/events`](packages/events).
- **Canonical inventories**: [ci/components.json](ci/components.json) for deployable components and host routing; [docs/journey-inventory.json](docs/journey-inventory.json) for user journeys and controls.

## Repository map

| Path | Contents |
| --- | --- |
| [`apps/web`](apps/web) | Next.js 15 super-app: all role surfaces, marketing pages, BFF route handlers, in-process PGlite dev backend |
| [`apps/mobile`](apps/mobile) | Expo SDK 54 / React Native 0.81 app (npm-managed, outside the pnpm workspace) |
| [`apps/help-center`](apps/help-center) | Standalone Next.js support site |
| [`apps/shop`](apps/shop) | Hardware storefront app |
| [`apps/platform-admin`](apps/platform-admin) | Isolated internal control plane (Next.js) |
| [`services`](services) | 32 backend service directories (Fastify TypeScript and FastAPI Python; see [`ci/components.json`](ci/components.json) for the 38 deployable components) |
| [`packages`](packages) | 73 shared `@aivo/*` packages: contracts, registries, domain engines, UI/design, platform tooling |
| [`infra`](infra) | Helm chart, Kustomize overlays, Terraform (cluster, secrets, storage), Cloudflare edge cache rule, monitoring, backup |
| [`ci`](ci) | [`components.json`](ci/components.json) deployment inventory and its schema |
| [`scripts`](scripts) | Dev stack, environment checks, release auditors, CI gates, migration tooling |
| [`e2e`](e2e) | Standalone Playwright suite (API, browser UI, staging journey evidence) |
| [`docs`](docs) | Canonical index ([`docs/README.md`](docs/README.md)), ADRs, product/architecture docs, DevOps runbooks, generated inventories |

Note: `release/release-manifest.json` is a CI-generated artifact (produced by `scripts/ci/build-release-manifest.mjs` during builds), not a committed file.

<details>
<summary>Deployable component categories (from <code>ci/components.json</code> — 38 components)</summary>

[`ci/components.json`](ci/components.json) is the sole source of truth for deployable services, webapps, and mobile targets — do not maintain a parallel service list in workflows or docs.
</details>

<details>
<summary>Shared package categories (73 packages)</summary>

See [`packages/`](packages) for the full list of 73 `@aivo/*` packages spanning contracts/registries, domain engines, UI/design, and platform tooling.
</details>

## Source-of-truth contracts

Update the canonical source; never create a parallel registry. CI gates diff several of these against their consumers.

| Concern | Canonical source |
| --- | --- |
| Deployable components and host routing | [`ci/components.json`](ci/components.json) |
| User journeys and controls | [`docs/journey-inventory.json`](docs/journey-inventory.json) (regenerate with `pnpm journeys:inventory:write`) |
| Roles and permissions | [`packages/security`](packages/security) |
| Database schema and migrations | [`packages/db`](packages/db) |
| Design tokens | [`packages/design-tokens`](packages/design-tokens) |
| Navigation | [`packages/nav-registry`](packages/nav-registry) |
| Application states (22-state taxonomy) | [`packages/state-contract`](packages/state-contract) |
| Accessibility preferences and AAC input | [`packages/accessibility-contract`](packages/accessibility-contract) |
| Supported locales | [`packages/i18n-contract`](packages/i18n-contract) |
| Tutor identity, plans, and entitlements | [`packages/billing-entitlements`](packages/billing-entitlements) |
| Tutor lesson shells and pedagogy metadata | [`packages/lesson-shell`](packages/lesson-shell) |
| Release auditors | [`scripts/run-all-audits.mjs`](scripts/run-all-audits.mjs) |

## Technology stack

| Layer | Technology | Version (from current manifests) |
| --- | --- | --- |
| Runtime | Node.js | 22 ([`.nvmrc`](.nvmrc): 22.22.1; engines `>=22`) |
| Package manager | pnpm (via Corepack) | 10.26.1 |
| Monorepo | Turborepo | ^2.5.0 |
| Language | TypeScript | ^5.7 (workspace), ~5.9.2 (mobile) |
| Web apps | Next.js / React | ^15.5.28 / ^19.0.0 (`web`, `help-center`, `platform-admin`) |
| Mobile | Expo / React Native / React | ~54.0.37 / 0.81.5 / 19.1.0 |
| Node services | Fastify | 5.x |
| Python services | FastAPI on Python 3.12 | >=0.121.0 |
| Database | PostgreSQL | 16 (CloudNativePG in cluster) |
| ORM / migrations | Drizzle ORM / drizzle-kit | ^0.45.2 / ^0.30.5 in `packages/db` |
| Local web dev store | PGlite | ^0.2.17 (in-process, dev only) |
| Cache | Redis | 7 |
| Messaging | NATS with JetStream | 2.10 |
| Testing | Vitest, Playwright, Jest/jest-expo, `node --test`, pytest | per package manifests |
| Orchestration | Kubernetes (k3s), Helm, Kustomize | chart [`infra/helm/aivo-service`](infra/helm/aivo-service); kubectl 1.30 / kustomize 5.6 pinned in CI |
| Registry | GHCR | `ghcr.io/artpromedia`, immutable `sha-<commit>` tags |
| CI/CD | GitHub Actions | 85 workflows in [`.github/workflows`](.github/workflows) |
| Edge controls | Cloudflare DNS/CDN proxy and Platform Admin cache-bypass rule (Terraform); Cloudflare Zero Trust Access application for Platform Admin (dashboard-managed) | [`infra/cloudflare`](infra/cloudflare) |
| Mobile delivery | EAS build/update | [`apps/mobile/eas.json`](apps/mobile/eas.json) |

## Prerequisites

- **Git** and a shell.
- **Node.js 22** — match [`.nvmrc`](.nvmrc) (`nvm use`).
- **pnpm 10.26.1** — `corepack enable && corepack prepare pnpm@10.26.1 --activate` (the root `packageManager` field pins it).
- **Docker + Docker Compose** — only for infrastructure-backed testing (Postgres/Redis/NATS via [`docker-compose.e2e.yml`](docker-compose.e2e.yml)) and E2E infra suites.
- **PostgreSQL 16** — only for the service-backed stack or `packages/db` work; the default web dev mode needs no database server.
- **Xcode / Android Studio** — only for native mobile device builds; **EAS CLI** only for mobile release operations.

The fastest web startup requires none of the optional items.

## Quick start

Verified default path (web app, zero infrastructure):

```bash
git clone git@github.com:artpromedia/aivo_learning.git
cd aivo_learning
corepack enable && corepack prepare pnpm@10.26.1 --activate
pnpm install --frozen-lockfile
pnpm web:dev
```

Open **http://localhost:3000**. In this mode:

- **PGlite** (in-process Postgres) backs the web app because `DATABASE_URL` is unset; data lives in `apps/web/.aivo-data/` and demo data seeds on first run. A tested guard blocks this path in staging/production.
- **Deterministic AI fallbacks** apply because `AI_SVC_URL` is unset — the embedded web brain (`apps/web/src/server/brain/llm.ts`), tutors, and IEP drafter run grounded, deterministic logic instead of calling `ai-svc` (no vendor API key is used directly in `apps/web`).
- Stripe, Postmark/Twilio, Redis, NATS, object storage, and the backend microservices are **not** active; BFF routes needing an unconfigured service return an explicit 503 and the surface falls back to the in-process backend.
- These fallbacks are **development behavior, not production architecture** — production runs real Postgres, real services, and configured AI providers.

To customize, `cp .env.example .env` and export what you need; `pnpm env:check:dev` validates your *shell environment* against the credential matrix, so a fresh clone reports the intentionally absent `DATABASE_URL` and JWT keys — expected until you run the service-backed stack. Local demo sign-in accounts are defined in [`packages/db/src/seed-demo.ts`](packages/db/src/seed-demo.ts) and documented in [docs/migration/WIRING-REPORT.md](docs/migration/WIRING-REPORT.md); they seed only in development.

## Development modes

| You are working on | Use | Needs |
| --- | --- | --- |
| Web UI, route handlers, most product surfaces | `pnpm web:dev` | Nothing else (PGlite + fallbacks) |
| Real service integration (identity, billing, comms, …) | `./scripts/dev-stack.sh up` | A reachable PostgreSQL |
| Everything in the workspace at once | `pnpm dev` | Significant resources |
| Mobile app | `cd apps/mobile && npm install && npm start` | Node 22; Expo Go or a simulator |
| Black-box E2E | `cd e2e && npm install && npx playwright test` | Chromium for UI project; Docker for infra suites |

<details>
<summary>Service-backed stack (<code>scripts/dev-stack.sh</code>)</summary>

```bash
./scripts/dev-stack.sh up      # start core services + web, wired together
./scripts/dev-stack.sh smoke   # sign in and assert real data end to end
./scripts/dev-stack.sh down    # stop everything the script started
```

`up` launches eight services — identity (3001), learning (3005), tutor (3006), family (3007), billing (3009), comms (3010), assessment (3012), admin (3013) — plus `apps/web` on **:3100** with every `*_SVC_URL` exported, generates a shared dev RS256 keypair in `.local/jwt-keys/`, and runs schema push + seeds best-effort. Logs and PID files are written to `.local/run/`. The script does **not** start PostgreSQL: it expects `DATABASE_URL` (default `postgresql://aivo:aivo@localhost:5432/aivo_e2e`) to point at a running server you provide (a local install, or the `postgres` service from [`docker-compose.e2e.yml`](docker-compose.e2e.yml) with `DATABASE_URL` adjusted to its published port).
</details>

<details>
<summary>Full workspace (<code>pnpm dev</code>)</summary>

`pnpm dev` runs `turbo dev`, which builds dependencies and then starts a **persistent dev task for every workspace app and service**. It is the most faithful mode and the most resource-hungry; prefer `pnpm web:dev` or the dev stack unless you need many services live simultaneously.
</details>

<details>
<summary>Mobile (<code>apps/mobile</code>, npm-managed, outside the workspace)</summary>

```bash
cd apps/mobile
npm install        # npm lockfile — do not use pnpm here
npm start          # Expo dev server: press i (iOS), a (Android), w (web), or scan the QR code
npm run typecheck
```

`EXPO_PUBLIC_API_URL` selects the backend: leave it empty to run entirely on bundled fixtures (offline demo), or point it at a running web app (`http://localhost:3000`) to exercise the same `/api/**` handlers the web client uses. EAS build profiles inject it per environment ([`apps/mobile/eas.json`](apps/mobile/eas.json)). See [apps/mobile/README.md](apps/mobile/README.md) and [apps/mobile/DEPLOYMENT.md](apps/mobile/DEPLOYMENT.md); Maestro device flows live in [`apps/mobile/.maestro`](apps/mobile/.maestro).
</details>

<details>
<summary>E2E (<code>e2e/</code>, deliberately outside the workspace)</summary>

The Playwright suite is standalone so the root frozen-lockfile install is never touched. It is a verification harness, not an everyday dev environment.

```bash
cd e2e
npm install                                  # standalone install
npx playwright test --project=api            # HTTP suite, no browser needed
npx playwright install chromium              # once, for UI journeys
npx playwright test                          # api + ui-chromium (boots apps/web itself)
```

The hermetic projects start `apps/web` automatically (PGlite, isolated `PGLITE_DATA_DIR`). Only the infra suites need Docker:

```bash
docker compose -f docker-compose.e2e.yml up -d --wait nats
npm run test:infra
docker compose -f docker-compose.e2e.yml down -v
```

See [e2e/README.md](e2e/README.md) for the staging journey-evidence project.
</details>

## Environment configuration

[`.env.example`](.env.example) documents the supported variables with **safe development placeholders only**, grouped as: core runtime, database, cache/queues (Redis, NATS), identity and service auth, AI providers (Anthropic/OpenAI; blank means deterministic fallbacks), feature flags, billing (Stripe), communications (Postmark, SMS mock default), S3-compatible object storage, observability (Sentry), and public `NEXT_PUBLIC_*` / `EXPO_PUBLIC_*` build variables. `.env.staging.example` and `.env.production.example` mirror the deployed shapes.

Rules:

- Staging and production secrets are **never committed**. Deployed secrets flow through GitHub environment secrets and the External Secrets / Vault workflow ([`infra/helm/external-secrets`](infra/helm/external-secrets), [`infra/k8s/external-secrets`](infra/k8s/external-secrets)).
- The canonical inventory of every credential — owner, environments, provisioning location — is the [environment credential matrix](docs/devops/environment-credential-matrix.md), enforced by [`scripts/env/check-env.mjs`](scripts/env/check-env.mjs) (`pnpm env:check:dev|staging|production`; production runs strict mode, which also rejects placeholder and localhost values).
- Provisioning guides: [GitHub secrets](docs/devops/github-secrets-provisioning.md) · [Kubernetes secrets](docs/devops/kubernetes-secrets-provisioning.md) · [validation runbook](docs/devops/env-validation-runbook.md).
- `NEXT_PUBLIC_*` / `EXPO_PUBLIC_*` variables are compiled into client bundles and are not secrets.
- Development AI fallbacks (no API key set) must never be described or configured as production AI behavior; production-like environments reject dev placeholders at boot.
- Interactive API docs (`/docs`, and `/redoc` and `/openapi.json` on the Python services) are served in `development` and `test` only. On staging, or where `NODE_ENV` is unset or unknown, a service serves them only while `<SERVICE>_DOCS_ENABLED=1` is set on it (for example `ADMIN_SVC_DOCS_ENABLED`, `AI_SVC_DOCS_ENABLED`); in production that setting stops the service from booting. Details, the service list and the open question about staging: [docs/security/api-docs-exposure.md](docs/security/api-docs-exposure.md).

## Database and migrations

[`packages/db`](packages/db) (`@aivo/db`) owns the canonical Drizzle schema (177 schema files), migrations, seeds, and tenancy helpers (`withTenantContext` for Postgres RLS). Migrations live in two trees — the drizzle-kit journal (`packages/db/drizzle/`) and hand-written SQL (`packages/db/migrations/`) — and **every migration must have a reviewed down migration** (`down/*.down.sql`), generated and checked by `packages/db/scripts/generate-down-migrations.mjs`. The web BFF additionally owns its in-process schema under `apps/web/src/server/db/`.

```bash
pnpm --filter @aivo/db db:migrate            # apply migrations (requires DATABASE_URL)
pnpm --filter @aivo/db db:seed               # base development seed
pnpm --filter @aivo/db db:seed:demo          # demo personas
pnpm --filter @aivo/db db:studio             # Drizzle Studio
pnpm db:check:down                           # every migration has a down migration
pnpm db:verify:reversibility                 # up → down → up cycle verification
```

The [Database Migrations workflow](.github/workflows/migrations.yml) is a blocking CI gate: it snapshots a previous release point, upgrades to HEAD, rolls back through the reviewed down migrations, verifies the restored schema with a normalized `pg_dump` diff, and upgrades again — for the `packages/db` journal, the web journal, and the plain SQL chains. `drizzle-kit push` is a local-development convenience only (the dev stack uses it against a throwaway database); production changes always go through journaled, reversible migrations applied by the deploy-time migration jobs.

**PGlite vs. PostgreSQL:** only the web app falls back to in-process PGlite when `DATABASE_URL` is unset, and only in development. `packages/db` and every backend service require real PostgreSQL.

## Common commands

| Task | Command |
| --- | --- |
| Web app dev server | `pnpm web:dev` |
| All workspace dev tasks | `pnpm dev` |
| Build / lint / typecheck / unit tests | `pnpm build` · `pnpm lint` · `pnpm typecheck` · `pnpm test` |
| Full release gate (66 auditors) | `pnpm release:gate` |
| Readiness reports | `pnpm readiness:report` · `pnpm readiness:ops-report` |
| Environment validation | `pnpm env:check:dev` (also `:staging`, `:production`) |
| Migration checks | `pnpm db:check:down` · `pnpm db:verify:reversibility` |
| Journey inventory (check / regenerate) | `pnpm journeys:inventory` · `pnpm journeys:inventory:write` |
| Localization audit | `pnpm i18n:audit` (strict: `pnpm i18n:audit:strict`) |
| Documentation hygiene audit | `pnpm audit:doc-hygiene` |
| Design-system gate | `pnpm ci:design-system` |
| Admin-boundary gate | `pnpm admin:separation` |
| Mobile/web parity | `pnpm check:mobile-web-parity` · `pnpm mobile:parity:strict` |
| Production surface audit | `pnpm prod:surface-contract` |

The full set (270+ root scripts) is in [`package.json`](package.json).

## Testing and release gates

Test layers: unit and contract tests (Vitest), BFF route tests, service integration tests against real Postgres/Redis containers, Python service tests, browser E2E ([`e2e/`](e2e): API, UI journeys, exact-SHA staging evidence), mobile component tests (jest-expo) plus Maestro device flows, the migration-cycle gate, accessibility checks (Help Center E2E + axe), agent evaluations, deploy smoke tests, and the release auditors.

The [CI workflow](.github/workflows/ci.yml) runs on every push: migration cycle, typecheck, lint, tests, build, coverage floor, Python validation, service integration, plus dedicated blocking gates — **admin-boundary leakage, adaptive-learning bypass, service `PORT` contract, Platform Admin fixture prevention, design-system drift, and i18n parity**. Browser E2E runs in the separate [E2E workflow](.github/workflows/e2e.yml).

```bash
pnpm release:gate
```

is the strict repository-level release-readiness command: it self-tests the gate engine, then runs **66 auditors** ([`scripts/run-all-audits.mjs`](scripts/run-all-audits.mjs)) covering — among others — no placeholder or "coming soon" surfaces, no production fixture or demo data, no fabricated read fallbacks, no persistence stubs, no route/RBAC/audit-trail drift, mobile parity, localization, documentation hygiene, adaptive-learning invariants, and port contracts. It is zero-tolerance: any P0–P3 finding fails the gate, with no allowlist or waiver mechanism, and evidence is written to `.sweep/`.

Current pass/fail state for any commit is visible in [GitHub Actions](https://github.com/artpromedia/aivo_learning/actions); this document makes no standing claim that a given SHA is green.

## Design system, accessibility, and localization

- **Design tokens** — [`packages/design-tokens`](packages/design-tokens): `tokens.json` compiles to committed CSS custom properties (web) and typed objects (mobile); CI fails if committed outputs drift from the source.
- **Navigation** — [`packages/nav-registry`](packages/nav-registry): one typed list of 68 destinations across the end-user roles drives the web sidebar/rail/bottom nav and the native tabs, with parity audits.
- **States** — [`packages/state-contract`](packages/state-contract): the 22-state taxonomy (loading, empty, permission, offline, conflict, …) shared by web, mobile, analytics, and tests.
- **Identity display** — [`packages/identity-display`](packages/identity-display): consistent name/initials rendering and fallbacks.
- **Accessibility** — [`packages/accessibility-contract`](packages/accessibility-contract): one per-learner profile (17 preferences spanning reading, audio, pacing, input) including AAC input methods with scan/dwell timing, consumed by both learner interfaces. The platform targets **WCAG 2.2 AA** with automated checks in CI ([docs/phase3/A11Y.md](docs/phase3/A11Y.md)); screen and workflow coverage varies by current implementation, and no formal certification is claimed here.
- **Localization** — [`packages/i18n-contract`](packages/i18n-contract): ten customer-facing locales (`en es fr de pt zh ja ko ar hi`) with Arabic as the RTL locale. Catalog completeness varies by surface — see [docs/i18n/i18n-release-certification.md](docs/i18n/i18n-release-certification.md) and `pnpm i18n:audit` before claiming a surface is fully translated.

## Security, privacy, and tenancy

- **RBAC** — 19 roles and a wire-stable permission enum in [`packages/security`](packages/security), enforced in three layers: navigation filtering (UX only), per-route JWT authorization, and data-scope checks. A separate per-relationship learner permission catalogue gates sensitive categories.
- **Tenancy** — the unit of tenancy is the organization or family; learners are federated units with their own brain, credential, and access grants. Isolation combines Postgres **RLS** (`withTenantContext`) with fail-closed per-learner grant resolution. See [docs/enterprise/tenancy-and-rbac.md](docs/enterprise/tenancy-and-rbac.md).
- **Platform/customer separation**: disjoint role sets for the internal control plane vs. enterprise admin, enforced at the door and per-resource; Platform Admin sits behind Cloudflare Access (Zero Trust team `aivolearning`, One-time PIN, staff email allowlist, managed in the Cloudflare dashboard; the app verifies the Access JWT in production) and then requires password plus MFA through identity-svc (Okta workforce SSO is not used for staff), with its own audience-pinned session, WebAuthn-capable **step-up authentication** for high-risk operations (impersonation, tenant suspension, billing mutation), and independent backend authorization.
- **Audit** — append-only audit events with hash-chain verification (`packages/db` audit modules, `services/audit-svc`), covering lifecycle transitions, admin operations, and impersonation.
- **Data governance** — consent, residency, retention, and deletion workflows through `services/data-governance-svc` and the residency/compliance API surfaces; production fixture prevention and no-demo-data gates run in the release auditors.
- **Secrets** — no secrets in the repo; deployed credentials flow through GitHub environment secrets and External Secrets/Vault (see [Environment configuration](#environment-configuration)); `gitleaks` and secret-preflight workflows run in CI.

Compliance posture: the platform is built to **support FERPA- and COPPA-aligned workflows** and follows a **SOC 2-aligned control and evidence architecture** (including evidence tooling in `admin-svc`). These are engineering statements, not certifications — consult [docs/phase3/COMPLIANCE.md](docs/phase3/COMPLIANCE.md) and current legal documentation for formal status.

## Living IEP and responsible AI

The IEP lifecycle ([ADR 0010](docs/adr/0010-automated-iep-lifecycle.md)) is one canonical state machine from `evidence_collecting` through `active`, with every transition recorded append-only:

- **Evidence readiness** is policy-driven per tenant; completion freezes an **immutable, hashed evidence snapshot** (sources, versions, provenance, conflicts kept as ranges).
- **AI-assisted drafting** generates from the frozen snapshot behind idempotency keys (a replayed event can never create a second draft); a quality gate rejects dispositive language (eligibility, diagnosis, placement), and a grounded deterministic builder is the fallback. The AI's v0 draft is preserved untouched forever; every human edit is a new hash-addressed version.
- **Team review → approvals → parent consent → version-bound signatures → policy-gated activation**: authority derives from active relationships, consent is parent-only, caregivers are advisory, and a signature is bound to the exact version hash — content changes void open signatures. Activation is the only draft-to-active path and re-verifies every condition.
- **Main Brain recommendations** on active IEPs are **typed patch proposals only** — whitelisted change shapes with rationale, evidence references, and policy-resolved requirements. Applying one runs a journaled saga that produces an amendment version and the learning-profile update atomically, with compensation on failure. Recommendations never silently mutate an active IEP.
- Tasks, notifications, and tenant-scoped analytics fan out on every lifecycle moment.

Related decisions: [ADR 0007 (canonical IEP and therapist data)](docs/adr/0007-canonical-iep-and-therapist-data.md) and [ADR 0009 (evidence ledger and the IDEA team-decision boundary)](docs/adr/0009-assessment-evidence-ledger-and-profile-synthesis.md).

## Deployment

- [`ci/components.json`](ci/components.json) drives everything: the [Build & Publish Artifacts workflow](.github/workflows/build-artifacts.yml) derives its matrix from it, builds container images to **GHCR** with immutable `sha-<commit>` tags (never `latest`), SBOM and provenance attestations, and Trivy scans, then emits a digest-pinned release manifest.
- **Staging** deploys automatically after artifacts publish: Kustomize overlays for the web apps, the shared [`aivo-service` Helm chart](infra/helm/aivo-service) for backend services, followed by in-cluster smoke tests and exact-SHA Playwright journey evidence; success stamps a `staging-certified-<sha>` marker on the images.
- **Production** is dispatch-only promotion: the same digests are verified against the staging certification and the manifest, then deployed — no rebuild. A [Rollback workflow](.github/workflows/rollback.yml) redeploys prior digests.
- The cluster is **k3s** with CloudNativePG, NATS, MinIO, External Secrets, and Vault managed under [`infra/`](infra); health checks bind to the shared service `PORT` contract.
- **Platform Admin ships separately**: its own image, pipeline and overlays, behind a dashboard-managed Cloudflare Access application ([runbook](docs/runbooks/platform-admin-deployment.md)).
- **Mobile** is delivered through **EAS**: pushes to `main` publish over-the-air JS/asset updates; native binaries are built and store-submitted via dispatch workflows, and OTA cannot change native code ([apps/mobile/DEPLOYMENT.md](apps/mobile/DEPLOYMENT.md)).
- The public marketing origin (root domain and several role-branded hosts) is served **outside this repository**; `ci/components.json` records live, external, and deliberately dark hosts, and smoke tests enforce that routing.

Operational runbooks live in [docs/devops/](docs/devops) (deployment, rollback, cutover, DB rollback).

## Engineering invariants

| When you add or change… | …update the canonical source |
| --- | --- |
| Deployable service or app | [`ci/components.json`](ci/components.json), Helm/Kustomize manifests, [credential matrix](docs/devops/environment-credential-matrix.md), `/health` on the injected `PORT` |
| User route | Route implementation, [`packages/nav-registry`](packages/nav-registry) if navigable, `pnpm journeys:inventory:write` |
| Role or permission | [`packages/security`](packages/security), token claims, backend enforcement, role tests |
| Database change | Forward migration **and** down migration in [`packages/db`](packages/db), then `pnpm db:check:down` and `pnpm db:verify:reversibility` |
| Design color or semantic token | [`packages/design-tokens`](packages/design-tokens) `tokens.json`, regenerate the committed outputs |
| Navigation item | [`packages/nav-registry`](packages/nav-registry), route-parity tests |
| Application state | [`packages/state-contract`](packages/state-contract) |
| Locale | [`packages/i18n-contract`](packages/i18n-contract) (+ regenerate `locales.json`) and all required catalogs |
| Tutor identity | [`packages/billing-entitlements/src/tutors.ts`](packages/billing-entitlements/src/tutors.ts) — never a second tutor list |
| Tutor shell behavior | [`packages/lesson-shell`](packages/lesson-shell) registry and tests |
| High-risk admin operation | Permission, step-up registry, audit event, E2E coverage |
| New environment variable | [`.env.example`](.env.example), [credential matrix](docs/devops/environment-credential-matrix.md), provisioning docs, deployment secret source |

House rules the gates enforce: implement features **end to end** — no stubs, placeholder exports, fake success handlers, or disconnected controls; no duplicate registries; no authorization bypasses in the UI or BFF; and no fabricated data when an owning service is unavailable (surfaces must show honest unavailability instead).

## Documentation map

Start at the **[Canonical Documentation Index (`docs/README.md`)](docs/README.md)**, which maps every topic to its single current doc and explains how to read archived snapshots from `git show docs-archive-2026-11-27:<path>`.

- **Product and adaptive learning** — [tutor registry](docs/tutor-registry.md) · [adaptive tutor lesson shell](docs/adaptive-tutor-lesson-shell.md) · [homework tutor flow](docs/homework-tutor-flow.md) · [ADR 0003 (bounded agents)](docs/adr/0003-bounded-agents-for-structured-adaptive-lessons.md) · [ADR 0008 (check–adapt–reteach)](docs/adr/0008-deterministic-check-adapt-reteach.md)
- **Learning brain** — [brain → tutor adaptation](docs/learning-brain-tutor-adaptation.md) · [brain clone state machine](docs/brain-clone-state-machine.md) · [profile provenance](docs/brain-profile-provenance.md) · [ADR 0009](docs/adr/0009-assessment-evidence-ledger-and-profile-synthesis.md)
- **IEP** — [ADR 0010](docs/adr/0010-automated-iep-lifecycle.md) · [ADR 0007](docs/adr/0007-canonical-iep-and-therapist-data.md) · [caregiver/therapist series](docs/caregiver-therapist)
- **Enterprise and tenancy** — [tenancy and RBAC](docs/enterprise/tenancy-and-rbac.md) · [enterprise overview](docs/enterprise/README.md) · [admin guide](docs/enterprise/admin-guide.md)
- **Platform Admin** — [separation record](docs/admin/platform-admin-separation.md) · [host routing](docs/admin/admin-host-routing.md) · [access policy](docs/security/platform-admin-access-policy.md)
- **Mobile** — [app README](apps/mobile/README.md) · [deployment](apps/mobile/DEPLOYMENT.md) · [ADR 0004 (canonical lesson runtime)](docs/adr/0004-canonical-lesson-runtime-on-mobile.md) · [parity matrix](docs/mobile-web-parity-matrix.md)
- **Development** — [wiring report (dev stack + demo accounts)](docs/migration/WIRING-REPORT.md) · [E2E suite](e2e/README.md) · [design-system waves receipt](docs/unified-experience-waves.md)
- **CI/CD** — [target architecture](docs/devops/target-cicd-architecture.md) · [migration testing](docs/devops/migration-testing.md) · [coverage gate](docs/devops/coverage-gate.md) · [branch protection](docs/devops/branch-protection.md)
- **Operations** — [staging runbook](docs/devops/staging-deployment-runbook.md) · [production runbook](docs/devops/production-deployment-runbook.md) · [rollback](docs/devops/rollback-runbook.md) · [DB rollback](docs/devops/db-rollback-runbook.md)
- **Security and compliance** — [threat model](SECURITY_MODEL.md) · [security architecture](docs/phase3/SECURITY.md) · [compliance](docs/phase3/COMPLIANCE.md) · [accessibility](docs/phase3/A11Y.md) · [learner relationship authorization](docs/security/learner-relationship-authorization.md)

Documents under `docs/phase*/`, `docs/admin-review/`, and dated audit reports are point-in-time implementation or audit context; when they conflict with code or the generated inventories, current code wins.

## Troubleshooting

<details>
<summary>Common setup issues</summary>

- **Wrong Node or pnpm** — `nvm use` (Node 22) and `corepack prepare pnpm@10.26.1 --activate`; a mismatched pnpm is the usual cause of `--frozen-lockfile` failures.
- **`env:check` reports missing variables** — it validates your shell environment, not a `.env` file. Missing `DATABASE_URL`/JWT keys are expected in PGlite web-only mode; see the [credential matrix](docs/devops/environment-credential-matrix.md).
- **Database unavailable** — only the service-backed stack needs Postgres; verify `DATABASE_URL`. Deleting `apps/web/.aivo-data/` resets the local PGlite store (dev data only).
- **Port collision** — web :3000, Help Center :3100, Platform Admin :3200; the dev stack adds 3001–3013 and moves web to :3100. Stop the conflicting process or override `PORT`.
- **JWT key mismatch (401s between web and services)** — all processes must share one dev keypair (`.local/jwt-keys/`); delete it and rerun `./scripts/dev-stack.sh up` to regenerate.
- **BFF returns 503 (e.g. `IDENTITY_UNCONFIGURED`)** — expected when a service URL is unset; start the service and export its `*_SVC_URL`, or stay on the in-process backend.
- **Mobile app cannot reach the API** — `localhost` on a physical device points at the device; set `EXPO_PUBLIC_API_URL` to a reachable host, or leave it empty for fixture mode.
- **Docker Compose service unhealthy** — `docker compose -f docker-compose.e2e.yml ps` / `logs <service>`; all infra services define health checks.
- **Design-token or journey-inventory gate fails** — regenerate committed outputs (`pnpm --filter @aivo/design-tokens build`, `pnpm journeys:inventory:write`) and commit them.
- **Translation audit fails** — `pnpm i18n:audit` lists findings; new strings need entries in every required catalog ([`packages/i18n-contract`](packages/i18n-contract)).
- **`db:check:down` fails** — generate the missing down migration with `node packages/db/scripts/generate-down-migrations.mjs`, then review it.
- **`release:gate` fails** — read `.sweep/release-gate-report.json` and the per-auditor findings; fix the finding (there is no waiver mechanism). Never disable security or boundary checks as a fix.
</details>

## Project status

This README intentionally makes no standing claim about current health. To assess a commit:

- **[GitHub Actions](https://github.com/artpromedia/aivo_learning/actions)** — CI, E2E, migrations, and deploy runs per SHA.
- **Release-gate evidence** — the `release-gate-report` artifact on CI runs, or `pnpm release:gate` locally.
- **Readiness reports** — `pnpm readiness:report` / `pnpm readiness:ops-report` and [docs/production-readiness/](docs/production-readiness).
- **Generated inventories** — [journey inventory](docs/journey-inventory.json), [component inventory](ci/components.json).
- **Implementation receipts** — e.g. [unified experience waves](docs/unified-experience-waves.md), which records exactly which design-system waves have landed and which have not.

## Access, contribution, and licensing

**Private and proprietary.** Use is governed by applicable AIVO agreements and access policies; repository access does not grant reuse or distribution rights. There is no open-source license, and none should be added.

Contributing (current repository practice):

1. Branch from `main`. Commit messages are linted against Conventional Commits (`commitlint`); enable the committed hooks once with `bash scripts/setup-hooks.sh`.
2. Update the relevant [source-of-truth contract](#source-of-truth-contracts) alongside your change — never a parallel copy.
3. Before opening a PR:

   ```bash
   pnpm typecheck
   pnpm lint
   pnpm test
   pnpm release:gate
   ```

4. Add the domain-specific checks when you touch those areas: migrations (`pnpm db:check:down`, `pnpm db:verify:reversibility`), localization (`pnpm i18n:audit`), design system (`pnpm ci:design-system`), admin boundaries (`pnpm admin:separation`), mobile parity (`pnpm check:mobile-web-parity`).

Questions about architecture belong in the [ADRs](docs/adr); questions about what is deployable belong in [`ci/components.json`](ci/components.json).
