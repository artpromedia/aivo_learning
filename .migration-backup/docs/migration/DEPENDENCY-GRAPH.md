# Backend Migration — Inventory & Dependency Graph (REPO-MIGRATION PROMPT 1)

**Goal:** move the real backend out of the legacy `AIVO-LMS` monorepo (whose frontend is broken)
into this repo (`AIVO-LEARNING-ENTERPRISE-READY`, which holds the rebuilt frontend). This document
is the static-analysis inventory the migration must be planned against. **No files are moved by this
step.**

> Source of truth: computed from each `services/*/package.json` and `packages/*/package.json` in
> `AIVO-LMS` (workspace `@aivo/*` deps), transitively closed. Counts are exact as of this analysis.

---

## 0. The decision this graph forces (read first)

The migration prompt assumed the target repo is **frontend-only**. It is **not**. This repo already
ships its own backend for the same domains:

| | Legacy `AIVO-LMS` backend | This repo's current backend |
|---|---|---|
| Shape | 29 standalone microservices | In-process Next route handlers (`src/app/api/**`) |
| Code | `services/*` + `packages/*` | `src/server/*` (17 TS files) |
| Data | real Postgres (`@aivo/db`) | embedded **PGlite** + Drizzle |
| Pkg mgr / build | **pnpm** + **turbo** monorepo | **npm**, single Next app |
| Languages | TypeScript **+ Python** (3 svcs) | TypeScript only |
| Overlap | IEP, progress, integrations, trust, content all exist here too |

So "port the backend" is not "drop services into an empty shell." It requires resolving a package
manager (pnpm vs npm), build system (turbo monorepo vs single app), language (Python), and
**two-implementations** conflict. The strategy options are laid out in
`MIGRATION-PLAN.md`; this file is the factual basis for choosing.

---

## 1. Services (29) — language + direct workspace-package deps

`ts` = Node/TypeScript (has `package.json`), `py` = Python (has `requirements.txt`).

| | Service | Direct `@aivo/*` deps |
|---|---|---|
| ts | admin-svc | audit-client, content-pack, db, enterprise-core, feature-flags, observability, ops-alerts, scheduling, security, learner-import |
| ts | alerts-proxy-svc | observability, otel-bootstrap |
| ts | assessment-svc | accessibility-contract, adaptive-baseline, **brand**, db, events, item-bank, observability, ops-alerts, scoring, security, special-interest-engine |
| ts | audit-svc | audit-client, db, enterprise-core, feature-flags, observability, scheduling, security |
| ts | billing-svc | audit-client, billing-entitlements, db, enterprise-core, observability, ops-alerts, scheduling, security |
| ts | comms-svc | db, observability, ops-alerts, scheduling, security |
| ts | data-governance-svc | audit-client, **audit-svc**, db, enterprise-core, feature-flags, observability, security |
| ts | engagement-svc | db, **brand**, events, observability, ops-alerts, scheduling, security |
| ts | family-svc | db, **brand**, events, observability, scoring, ops-alerts, security, special-interest-engine, aac-bridge |
| ts | homework-svc | db, enterprise-core, feature-flags, observability, security |
| ts | i18n-svc | db, observability, ops-alerts, security |
| ts | identity-svc | audit-client, **brand**, db, enterprise-core, events, feature-flags, observability, ops-alerts, scheduling, scoring, security, sso |
| ts | integration-svc | audit-client, db, enterprise-core, feature-flags, observability, ops-alerts, scheduling, security |
| ts | learning-svc | billing-entitlements, db, enterprise-core, **brand**, events, observability, ops-alerts, security, scoring |
| ts | math-recognizer-svc | enterprise-core, feature-flags, observability, security |
| ts | problem-session-svc | **audit-svc**, db, enterprise-core, events, feature-flags, observability, security |
| ts | recommendation-svc | **audit-svc**, db, enterprise-core, events, feature-flags, observability, scoring, security |
| ts | reports-svc | enterprise-core, observability, otel-bootstrap, security |
| ts | research-svc | db, observability, ops-alerts, security |
| ts | responsible-ai-svc | db, enterprise-core, feature-flags, observability, security, tutor-surface-protocol |
| ts | science-solver-svc | enterprise-core, feature-flags, observability, security |
| ts | speech-eval-svc | observability, ops-alerts |
| ts | status-page-svc | db, observability, otel-bootstrap, ops-alerts, security |
| ts | subject-brain-svc | enterprise-core, executive-function, feature-flags, observability, security |
| ts | tenant-svc | audit-client, **audit-svc**, db, enterprise-core, feature-flags, observability, security |
| ts | tutor-svc | billing-entitlements, **brand**, content-pack, db, events, executive-function, observability, ops-alerts, pedagogy, scoring, security, skill-graphs, special-interest-engine, stage-runtime, **stage-ui**, tutor-runtime, tutor-sdk, item-bank |
| py | **ai-svc** | (Python — `requirements.txt`; not in the JS workspace graph) |
| py | **brain-svc** | (Python — `requirements.txt`) |
| py | **curriculum-svc** | (Python — `requirements.txt`) |

**Service→service coupling:** `audit-svc` is imported as a library by `data-governance-svc`,
`problem-session-svc`, `recommendation-svc`, `tenant-svc` — move `audit-svc` early.

---

## 2. Packages — MOVE vs LEAVE

**MOVE (30 of 40)** — the transitive closure of every service's deps:

```
aac-bridge, accessibility-contract, adaptive-baseline, audit-client, billing-entitlements,
brand, content-pack, db, enterprise-core, events, executive-function, feature-flags, item-bank,
learner-import, level-transforms, observability, ops-alerts, otel-bootstrap, pedagogy, scheduling,
scoring, security, skill-graphs, special-interest-engine, sso, stage-runtime, stage-ui,
tutor-runtime, tutor-sdk, tutor-surface-protocol
```

**LEAVE (10)** — no service imports them (frontend-only or superseded by the new design system):

```
admin-api, admin-auth*, api-client, curriculum-authoring*, learner-surfaces,
learner-ui, mobile-ui, nav, ui, admin-ui
```

\* **Verify before discarding** — the handoff prompts reference these as backend packages even though
no *static* service import was found:
- `admin-auth` — PHASE2 cross-cutting cites it for RBAC; the new repo already implements RBAC in
  `src/server/core/rbac.ts`, so it may be genuinely redundant. Confirm no Python service or runtime
  loader needs it.
- `curriculum-authoring` — PHASE2 PROMPT 5 builds the Content CMS "on top of" it; it may be consumed
  only by the **Python** `curriculum-svc` (not visible in the JS graph). Check `curriculum-svc`
  before leaving it behind.

---

## 3. Coupling risks (backend reaching into frontend) — must be broken or the package moved

| Package | Imported by | Note |
|---|---|---|
| `@aivo/brand` | assessment, engagement, family, identity, learning, tutor (6 svcs) | Design tokens (colors/type). Low-risk to move as a leaf, but a *service* depending on brand tokens is a smell — confirm it's token constants, not React. |
| `@aivo/stage-ui` | tutor-svc (`src/agent/orchestrator.ts`, `modes/registry.ts`, `routes/{store,chat}.ts`, `content-packs/`) | A real frontend UI package pulled into a backend service. This is the coupling the prompt warns about — **break it** (extract the non-UI contract tutor-svc actually needs) rather than dragging `stage-ui` server-side. |

---

## 4. Root config / infra / docker the services need

- **Build/workspace:** `pnpm-workspace.yaml`, `turbo.json`, `tsconfig.base.json`, `pnpm-lock.yaml`,
  `.nvmrc` (node 22), `pyproject.toml` (Python services), `.npmrc`.
- **Infra:** `infra/` (grafana, helm, hetzner, k8s, prometheus, vault), `ops/` (dashboards),
  `docker/` (6 entries), `docker-compose.e2e.yml`, `docker-compose.web-v2-db.yml`.

## 5. Test surface to keep green (PROMPT 2 exit criterion)

- **227** TS test files (`*.test.ts` / `*.spec.ts`) across services + **52** Python test files = **~279**.
- Many require real Postgres/Redis (via the moved `docker-compose`) and the Python ones a venv per
  `requirements.txt`. "Identical pass-rate to legacy" must be measured *in the legacy repo first* to
  establish the baseline — some suites may already be red there.

## 6. Toolchain available in this environment

`pnpm 10.26`, `node 22.22`, `python3 3.11`, `docker 29.3` ✓ · `turbo` resolves via pnpm (dev dep).
Neither repo has `node_modules` yet (fresh clones) — a clean `pnpm install` is required and will be
large (29 services + 30 packages).

---

## Outcome of PROMPT 1

- **MOVE:** `services/*` (29) + the 30 packages in §2 + root config/infra/docker in §4.
- **LEAVE:** the 10 frontend-only packages in §2 (verify the two starred ones) + the discarded
  legacy apps (`apps/web-v2`, `apps/web-admin`, `apps/marketing`, `apps/mobile`).
- **COUPLING to fix during the lift:** `stage-ui`→tutor-svc (break it); `brand`→6 services (confirm
  tokens-only).
- **Blocking decision** before any file moves: how to reconcile the legacy microservice backend with
  this repo's existing in-process backend → see `MIGRATION-PLAN.md`.
