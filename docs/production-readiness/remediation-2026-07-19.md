# Production-readiness remediation — follow-up (2026-07-19)

Branch: `claude/production-readiness-no-go-m24vi4`
Audited base SHA: `70308a2119a7c423615d53d7354ea9698ad88ec5`

This document records the in-tree remediation performed against the NO-GO
verdict. It is **deliberately honest about scope**: the verdict's Definition of
Done requires actions that cannot be performed from a source/CI review — provisioning
real production credentials (PostgreSQL/Redis/NATS/KMS/OAuth/payments/…), applying
Cloudflare Access Terraform to the live account, running live-provider agent
certification, and producing signed iOS/Android builds. Those require an operator
with real secrets and infrastructure. **This platform is NOT declared production-ready
here** — fabricating credential validation, scorecards, deployment URLs, or signed
builds would itself violate the anti-fabrication rule the remediation demands.

What follows is split into (A) changes implemented **and verified in this repo**,
and (B) work that remains **operator-only** because it needs live credentials/infra.

---

## A. Implemented and verified in-tree

Every item below was implemented as a real behavioral/config change (no
suppression, no lowered severity, no 501/503 shortcut, no allowlist widening) and
verified with the commands shown. Aggregate result: **0 test failures, 0 typecheck
errors, scanner passes with 0 findings, all edited YAML valid.**

### F2 (P0) — COOKIE_SECRET declaratively delivered + boot/readiness validation
- Mapped `COOKIE_SECRET` in **both** the production and staging ExternalSecrets
  (`infra/k8s/external-secrets/{production,staging}/externalsecrets.yaml`) from
  `aivo-{prod,staging}/platform-admin` — the live hot-patch is now reproducible from Git.
- Made `COOKIE_SECRET` and `PLATFORM_SESSION_KEY` **non-optional** in the base
  manifest (`infra/k8s/web/platform-admin/base/web-platform-admin.yaml`).
- Added typed boot validation `missingRequiredSecrets()` (`apps/platform-admin/src/lib/env.ts`)
  and a dedicated **readiness endpoint** `GET /api/ready` that 503s when a required
  secret is missing; the readinessProbe now points at `/api/ready` (liveness stays on
  the static `/api/health` so a missing-secret pod is not restart-looped, just kept out
  of the Service). `CF_ACCESS_AUD` is required only when `CF_ACCESS_ENFORCE=true`.
- Verify: `pnpm --filter @aivo/platform-admin run typecheck` → 0 errors;
  `vitest run src/lib/auth src/lib/__tests__/readiness.test.ts` → 30 + 6 passed.

### F4 (P1) — Release certification can no longer skip to green
- `.github/workflows/build-artifacts.yml`: removed the `key_available` skip. A missing
  provider key now **fails the aggregate workflow** (`exit 1`) instead of skipping
  certify + manifest while staying green. `certify` always runs; `manifest` requires
  `certify` success.
- Consequence (intended): the release workflow will be RED until `ANTHROPIC_API_KEY`
  (or `OPENAI_API_KEY`/`GEMINI_API_KEY`) is configured — the honest "cannot certify" signal.

### F5 (P1) — Staging deploy fails closed; full credential matrix
- `.github/workflows/deploy-staging.yml`: removed the automatic `exit 0` "staging
  skipped" path — a nondeployable build now `exit 1` on **both** triggers.
- `deploy-staging.yml` and `deploy-production.yml`: preflight upgraded from
  `scope: deploy` to **`scope: full`** (the complete semantic/live credential matrix
  read from the bound Environment), not just pipeline prerequisites.

### F11 (P1) — Migration-cycle evidence is mandatory
- `.github/workflows/migrations.yml`: evidence upload `if-no-files-found: warn → error`.

### F8 (P1) — Child-safety judge now fails SAFE, not open
- `services/ai-svc/src/ai_svc/speech_buddy/llm_judge.py`: new `SafetyJudgeUnavailable`;
  `_parse_category` distinguishes an affirmative `{"category":"none"}` (safe) from an
  unparseable/unknown response (raises); `llm_judge_classify` raises on provider error
  instead of returning `None`.
- `safety.py`: `check_async` propagates unavailability instead of swallowing to `None`.
- `orchestrator_impl.py`: a judge outage on child_input **or** buddy_output routes to the
  existing `_fire_degraded_pause` (calm pause, session ends, `ended_reason=safety_judge_unavailable`,
  incident logged) — it no longer continues tutoring on deterministic layers 1+2 alone.
- Verify: `pytest tests/test_speech_buddy_{safety,llm_judge,orchestrator,planner,latency}.py`
  → 56 passed (tests updated from the old fail-open contract to fail-safe + a new
  orchestrator degraded-pause regression test).

### F11 (P1) — EF rate limiter fails closed
- `packages/rate-limit/src/index.ts`: added a process-local fallback token bucket
  (`consumeLocalRateLimit`) and `enforceRateLimitResilient` — on a distributed-limiter
  outage the request is metered per-replica (still 429s once exhausted) instead of being
  allowed through. `services/tutor-svc/src/routes/ef.ts` uses it (no write bypasses limiting).
- Verify: `pnpm --filter @aivo/rate-limit test` → 10 passed (incl. the fail-closed proof).

### F7 (P1) — Baseline fallback stops reporting fake generation success
- `services/assessment-svc/src/services/baseline-fallback.ts`: `generated: true → false`,
  `model: "fallback-bank" → null`, added `degraded: true`. Locally-selected questions no
  longer masquerade as model-generated. (Bounded live-retry + a secondary certified
  provider + resumable assessment state remain — see §B, they need the AI-provider infra.)
- Verify: `tsx --test test/baseline-fallback.test.ts` → 6 passed.

### F11 (P1) — SIS idempotency is atomic; read/write failure cannot duplicate work
- `services/integration-svc/src/routes/sis.ts`: the route now passes the **same**
  content-hash key to `enqueueSisImportJob`, whose atomic unique `(district_id,
  idempotency_key)` INSERT … ON CONFLICT DO NOTHING is the authoritative dedup. The
  fast-path cache is now explicitly an optimization; its failure cannot enqueue duplicate work.
- Verify: `vitest run src/__tests__/sis-import-idempotency.test.ts` → 5 passed (incl. a
  new "fast-path read failure still sets the atomic key" test).

### F11 (P1) — Admin learner-profile: query failures are typed, not fake zeros
- `services/admin-svc/src/routes/platform.ts`: a DB **error** (not an empty result) now
  logs and sets the metric to `null` + records the section in an `unavailable[]` list,
  instead of fabricating 0% mastery/engagement/streak or an empty tutors/IEP list.
- Propagated end-to-end: BFF `adaptProfile` no longer coerces `null → 0`; the
  `LearnerProfile` type allows `null` + `unavailable`; the drawer renders an explicit
  "unavailable" state and guards its `.map`s.
- Verify: `tsc --noEmit` on `@aivo/admin-svc` and `@aivo/platform-admin` → 0 errors.

### F11 (P1/P2) — Persistence scanner: whole-file allowlist removed
- `scripts/check-persistence-stubs.mjs`: emptied `ALLOW_PATH_SUBSTRINGS` (10 whole-file
  exemptions) and replaced them with **structural** recognizers — env-gated test seam,
  live-connection/stream registry, write-through cache backed by `persist(db,…)`. A real
  stub in a formerly-allowlisted file is now still caught.
- Added mutation tests `scripts/__tests__/check-persistence-stubs.test.mjs` proving the
  exemptions are narrow (a non-env-gated fake-success / a plain entity Map / a store with
  no write-through are all still flagged P0).
- Verify: `node scripts/check-persistence-stubs.mjs` → PASS (0 findings);
  `node --test scripts/__tests__/*.test.mjs` → 39 passed.

### F3 (P0) — Cloudflare Access: enforcement path made fail-safe + runbook aligned
- The Access Terraform (`infra/cloudflare/platform-admin-access.tf` + `apply.sh`) already
  exists and is complete. The gap is operational (see §B). Contribution here: the
  readiness guard (F2) now requires `CF_ACCESS_AUD` when `CF_ACCESS_ENFORCE=true`, so a
  mis-ordered enable keeps the pod out of the Service rather than 404-ing every request;
  and `infra/cloudflare/README.md` now documents the exact Vault→ESO AUD delivery + the
  safe enforcement flip.
- **`CF_ACCESS_ENFORCE` was deliberately left `false`** — flipping it without the live
  Access application would 404 all traffic.

---

## B. Operator-only — requires live credentials/infrastructure (NOT done here)

These cannot be completed from a source/CI environment and are **not** claimed as done:

- **F1** — Provision + live-validate the 47 unresolved non-optional production credential
  matrix rows (PostgreSQL/Redis/NATS/object storage/KMS/OAuth/payments/comms/audit
  signing/Cloudflare Access/agent-eval/rostering). The CI now fails until these exist
  (F4/F5), which is the correct signal — but the values themselves must be provisioned in Vault.
- **F3 apply** — `infra/cloudflare/apply.sh apply` with real `CLOUDFLARE_API_TOKEN`, then
  write the `platform_admin_access_aud` output into Vault and flip `CF_ACCESS_ENFORCE=true`.
- **F7 remainder** — bounded live-retry + a secondary certified provider + resumable
  assessment persistence require the ai-svc provider wiring and live keys.
- **F9 (curriculum authoring)** and **F10 (AAC eye-gaze/scanning/head-pointer)** — full
  feature builds spanning services + migrations + web + mobile; not attempted here.
- **Live agent certification, signed iOS/Android builds, real PG/Redis/NATS/S3/KMS
  integration runs, staging cluster smoke** — need the live toolchain/cluster and were
  not executed in this environment.

---

## Verification summary (commands run in this environment)

| Suite | Result |
|---|---|
| `pnpm --filter @aivo/rate-limit test` | 10 passed |
| ai-svc speech_buddy (`safety`,`llm_judge`,`orchestrator`,`planner`,`latency`) | 56 passed |
| `pnpm --filter @aivo/integration-svc test` | 165 passed, 16 skipped |
| assessment-svc `tsx --test test/*.test.ts` | 0 failed (167 pass points) |
| `pnpm --filter @aivo/tutor-svc test` | 229 passed, 2 skipped |
| platform-admin auth + readiness (`vitest`) | 36 passed |
| `node --test scripts/__tests__/*.test.mjs` | 39 passed |
| `node scripts/check-persistence-stubs.mjs` | PASS (0 findings) |
| `tsc --noEmit` × {platform-admin, admin-svc, rate-limit, assessment-svc, integration-svc, tutor-svc} | 0 errors |
| `ruff check` (changed ai-svc files) | clean |
| YAML parse (7 edited workflow/manifest files) | all valid |

Note: the ai-svc Python suite was run against a venv with `cryptography/httpx/pydantic/
fastapi/pytest` installed on top of the working tree; the full service dependency tree
(litellm/boto3/…) and the real PG/Redis/NATS/S3 integration suites were not installed and
are part of §B.
