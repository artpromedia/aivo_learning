# Local production-like verification — evidence record

- Date: 2026-07-27 · Branch: `claude/prompt-implementation-0yh86y`
- Environment: real PostgreSQL 16.13 (`initdb` + `pg_ctl`, TCP :55432), the same
  service objects the containers boot (`buildApp`), `NODE_ENV=staging` so every
  production gate was live. **No cluster, no deployed build** — this record is
  the strongest verification possible from this workspace and is explicitly NOT
  a substitute for staging certification (see release-decision.md).

## Database

- Full forward migration chain: **196 migrations applied**, 467 tables.
- Rollback cycle proven on the new migrations: `db:migrate:down` reversed
  `0179_bank_review_state` then `0178_instruction_revision_provenance`
  (columns verified absent), `db:migrate` re-applied (columns verified back).
- Bank imports: v1 → `review_state=approved` (bank-level attribution
  inherited), v2 → `review_state=pending_review` (computed from 309 pending
  items). Both frozen.

## Full-chain run (assessment-svc, `scripts/verify-baseline-chain.ts`)

All seven checks passed (`ALL CHECKS PASSED (7 total)`):

| # | Check | Evidence |
| --- | --- | --- |
| 1 | Review gate refuses when only pending banks exist (staging) | start answered 5xx, nothing served |
| 2 | Grade-window serving | grade-9 learner drew grades **9,10** only, across 8 items |
| 3 | No leakage | served fields: `servedActivityId,prompt,choices,surface,modalities,lightReading,choice.id,choice.label` — no key/IRT/correct |
| 4 | Adaptation | all-correct θ=**+2.19** vs all-wrong θ=**−2.40** at the same grade (supported-retest protocol honoured) |
| 5 | Access preferences → finalized profile | `responseMode=partner`, `requiresReadAloud=true` |
| 6 | Transactional outbox | `brain_clone_jobs` row `queued` + event committed with the finalize, pinned to profile revision |
| 7 | Session provenance | state carries `accessPreferences` + `accessContext` |

(v2's `review_state` was flipped to approved **locally** for checks 2–7 —
explicitly simulating the post-human-review state; check 1 ran before the flip.)

## Worker run (brain-svc `clone_job_worker`, same database)

- Pass 1 with **no consent** in the canonical store: 5 queued jobs claimed,
  **all parked `awaiting_required_inputs`, zero brains built** (COPPA
  fail-closed proven live).
- Consent inserted (`child_data_collection`, granted) → pass 2: job →
  **`review_required`**, `brain_states` row created with
  `approval_status=pending_parent_review` (never approved by the worker) and
  `learning_profile_revision_id` **pinned to the approved revision**.
- Event ledger reads truthfully: `queued` → `awaiting_required_inputs`
  ("Waiting for a guardian consent record…") → `review_required`.
- The clone's best-effort learning-path call failed (`Connection refused`,
  learning-svc not running) and was logged without failing the build —
  correct degradation.

## Test suites on real Postgres

- assessment-svc: **288/288 pass, 0 skipped** — the 59 previously DB-gated
  tests (finalize atomicity, double-finalize idempotency, concurrent finalize,
  cross-tenant RBAC, bank determinism…) all executed against PostgreSQL 16.

## Rendered-environment gate

- `scripts/ci/verify-rendered-web-env.mjs` resolves web-learner's effective
  env the way the kubelet will: **37 vars from 2 mounted ConfigMaps, all 7
  required present** (3 flags pinned + 4 service URLs). Run against the
  pre-fix ConfigMap it reports exactly the three missing flags. Wired into CI.

## Explicitly NOT verified here

No deployed pod, ingress, NATS/JetStream, Redis, image digests, or `next
start` production web build; no browser-level journey against a deployment;
no pod/worker restart under an orchestrator. The write-path staging journeys
(`e2e/tests/staging/parent-write-journeys.spec.ts`) are authored and required
in certification mode but have never executed against a live deployment —
they run (or fail the gate red) on the next staging deploy.
