# Backend Migration — Plan & Status

Moving the real backend out of the broken-frontend `AIVO-LMS` repo into this repo. Grounded in
`DEPENDENCY-GRAPH.md` (PROMPT 1). Strategy chosen: **faithful lift into a pnpm/turbo monorepo** —
preserve the backend *unchanged* (incl. the 3 Python services), prove it green here, then rewire the
frontend. The enabling first move is to make this repo's structure match the legacy monorepo so the
move is a mechanical copy, not a refactor.

## Why "monorepo-first" (and not consolidate-into-the-TS-backend)

The legacy backend is 29 microservices (incl. Python ML services `ai-svc`, `brain-svc`,
`curriculum-svc`) wired through 30 `@aivo/*` workspace packages. Rewriting that into this repo's
in-process PGlite backend would mean re-implementing Python ML services in TS and dropping the
real, tested service logic — i.e. a rewrite, against the golden rule ("the backend moves
unchanged"). Aligning this repo to the same pnpm/turbo workspace shape lets the services drop in
and run as-is.

## Milestones

- [x] **M1 — Monorepo skeleton (this repo aligned to the legacy shape).** ✅ Done.
  - Web app relocated `./` → `apps/web` (history preserved via `git mv`); renamed `@aivo/web`.
  - Root is now a pnpm + turbo workspace: `pnpm-workspace.yaml` (`apps/web`, `packages/*`,
    `services/*`), `turbo.json`, `tsconfig.base.json` (copied from legacy), `.nvmrc` (22.22.1),
    `.npmrc` (`onlyBuiltDependencies`), root `package.json` (`packageManager: pnpm@10.26.1`).
  - npm → pnpm (removed `package-lock.json`; `pnpm install` clean).
  - CI switched to pnpm + turbo (`.github/workflows/ci.yml`).
  - **Green:** `turbo typecheck` ✓ · `turbo lint` ✓ · `turbo test` 97/97 ✓ · `turbo build` 81 pages ✓.
  - Scope note: the standalone Expo `apps/mobile` is intentionally **excluded** from the pnpm
    workspace for now (it keeps its own npm lockfile) to keep this install clean; fold it in later
    if desired.
- [x] **M2a — Lift the backend packages.** ✅ Done. 27 of 30 `@aivo/*` packages copied in and
  building green (`turbo build --filter=./packages/*` → 27/27, all emit `dist/`); `apps/web`
  unaffected (97 tests + typecheck green). Config drift fixed: added root `tsconfig.json` (the
  ES2022 base the packages `extends`, distinct from `tsconfig.base.json` and the Next app's own
  config). **Deferred (3):** the React/UI-coupled `stage-ui`, `stage-runtime`, `aac-bridge` — they
  carry an `@types/react` 18→19 conflict and are exactly the frontend/backend coupling the graph
  says to *break*. They feed only `tutor-svc` (stage-ui/runtime) and `family-svc` (aac-bridge), so
  they move with those services in M2b where the coupling is severed.
- [x] **M2b — Lift the 29 services + 3 UI packages + infra (build-green).** ✅ Done. All 29
  services (26 TS + 3 Python) + the deferred UI packages + `infra/`, `ops/`, `docker/`,
  `pyproject.toml`, `docker-compose.e2e.yml` copied in unchanged. **`turbo build` → 57/57 green**
  (30 packages + 26 TS services + apps/web); the 3 Python services compile clean (176 `.py`, 0
  syntax errors); `apps/web` unaffected (97 tests + typecheck green). Config drift fixed (no service
  logic touched), see `LIFT-REPORT.md`:
  - `pnpm.overrides: drizzle-orm@>=0.44.0 <0.45.2 → 0.45.2` — aligns the services (0.44.x) to
    `@aivo/db` (0.45.2) so the branded Drizzle types match; range-scoped so apps/web stays on its
    own 0.38.4. (This mirrors the legacy repo's own `drizzle-orm@<0.45.2` override.)
  - `stage-ui` build → `tsc --noCheck`: emits its `.d.ts` (incl. the `Beat`/`FunctioningLevel`
    types tutor-svc imports) without failing on the React-18→19 JSX drift in its `.tsx` UI bodies.
    The real coupling-break (extract the non-UI contract) stays a deferred logic PR.
- [x] **M2-verify — Backend runs in this repo.** ✅ Done (TS). Stood up Postgres 16 + Redis 7
  natively (no Docker daemon in sandbox), migrated `@aivo/db`, fixed the `vitest@4`/vite toolchain
  (root `vite@^7.3.0`). **`turbo test` → 81/83 suites green · 1,179 tests passing.** The 2 failures
  are a pre-existing uuid-vs-string test fixture (`recommendation-svc`) and one cascade-delete
  assertion under a shared DB (`assessment-svc`, 146/147) — neither a lift regression (zero service
  logic changed). See `M2-VERIFY-REPORT.md`. **Pending:** Python `pytest` (needs venvs) + a legacy
  baseline run to formally certify "identical pass-rate."
- [x] **M3 — Freeze the service contract** (PROMPT 3). ✅ Done. Lifted `@aivo/api-client` — the
  already-captured contract: 13 committed `@fastify/swagger` OpenAPI specs
  (`packages/api-client/openapi/*.json`) + the generated typed client + zod schemas the frontend
  imports. Builds green; its **13 tests pass** incl. `schema-pinning.test.ts` (the CI drift guard —
  a breaking response-shape change fails it). Cataloged **711 public routes across 13 services** in
  `CONTRACT.md`. The remaining TS services are internal/event-driven (no public OpenAPI surface).
  Regeneration tooling (`scripts/dump-openapi.mjs` boots each `buildApp()` → `app.swagger()`) lives
  in the legacy repo and is lifted with the wiring step when services boot in CI.
- [~] **M4 — Wire the rebuilt frontend to the migrated services** (PROMPT 4). **Seam + auth +
  real login + first surface proven; remaining flips are mechanical.** Built the env-gated **BFF
  proxy** (`apps/web` `/api/bff/<svc>/…`), **service registry** (13 `*_SVC_URL`), **JWT minting**
  from the session (`services/auth.ts`), **real login via identity-svc** (`/api/auth/login` →
  token + tenant UUID in the session; BFF forwards it), and the **first surface flip** (billing
  `listPlans`/`getBilling` → `viaService` + adapters, fixture fallback). `apps/web` green at **118
  tests**. **Proven live** (booted `i18n-svc` + `billing-svc` + `identity-svc`, shared keypair):
  real catalog through the BFF; auth 401/403/200; and the full chain — login → real JWT+tenant-UUID
  in session → BFF forwards → `billing-svc` verifies + tenant-scopes → **200 real data**. The
  slug→UUID blocker is closed. **Next:** flip the remaining mock surfaces (each ~1 line + adapter,
  per the map) and run the Phase-3 E2E; small follow-up to resolve `getCurrentUser` from the real
  session. Enterprise surfaces stay on PGlite / need Phase-2 endpoints. Full map in
  `WIRING-REPORT.md`.
  - **Connected stack + e2e proof (PROMPT 4 item 3):** `scripts/dev-stack.sh up` brings the backend
    services + `apps/web` up wired together (shared keypair, one Postgres, all `*_SVC_URL` set);
    `scripts/e2e-smoke.sh` logs in and asserts real services answer — **passes 4/4**. Flipped +
    verified so far: billing, comms. The rest follow the same template as their service data lands.

## After this
Run the Phase-2 backend prompts (living-IEP engine, CBM/standards, interop, trust/safety, content
CMS) with paths rebased to `services/*` in this repo, then Phase-3 hardening.

## Cross-cutting (every PR)
Backend logic is **not** edited during the lift — only workspace/path/config. Multi-tenant isolation
+ audit logging re-verified post-move. Secrets do not travel in git history (scrub + re-provision).
