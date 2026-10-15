# Progression stage handoff — WORKSTREAM 5 / PR 5 source scope

Input: `128c1918389b5cf34ac811486d0823ceec819dcc`. Stage branch: `devin/1792020465-adaptive-progression`.
No PR, deployment, production setting change, feature enablement, approval grant, merge or force-push is part of this stage.

## Qualification boundary

| Claim                      | Status                                                                                            |
| -------------------------- | ------------------------------------------------------------------------------------------------- |
| Source implemented         | Yes, canonical lesson-shell progression path and shared consumers described below                 |
| Integration tested         | Yes, local real PostgreSQL and synthetic/test-only fixtures; not production learners              |
| Serving qualified          | **No** — not a fourteen-tutor, multilingual, device/UI, model or production-catalog qualification |
| Production authorized      | **No** — candidate thresholds have no educational-owner approval                                  |
| Learning outcomes measured | **No** — no efficacy, calibrated mastery, longitudinal retention or transfer study                |

All timestamps, observations and approvals seeded by the tests are **SYNTHETIC-TEST-ONLY** fixture state. A fixture with an approved profile does not approve this progression policy or any real learner change. Tests do not establish grade-equivalence, multilingual validity, rubric validity, or accessibility effectiveness.

## Canonical ownership and interfaces

- Learning owns `learning_response_evidence` and the deterministic `learning_current_skill_evidence` SQL view. This extends the existing server scorer, locked answer transaction, durable receipt and adaptive outbox; it is not a parallel scoring engine. Assessment still owns measured baselines/profile contributions, brain owns approved brain state and adjudication, mastery-svc retains its observation/model store, and recommendation-svc owns governed proposals/effects.
- `recordResponseEvidence` records item/content fingerprint/form/objective/session/event identity, curriculum/profile versions, independent versus supported status, correctness, hint/reveal/attempt/exposure information, access/barrier/language/rubric/input-mode/time provenance. Contract digest, source bundle, required accommodations and temporary scaffold provenance are retained. Observed time comes from the server scorer; client latency is explicitly labeled client-supplied, not verified time-on-task.
- `(session_id, event_key)` uniqueness plus the existing session lock/answer receipt makes duplicate answer delivery idempotent. Evidence and one `learning.response_evidence.recorded` outbox row commit together. Disconnect-after-commit retry reads the prior result; rollback leaves neither row. This proves durable enqueue, **not** live JetStream/broker delivery.
- Ownership triggers reject tenant/learner/session mismatches and direct update/delete of observations. Referential cascade for lawful owner session/learner erasure remains possible; append-only does not override the privacy lifecycle. No backfill fabricates item evidence from historical scalar scores.
- Current projection is ordered by observed time, session ID and event key, not arrival order or a maximum historical snapshot. It uses the newest academic session's score for current state, and a bounded first-exposure window for novelty/diversity/uncertainty. Repeated content can reveal regression but cannot manufacture new positive evidence by changing item IDs. Curriculum/profile/language/rubric boundaries constrain academic aggregation.
- Planner/skill-sequencer and adaptive progress APIs read the shared view. Current regression can prioritize a revisit only inside the authorized curriculum/target candidate pool. No any-session `>=70` mastery shortcut or completion best-ever `Math.max` fold remains on this canonical path.
- Brain approved/context responses expose `currentSkillEvidence`. Inbox subject projection prefers the same learning view over incoming session folds. Its existing compatibility path still reads mastery-svc when current learning academic rows are absent or the view is unavailable, labeled `canonicalLookup: found` / `mastery_svc_canonical`; `learning_current` / `learning_current_evidence` identifies the new path. That fallback is **not** promotion/fade qualification and is not evidence of a serving-qualified cutover. Missing migration in a deployed topology is not tested or authorized here.
- Recommendation candidate requests with the real database rehydrate learning evidence rather than trusting stale caller mastery snapshots. Legacy scalar signals cannot qualify an upward candidate. Canonical sufficiency may create a **review proposal**, explicitly not a mastery/efficacy claim. Both parent accept and amend return `409 progression_policy_pending_owner_review` for these delivery changes while policy-owner approval is absent. Existing governed effect persistence remains tested independently; no approval bypass was introduced.
- Completion receipts carry evidence/policy version and promotion qualification. The web mirror writes current evidence directly rather than EWMA-moving an old high. Parent progress requires the canonical evidence-version contract; unapproved mastery counts/bars are suppressed. Learner completion does not show the default mastery-like meter without approval; explicitly non-mastery homework/feeling meters remain. These are source/type/lint checks, not recorded UI/device qualification. Mobile uses the shared server path/receipt; no native UI claim is made.

## Reviewable candidate policy — not approved efficacy

`packages/scoring/src/progression.ts` defines `candidate-policy-v2`, evidence version `current-skill-evidence/1`, `qualification: pending_owner_review`, and `ownerApprovalRef: null`.

Candidate sufficiency requires four independent novel items, three forms, three sessions, two context kinds, current and window score at least 0.8, Wilson lower bound at least 0.5, a 30-day recency window, at least 48 hours between qualifying observations, and at most twelve novel window items. Latest evidence must be independent, barrier-free and a first exposure. These values are reviewable candidate constants, **not calibrated educational thresholds**. The Wilson bound describes uncertainty in observed correctness, not calibrated ability or efficacy. Context-kind diversity and elapsed timestamps are conservative transfer/retention proxies, not proof of transfer or retained learning.

Even sufficient evidence returns `approvedForPromotion: false` and `approvedForFade: false` until the educational owner supplies real approval through the existing governance process. Contract policy registration, a feature flag, a parent click or passing these tests does not confer that approval. No thresholds were adjusted to make a fixture pass.

Temporary scaffolds never fade from two one-item successes or aggregate session streaks. Struggle, support or guided work can restore a rung reversibly. Required accommodations/AAC/sensory supports are not eligible for this fade ladder and are never removed by it. Material profile/curriculum changes retain existing recommendation/brain approval ownership.

Access barrier, timeout, fatigue and low-confidence capture are retained as uncertainty, not academic incorrectness. The canonical answer route does not advance, add an academic attempt, move mastery or award stars for such a capture. Event IDs are consumed once in evidence provenance so an old timeout does not permanently block a later answer; prior hint/attempt state still comes from the durable session state.

## Verified commands and results

Run from the repository root with Node 24 (`source ~/.nvm/nvm.sh && nvm use 24`). All PostgreSQL URLs below refer only to local synthetic databases.

```sh
pnpm --filter @aivo/aivo-intelligence-contracts build
pnpm --filter @aivo/scoring build
pnpm --filter @aivo/db build
pnpm --filter @aivo/lesson-shell build
pnpm --filter @aivo/learning-svc typecheck
pnpm --filter @aivo/recommendation-svc build
pnpm --filter @aivo/web typecheck
pnpm --filter @aivo/scoring typecheck
pnpm --filter @aivo/lesson-shell typecheck
```

All passed. Changed web files passed Next ESLint with no warnings/errors (the CLI separately prints its existing Next 16 deprecation notice).

```sh
DATABASE_URL=postgres://test:test@127.0.0.1:5432/aivo_progression \
  pnpm --filter @aivo/learning-svc exec tsx --test \
  tests/lesson-instruction-postgres.test.ts tests/current-progression*.test.ts \
  tests/adaptive-routes.test.ts tests/scaffold-fading.test.ts tests/web-mastery-writer.test.ts
# 24 passed, 0 failed, 0 skipped

DATABASE_URL=postgres://test:test@127.0.0.1:5432/aivo_progression \
  pnpm --filter @aivo/recommendation-svc test
# 174 passed, 0 skipped; all 21 files passed

pnpm --filter @aivo/lesson-shell test
# 372 passed; all 33 files passed

PYTHONPATH=services/brain-svc/src \
DATABASE_URL=postgresql://test:test@127.0.0.1:5432/aivo_progression \
  /home/ubuntu/.venvs/aivo-progression/bin/python -m pytest -q \
  services/brain-svc/tests/test_inbox_adjudication.py services/brain-svc/tests/test_inbox_realdb.py
# 28 passed; one pytest warning: existing unknown asyncio_mode config option
```

Ruff passed on both changed brain source files and both changed brain test files. The service's existing Python dependencies must be installed before running the pytest command; the venv path above names this local test environment, not a repository requirement.

The focused real-Postgres fixtures cover concurrent duplicate replay, one evidence/outbox effect, rollback, connection close/retry after commit, late historical highs after regression, repeated fingerprints, barrier recovery, ownership rejection, direct update/delete rejection, owner erasure cascade, empty cross-tenant reads, and actual authorized prepare/answer/replay/completion. The brain fixture verifies current regression supersedes historical mastery and late highs while required accommodations stay present. Recommendation integration tests verify scalar rejection, canonical-view candidate creation, durable care-team notification and both pending-policy mutation guards.

```sh
DATABASE_URL=postgres://test:test@127.0.0.1:5432/aivo_progression \
  pnpm --filter @aivo/learning-svc test
# 572 total: 469 passed, 103 failed, 0 skipped — NOT an all-green suite
```

The required input SHA was independently tested in a separate baseline checkout: 566 total, 463 passed, **the same 103 failed**. Normalized failing-test-name sets match exactly, with no new or removed failure names. Existing legacy HTTP fixture suites expect successful unbound lessons that the input contract/measurement/content stages already reject (including 422 responses); those are not silently converted into passing blocked-state tests. This stage's positive authorized instruction fixture completes with real canonical scope. Broad inherited failures remain outside this stage, not a production-readiness waiver.

## Migration and rollback

Migration `0307_current_progression_evidence.sql` follows input migration 0306. It creates the table, ownership/immutability trigger, indexes and shared view. No existing production migration was rewritten. Apply through the existing database runner before code that queries the view. Historical `adaptive_mastery_evidence` and mastery-svc rows remain historical/model evidence, not fabricated item observations.

Rollback is destructive: the existing protected-export registry includes `learning_response_evidence`. Export and retain observations **before** dropping the view/table/function; scalar scores cannot reconstruct them. The down-generator has the corresponding hand-reviewed override.

On a disposable clone (`aivo_progression_cycle`), the following completed against real PostgreSQL:

```sh
DATABASE_URL=postgres://test:test@127.0.0.1:5432/aivo_progression_cycle \
  pnpm --filter @aivo/db db:migrate:down --steps 1 --dry-run
DATABASE_URL=postgres://test:test@127.0.0.1:5432/aivo_progression_cycle \
ROLLBACK_EXPORT_DIR=/home/ubuntu/progression-cycle-export \
  pnpm --filter @aivo/db db:migrate:down --steps 1 --yes
DATABASE_URL=postgres://test:test@127.0.0.1:5432/aivo_progression_cycle \
  pnpm --filter @aivo/db db:migrate
```

Dry-run selected 307 and changed nothing. Down exported **43 synthetic rows** to `0307_current_progression_evidence__learning_response_evidence.jsonl`, then returned the database to 0306. Forward reapply succeeded. Restoring the exported records with PostgreSQL `json_populate_recordset` restored **43 observations / 19 current projections**. The existing clone initially held an earlier local draft hash and correctly warned on rollback; final reapply used the final source, including direct-delete protection. This was a local development cycle, not a production rollback rehearsal or production hash change.

The export contains synthetic response provenance and is a local test artifact, not committed learner data. Restore was an operator test with stable record IDs, not a new scored delivery or duplicate outbox publication. Production rollback needs the existing backup/privacy/operations review; none is granted here.

## Remaining qualification and handoff

1. Educational-owner review must establish whether any candidate thresholds, novelty rules, context/retention proxies and subject-specific rubrics are appropriate. Owner approval remains absent; no automatic upward progression or fade is authorized.
2. Integration owners must qualify final combined migrations, topology, broker delivery, production content, actual models and all fourteen tutors. Reflective/gentle outcomes are not independent academic checks merely because a session completes.
3. UI/device, each claimed language/modality, sustained learner outcomes, accommodation effectiveness and production observations still require separate evidence. No UI-driven testing agent or production learner was used.
4. Resolve the 103 inherited broader learning test failures in the owning contract/content fixture scope before claiming that suite is green. No CI run or deployment is implied by local results.

The staged `.husky/pre-commit` passed (lint-staged formats Markdown/YAML only). Its first bare invocation could not spawn Prettier; the retry used pinned ephemeral tools without changing repository hooks or installing a persistent runtime dependency:

```sh
npx --yes --package=prettier@3.6.2 --package=lint-staged@16.2.6 -- .husky/pre-commit
pnpm install --lockfile-only --ignore-scripts --offline
pnpm db:check:down
# OK — all 325 migrations have a down file
```

The generated pnpm lockfile was normalized with pnpm after the formatting hook, avoiding unrelated whole-lockfile reflow; its final functional diff is only the web workspace's scoring dependency. No hook or security policy was changed. The branch is intended for the parent workflow's integration review, not direct production authorization.
