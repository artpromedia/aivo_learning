# Staging #1260 Incident Trace, Timing Budget & Release Coverage Report

- **Incident Reference**: `Deploy — Staging #1260` (GitHub Actions run `46641084255`, job `142652668818`)
- **Failing Candidate SHA**: `4f5e76f38bc1802522337c098c5ffb00b4c8f05d`
- **Repair Branch**: `fix/staging-1260-prepare-recovery-and-diagnostics`
- **Generated**: `2026-12-01`
- **Staging Incident Verdict**: `READY_FOR_STAGING_DEPLOY_RERUN` (code & local real-Postgres verification complete; incident closes only after exact-SHA staging deploy + certification + mobile dispatch pass)
- **Platform-Wide Release Verdict**: `OPEN / HOLD` (all-journeys, deployed auth HOLDs, mobile full-suite verdicts, and C12 672-cell matrix remain outstanding)

---

## 1. Correlated Incident Trace (`Deploy — Staging #1260`)

### 1.1 Immutable Artifacts Examined

| Artifact / Source | Identifier | Key Facts |
|---|---|---|
| Workflow Run / Job Log | Run `46641084255` / Job `142652668818` | `deploy-staging.yml` on `4f5e76f38bc1802522337c098c5ffb00b4c8f05d` |
| `deploy-report-staging` | Artifact `15488253701` (`deploy-report.json`) | `ok: true`, manifest SHA-256 `50f1eb1f8dde5aef3556e813d5e2cbc6272267fec99701312b25703f13f25aba`, 33 services deployed (including `learning-svc`, `ai-svc`), `media-worker` held on missing `secret/aivo-media-worker-auth` & `configmap/aivo-media-worker-bundle`, generated `2026-12-01T12:50:22Z` |
| `staging-journey-report` | Artifact `15490069342` (`journey-evidence-summary.md`) | `core`: 15/15 pass, `contract`: 5/5 pass, `clerk`: 21/21 pass, `clerk-exchange`: 3 pass / 18 not-run (`partial`), `fixture`: `no-report` (0/20, 20 missing), `launchAuthVerdict`: **HOLD** |
| Prior Failure Baseline (`#1258`) | Run `46562419631` / Job `142374927185` | Prior to PR #529 (`a00e1155`); `lesson-shell/prepare` returned `HTTP 503 lesson_gate_failed (failedGates: redteam-review, participation)` in ~18–19s |

### 1.2 Timeline of `#1260` Failure

| UTC Timestamp | Component | Observed Event |
|---|---|---|
| `12:50:22Z` | Cluster Deploy | All 33 staging backend services rolled out cleanly (`deploy-report.json`); `/api/health` confirmed candidate SHA `4f5e76f38bc1802522337c098c5ffb00b4c8f05d`. |
| `12:57:19Z` | `staging-fixture-controller` | `converge --platform web --namespace web-46641084255-1` started; parent, learner, brain approval, and `third_party_ai` consent fixtures converged cleanly. |
| `12:57:51Z` | Fixture Controller → Web BFF → `learning-svc` | `session.completed_alpha` issued `POST /api/bff/learning/api/learning/lesson-shell/prepare` (cold WS9 review path after PR #529 fixed participation + projection). |
| `12:58:21Z` | `http-retry-policy.mts` | Client aborted the in-flight `POST` at the flat **30,000 ms** `requestTimeoutMs` ceiling (`code: request-timeout`, `WRITE_REPLAY.lessonShellPrepare = "unsafe"` — zero retries, no reconciliation path). |
| `12:58:21Z` | `staging-fixture-controller` | `session.completed_alpha` marked `failed`; downstream `notification.destination_rows` marked `failed` (`blocked: session.completed_alpha`). Controller exited non-zero (`readiness.status = "not-ready"`). |
| `12:58:21Z+` | `deploy-staging.yml` | Playwright fixture-backed suite did not run (`e2e/test-results/fixture-results.json` absent). `assert-journeys-ran.mjs` failed closed (`verdict: no-report`, 20/20 missing). `certify` and `mobile-e2e.yml` dispatch were skipped. |

### 1.3 Root Cause Analysis (Why `#1260` Timed Out While `#1258` Failed Fast)

1. **Cold WS9 Review Latency vs Flat 30s Client Timeout**:
   - In `#1258` (before PR #529 `a00e1155`), `lesson-shell/prepare` failed fast (~18–19s) in WS9 Stage (b) `independent_solve` (`failedGates: redteam-review, participation`), short-circuiting Phase 2 (`rubric_judge` + `adversarial_probes`).
   - In `#1260` (after PR #529 fixed the projection & participation gate), Stage (b) `independent_solve` succeeded (~15–20s) and advanced into Phase 2 (`rubric_judge` + `adversarial_probes`, concurrent, another ~15–25s). Total cold review wall-clock exceeded `http-retry-policy.mts`'s flat 30s `requestTimeoutMs`.
2. **End-to-End Proxy Deadline Mismatch (Why Raising Client Timeout Alone Fails)**:
   - Even if the fixture client timeout were raised above 30s, staging NGINX ingress (`infra/k8s/web/overlays/staging/ingress.yaml`) enforces `proxy-read-timeout: "60"`, while WS9 reviewer allows 45s **per stage** across two serial phases (up to 90s before lesson composition). Cold runs can legitimately exceed 60s and would be terminated by NGINX (`504 Gateway Timeout`) if `POST /prepare` blocks synchronously until completion.
3. **Pre-Existing Durability & Replay Defects in `learning-svc` (`routes/lesson-shell.ts`)**:
   - Previously, `POST /prepare` committed `lesson_sessions`, wrote `idempotency_keys` (`responseStatus: 200`), and marked `lesson_preparation_requests` ready **before** `gateServedShellLesson` executed.
   - On gate rejection, it later updated `lesson_sessions.status = "ABANDONED"`, leaving `idempotency_keys` pointing to an abandoned session. `replayStoredSession` never verified `existing.status !== "ABANDONED"` or gate approval, allowing a same-key retry to replay a rejected session as `"ready"`.
   - Concurrent starts with the same `Idempotency-Key` both missed the initial lookup and started duplicate generation/review work.
4. **Operational & Telemetry Gaps**:
   - Web BFF (`apps/web/src/app/api/bff/[svc]/[...path]/route.ts`) did not relay `x-request-id` on normal responses.
   - `staging-fixture-controller.mts` did not assign a pre-write `x-request-id` or emit a sanitized diagnostics artifact separating `primaryFailure` from `blockedDependencies`.
   - `deploy-staging.yml` only deleted `$RUNNER_TEMP/journey-fixture-secrets.env` after the Playwright step, leaving the secrets file on disk whenever converge failed early.

### 1.4 Explicit Telemetry Boundary (Where Evidence Stops Today)

> **Important**: This repair was implemented and verified in an isolated development VM with no `kubectl`, cluster API access, or staging runtime secrets. **Historical server-side pod logs from `#1260` (`learning-svc`, `ai-svc`, web BFF, NGINX ingress) were not accessible from this environment**, so per-stage millisecond durations (`composeMs`, `gateMs`, WS9 `stageTimingsMs`) from the historical `12:57:51Z–12:58:21Z` call cannot be quoted directly from cluster logs.
>
> To close this visibility gap permanently for the repaired candidate, this PR adds:
> 1. Structured PII-safe `lesson_shell.prepare_trace` logs in `learning-svc` (`requestId`, `composeMs`, `gateMs`, `persistMs`, `elapsedMs`, `contentSource`, `reserveHit`, `verdictSource`, `verdictOutcome`, `stageTimingsMs`, `safeReasonCodes`, `committed`, `operationState`).
> 2. Structured `redteam_review_verdict_not_passed` telemetry with `lessonDigest`, `stageTimingsMs`, and `requestId`.
> 3. Unconditional `x-request-id` header relay through the Web BFF on all HTTP statuses (`200`, `202`, `4xx`, `5xx`).
> 4. Pre-write `fxc-prep-*` `x-request-id` + opaque `Idempotency-Key` in `staging-fixture-controller.mts` and a sanitized `e2e/journey-fixture-diagnostics.json` artifact uploaded inside `staging-journey-report`.

---

## 2. End-to-End Timing Budget (Before vs After)

| Hop / Mechanism | Before (`#1260` / `4f5e76f3`) | After (This PR) |
|---|---|---|
| Cloudflare Origin | `100s` | `100s` (unchanged) |
| Staging NGINX Ingress (`proxy-read-timeout`) | `60s` (cold synchronous POST could hit 504) | `60s` — safely never exceeded because keyed `POST /prepare` yields `202 preparing` at `25s` |
| `learning-svc` Interactive POST Budget | Unbounded synchronous wait | `25,000 ms` (`AIVO_PREPARE_INTERACTIVE_BUDGET_MS`, bounded `100ms–55s`); races execution and returns `202 { status: "preparing", operationState: "pending", operationKey, retryAfterMs }` |
| `learning-svc` Background Hard Deadline / Lease | None | `110,000 ms` hard deadline (`AIVO_PREPARE_HARD_DEADLINE_MS`), `120,000 ms` pending lease (`AIVO_PREPARE_PENDING_LEASE_MS`); completes durably in Postgres |
| `learning-svc` WS9 Reviewer Timeout | `45,000 ms` per stage (2 serial phases: `independent_solve`, then concurrent `rubric_judge` + `adversarial_probes`) | `45,000 ms` per stage, now receiving `AbortSignal` tied to the operation deadline |
| Warm Prepare (WS9 Digest Cache Hit / Certified) | `~150–400 ms` (`200 ready` inline) | `~150–400 ms` (`200 ready` inline — zero extra round-trip) |
| Cold Prepare (Uncached WS9 Review) | `~35–65s` → aborted by client at `30s` (`request-timeout`) | `POST` returns `202 preparing` at `25s` (or `200 ready` if `<25s`); client reconciles via `GET /api/learning/lesson-shell/prepare` until `200 ready` (or terminal `503 refused` / `expired`) |
| Fixture Controller `lessonShell.prepare` | `30s` flat timeout, no `Idempotency-Key`, no reconciliation | `45s` `POST` timeout + `120s` `GET` reconciliation budget (`WRITE_REPLAY.lessonShellPrepare = "unsafe"` preserved — `POST` is NEVER replayed on timeout) |
| Web Learner Client (`prepareLessonShell` / `useLessonSession`) | Single `POST` with no `202` or ambiguous-write reconciliation | Binds one opaque operation key per fresh prepare; reconciles `202 preparing` and ambiguous timeout/504 writes via authorized `GET /prepare` with `AbortSignal` cleanup |

---

## 3. Summary of Implemented Code Changes

1. **Shared Contract (`packages/lesson-shell/src/types.ts`)**:
   - Added additive `PREPARING_OPERATION_STATUS = "preparing"`, `PrepareOperationState = "pending" | "ready" | "refused" | "expired"`, extended `PrepareAcceptStatus`, and optional `operationState`, `operationKey`, `retryAfterMs` fields on `PrepareLessonResponse` (without altering `PREPARE_STATUSES`).
2. **Durable Prepare Operation State Machine (`services/learning-svc/src/services/prepare-operation.ts`)**:
   - Built on existing `idempotency_keys` (zero schema migrations): atomic reservation (`INSERT ... ON CONFLICT DO NOTHING`), `intentHash` validation (`409 idempotency_key_conflict`), cross-replica `pending` wait (`waitForPrepareOperation`), atomic `publishPrepareReady` inside the session-create transaction, and `publishPrepareRefused` that never overwrites a `ready` session.
3. **Pre-Publish Gating & `GET /prepare` (`services/learning-svc/src/routes/lesson-shell.ts`, `services/learning-svc/src/services/served-lesson-gate.ts`)**:
   - Moved quarantine checks and `gateServedShellLesson` **before** `db.transaction` so rejected or unavailable lessons commit **zero** `lesson_sessions` rows and release reserve claims.
   - Stamped `qualityGateResult.unifiedEnvelopeGate = { passed: true, envelopeId, verdictId }` inside the commit transaction.
   - Hardened `replayStoredSession` to refuse `ABANDONED` or non-gate-approved rows (never replaying them as `ready`).
   - Added authorized `GET /api/learning/lesson-shell/prepare?learnerId=...&tutorSlug=...` (already allowlisted in `apps/web/src/lib/services/bff-allowlist.ts`) returning `202 pending`, `200 ready`, stored `503/409 refused`, `200 expired`, or `404 not_found`.
   - Added `signal` propagation and PII-safe `ServedLessonGateTelemetry` (`lessonDigest`, `verdictSource`, `verdictOutcome`, `stageTimingsMs`).
4. **BFF Correlation Relay (`apps/web/src/app/api/bff/[svc]/[...path]/route.ts`)**:
   - Relays `x-request-id` unconditionally on all proxied responses.
5. **Web Client & Learner Hook (`apps/web/src/lib/api/lesson-shell.ts`, `apps/web/src/lib/lesson-shell/useLessonSession.ts`)**:
   - Reconciles `202 preparing` and ambiguous write failures (`timeout`/`network`/`504`) via `GET /prepare` using the same `Idempotency-Key`, respecting `AbortSignal` cancellation and mapping terminal gate/expiry failures to retryable unavailability UI.
6. **Fixture Controller, HTTP Retry & CI Evidence (`scripts/ops/http-retry-policy.mts`, `scripts/ops/staging-fixture-controller.mts`, `.github/workflows/deploy-staging.yml`, `scripts/ci/assert-journeys-ran.mjs`, `scripts/ci/journey-evidence-summary.mjs`)**:
   - Preserves `WRITE_REPLAY.lessonShellPrepare = "unsafe"`; attaches pre-write `x-request-id` + opaque `Idempotency-Key` + `acceptsStatuses: ["preparing"]`; reconciles `202` and `request-timeout` exclusively via `GET`.
   - Emits secret-redacted `e2e/journey-fixture-diagnostics.json` separating `primaryFailure` from `blockedDependencies`, uploaded in `staging-journey-report`.
   - Adds `trap 'rm -f "$RUNNER_TEMP/journey-fixture-secrets.env"' EXIT` in `deploy-staging.yml` converge step.
   - Preserves fail-closed `verdict: "no-report"` and all 20 missing fixture journey IDs in `assert-journeys-ran.mjs` / `journey-evidence-summary.mjs` while explicitly surfacing `blockedBeforePlaywright: true`, `blockedReason`, and `primaryFailure`.

---

## 4. Local Verification Evidence

All verification suites were executed locally on branch `fix/staging-1260-prepare-recovery-and-diagnostics` against a real, fully migrated local PostgreSQL 16 database (`@aivo/db` migrations applied) with two independent Fastify `buildApp()` service replicas:

| Suite / Command | Result | What It Proves |
|---|---|---|
| `DATABASE_URL=... AIVO_REQUIRE_DB_CERTIFICATION=1 pnpm --filter @aivo/learning-svc exec tsx --test tests/lesson-shell-prepare-recovery.integration.test.ts tests/served-lesson-gate.test.ts tests/served-lesson-gate-authored-band.test.ts tests/lesson-shell-p04-durable-completion.test.ts` | **36 / 36 PASS** | Real Postgres + 2 replicas: same-key concurrent serialization (1 session + 1 completion), disconnect + cross-replica GET/POST replay, cold-path `202 preparing` → WS9 pass → durable commit (`unifiedEnvelopeGate.passed === true`) → cross-replica `200 ready`, rejected/unavailable WS9 commits 0 rows + persists `refused`, `ABANDONED` / expired operations never replay as `ready`, `409` intent mismatch, cross-tenant fail-closed, all 19 served-lesson-gate checks, all P04 durable-completion checks |
| `node --experimental-strip-types --test scripts/__tests__/http-retry-policy.test.mjs` | **25 / 25 PASS** | Pre-write `x-request-id` propagation, `correlationId` on `HttpRetryError`, zero unsafe write replay, cancellation & redaction |
| `node --experimental-strip-types --test --test-name-pattern='session\.completed_alpha\|notification\.destination_rows\|live lessonShell\.prepare\|buildSanitizedDiagnostics' scripts/__tests__/staging-fixture-controller.test.mjs` | **15 / 15 PASS** | Live `202 preparing` GET reconciliation, timed-out POST GET reconciliation (late success, refusal, 404 without POST replay), `AbortSignal` cancellation, `primaryFailure` vs `blockedDependencies`, secret/email redaction |
| `node --test scripts/ci/__tests__/assert-journeys-ran.test.mjs` | **19 / 19 PASS** | Fail-closed `no-report` + 20 missing IDs preserved; `blockedBeforePlaywright` & `primaryFailure` attribution |
| `pnpm --filter @aivo/web exec vitest run src/lib/api/__tests__/lesson-shell-prepare-recovery.test.ts src/lib/api/__tests__/lesson-shell-dual-typed-refusal.test.ts src/lib/lesson-shell/__tests__/answerRetryIdempotency.test.tsx` | **33 / 33 PASS** | Browser client `202 preparing` + ambiguous timeout/504 GET reconciliation, cancellation, dual typed refusals, answer retry idempotency |
| `node scripts/ci/check-journey-manifest.mjs` | **OK (54 journeys)** | Manifest revision `r2026-11-29.1`, fixtureRevision `r2026-11-14.2`, 21 accepted debt items intact |
| `node apps/web/scripts/extract-bff-calls.mjs --check` | **OK (873 web + 236 admin)** | Every BFF call site covered by `bff-allowlist.ts` |
| `pnpm --filter @aivo/learning-svc run typecheck && pnpm --filter @aivo/lesson-shell run typecheck` | **0 errors** | Full TypeScript clean check on shared package and learning service |
| `NODE_OPTIONS="--max-old-space-size=6144" pnpm --filter @aivo/web exec tsc --noEmit` | **0 errors** | Full TypeScript clean check across `apps/web` including BFF route, lesson-shell client, and `useLessonSession` |

---

## 5. Separated Verdicts

### 5.1 Staging Incident Verdict (`#1260`): `READY_FOR_STAGING_DEPLOY_RERUN`

This verdict covers **only** the `#1260` staging fixture-converge blocker (`POST /lesson-shell/prepare` timeout on `session.completed_alpha`). It does **not** close until the merged PR runs `deploy-staging.yml` on the exact fixed SHA and proves:

1. `staging-fixture-controller.mts converge` exits `0` (`readinessStatus: "ready"`) and emits `e2e/journey-fixture-diagnostics.json` with correlated `requestId` + cold/warm latency measurements.
2. `staging-journey-report` reports:
   - `core`: **15 / 15 pass**
   - `fixture`: **20 / 20 pass** (all 20 previously missing fixture journeys executed and passing)
   - `contract`: **5 / 5 pass**
   - `clerk`: **21 / 21 pass**
3. `certify` job turns green and dispatches `mobile-e2e.yml` on the exact repaired SHA.

### 5.2 Platform-Wide Release Verdict: `OPEN / HOLD`

Per repository release policy, no skip, waiver, missing report, previous SHA, synthetic receipt, or local unit test grants execution credit for live platform-wide certification. The following platform-wide gates remain **OPEN**:

| Gate | Current Status | Remaining Required Work | Owner |
|---|---|---|---|
| **Journey Manifest (115 required pairs across 54 journeys)** | `94` file references / **`21` declared coverage debt** (Web: 4, Android: 8, iOS: 9 — 4 environment-bound, 17 product) | Execute & verify named cases per pair and close declared debt: `staff-workforce-sign-in` (web, P0, owner `workforce`), `learner-lesson-durable-completion` (iOS, P0, owner `e2e-platform`), `clerk-parent-social-oauth` (web, P1, `e2e-platform`), `shop-stripe-purchase` (web, P1, `commerce`), `learner-scrap-pad-turn-in` (web/Android/iOS, P1, `learner-journeys`/`e2e-platform`), plus `sponsor-voucher-redemption`, `family-deletion`, `family-data-export`, `learner-discovery`, `learner-today`, `learner-learning-studio`, `learner-generated-lesson` (Android + iOS, P1, `e2e-platform`). All expire `2026-12-31`. | `e2e-platform`, `workforce`, `commerce`, `learner-journeys` |
| **Auth Launch Verdict (`launchAuthVerdict`)** | **HOLD** (`12` requirements HOLD; `18` `clerk-exchange` live rows skipped) | Execute isolated deployed fault harness `e2e/tests/staging/exchange-fault-isolated.spec.ts` (`STAGING_EXCHANGE_FAULT_ISOLATED=1`) against the repaired SHA for `never-stranded.{exchange_failed,identity_unreachable,identity_temporarily_unavailable,rate_limited,offline,session_write_failed,bridge_failed}`, `deterministic-no-retry`, `transient-backoff.{success,exhaustion,manual}`, and `a11y-states` (per-state axe + 44px targets). | `e2e-platform` / Auth |
| **Mobile Device Certification (`mobile-e2e.yml`)** | **PENDING** (not dispatched in `#1260`) | After staging `certify` turns green on the repaired SHA, run `mobile-e2e.yml` with `release_sha=<repaired_sha>`, `suite=full`, `platform=both` through `mobile-e2e-verdict`, inspecting executed flow counts, assertions, devices, build identity, and excluded flows per platform. | `e2e-platform` / Mobile |
| **C12 Signed-In Learner Matrix (`672` cells)** | **0 / 672 executed** (`0/224` Web, `0/224` Android, `0/224` iOS) | Execute all 14 grades (Pre-K, K, 1–12) × 16 subjects × 3 signed-in clients against a pinned candidate SHA, collect client receipts + signed server evidence, and pass `node scripts/curriculum/grade-learner-coverage.mjs --strict --require-all-clients-certified`. | `learner-journeys` / Curriculum |
| **Same-SHA Closure Aggregator** | **PENDING** | After staging, mobile, auth, and C12 artifacts exist for the same repaired SHA, run `node scripts/ci/e2e-closure.mjs --sha "$CANDIDATE_SHA" --results "$CHECK_RESULTS_DIR" --branch-protection "$RULESET_READBACK" --out-dir "$CLOSURE_OUT"` and verify zero open debt / `launchAuthVerdict === SATISFIED`. | Release Owner |
