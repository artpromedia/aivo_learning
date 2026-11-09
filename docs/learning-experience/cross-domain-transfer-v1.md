# Cross-domain learning transfer — implementation and evidence ledger

Branch `claude/new-session-qaur63`, rebased on `origin/main` @ `0d620ed21`. Curriculum pin from
the brief: `96894810`. Recorded 2026-11-09.

This is an implementation of the **contract and its runtime path**. It does **not** show that
cross-domain transfer happens for any learner. No relation in the shipped catalogue is reviewed,
so in production nothing is bridged yet. Construct-safe access support works on its own,
behind a gate that is off by default.

## 1. Ownership (verified in source, reused rather than duplicated)

| Concern | Owner reused | New here |
|---|---|---|
| Learner-scoped findings / hypotheses | `main_brain_findings`, written by recommendation-svc | finding type `transfer_hypothesis` (migration 0388; reviewed down migration with pre-rollback export) |
| Evidence transport | `adaptive_event_outbox` (transactional, idempotent, drained with service auth) | event `learning.transfer_trial` → `POST /api/recommendations/internal/transfer-trials` |
| Source evidence | learner's own `lesson_sessions` outcomes, plus F1 `evidence_adjudications` (retract / correct) | read-only projection; ids only leave the module |
| Corrections | F1 `evidence-corrections` route supersedes open findings that cite corrected ids | hypotheses cite source and target evidence ids, so they are superseded automatically |
| Construct safety | `SUPPORT_CATALOG.changesConstructs` × `SUBJECT_ACCESS_POLICY` task constructs | `supportPreservesConstructs` (no new policy) |
| Adult read | existing findings route (relationship-scoped, explanation per audience) | teacher/parent explanation with the limitation; learner explanation is empty on purpose |
| Mastery | mastery-svc via its own outbox rows | **unchanged**: no relation, plan or hypothesis carries credit (`creditPolicy: "none"`) |

No second Master Brain, truth store or learner-style label was added. The learner-independent
master template is not touched.

## 2. What was built

- **`@aivo/pedagogy` `cross-domain/`**
  - `relations.ts`: the `cross-domain-relation/v1` contract. Seven typed kinds; credit is always `"none"`; only `conceptual_prerequisite` may be marked blocking, and the planner never blocks anyway. A relation is servable only with a real reviewer record, an unexpired `reviewBy` and reviewed bridge copy.
  - `catalogue.ts`: the three evidence-package proposals, mapped to canonical IDs that exist in the catalogue. All are `proposed` and none is servable.
  - `validate.ts`: rejects unknown or mismatched skills, same-subject relations, credit, soft blocking, fake reviews, missing target checks, and conceptual-prerequisite cycles across the combined prerequisite graph.
  - `projection.ts`: `shared-capability-projection/v1`. Learner-scoped (refuses another learner's rows). Supported, guided and participation answers never make a skill "evidenced". Decoding and oral comprehension are separate facets, and read-aloud success never counts as decoding. Statuses only, never numeric grades. Old evidence goes stale; corrected evidence is excluded and changes the revision pin.
  - `plan.ts`: `cross-domain-support-plan/v1`. The target is passed in unchanged. Access support is construct-checked. Only reviewed relations apply. Each considered relation gets a decision and a reason. Weak, conflicting, stale or absent evidence produces an uncertainty code and nothing else. Learner/adult declines and withdrawn consent remove actions.
  - `trial.ts`: `transfer-hypothesis/v1`, lifecycle proposed → tried → supported_provisional / inconclusive / rejected → expired / superseded. Idempotent per trial. Only an independent, first-try, unhinted target answer counts. Counterevidence is kept. The status is never "proven", and the limitation text says so.
  - `facets.ts`: `artifact-facet-receipt/v1`. One receipt per facet, deduplicated on replay; the same construct can't be credited twice on one artifact. Unit status is per goal (met independently / with support / partially / not yet / not assessed); no single completion badge.
- **`@aivo/lesson-shell` `applyCrossDomainPlan`** (server-only). It only adds `readAloudAuto` / `chunking` and their chips; it never removes a flag. A bridge becomes one teaching step placed before the first guided step. Target items and keys are untouched, and the bridge projects keyless.
- **learning-svc** `services/cross-domain-support.ts`.
  - Prepare hook: after the target is final, plan → apply → store a safe receipt in `quality_gate_result.crossDomainPlan`. A failure serves the lesson unchanged.
  - Completion hook: one transfer-trial outbox row per served relation, inside the completion transaction.
- **recommendation-svc** `routes/internal-transfer-trials.ts`. Service identity only.
  - Folds each trial with the pedagogy contract.
  - Refuses trials whose source evidence was retracted.
  - Never resurrects a superseded hypothesis from a late redelivery.
  - Monitor agent annotations skip transfer hypotheses.
- **Rollout gate** `AIVO_FEATURE_CROSS_DOMAIN_SUPPORT`, per tenant, default **OFF**; also added to the configmap.
- **Full-topic ledger** `pnpm cross-domain:coverage[:check]` → `docs/curriculum/cross-domain-coverage.{json,md}`, plus `docs/curriculum/cross-domain-review-decisions.json` for explicit no-valid-bridge decisions (currently empty).
- **Web**: `transfer_hypothesis` finding type, chip and label in all 10 locales.

## 3. Required end-to-end behaviours — status

R = real routes on real Postgres (`services/learning-svc/tests/cross-domain-support.integration.test.ts`, `services/recommendation-svc/src/__tests__/transfer-trials.db.test.ts`). U = unit (`packages/pedagogy/src/__tests__/cross-domain.test.ts`, `packages/lesson-shell/tests/cross-domain-apply.test.ts`).

| Required test | Evidence | Result |
|---|---|---|
| Same math concept for two learners with different ELA reading demands: support differs, math placement independent | R: same Nova template and steps; decoding-difficulty learner gets read_aloud + chunking, fluent reader gets nothing | pass |
| Good oral comprehension with decoding difficulty: valid supported instruction; TTS comprehension never counts as decoding | U: projection facets; decoding target drops read-aloud, keeps chunking, records `assessment_conditions_unchanged` | pass |
| ELA strategy proposed and modeled in science; target success and counterevidence update applicability; no copied mastery or causal claim | R (fixture relation): bridge placed before guided work → completion → one trial row → owner finding `supported_provisional`; the science session's evidence never names the reading skill. U: failures → rejected → planner stops offering it | pass |
| Math measurement prerequisite supports a science topic when source evidence qualifies; an unvalidated similarity edge neither blocks nor credits | U (fixture relation) | pass (unit only; no authored lesson pair exists for a real-route run) |
| Integrated project artifact: separate facet receipts; duplicates don't multiply credit | U | pass (unit only; no project/artifact store is wired) |
| Tenant/learner/role scoping; stale or withdrawn evidence and corrections invalidate only affected future plans and keep history | R: retracted source removes the bridge; F1 correction supersedes the hypothesis; late redelivery doesn't recreate it; other learners untouched; non-service caller refused. U: cross-learner projection refused | pass |
| Conflicting, weak or absent evidence → uncertainty and a target check, never an assumed deficit | U | pass |
| Different studios share a strategy but stay distinct and resumable | The bridge is a teaching step inside the target's own lesson; studios unchanged | partial (no studio-level UI test) |
| Gate off: nothing read, nothing changed | R | pass |

## 4. Not done / owners

- **Reviewed relations.** None exist. Promoting a proposal needs a curriculum reviewer's decision record plus reviewed bridge copy. Owner: curriculum review.
- **Reviewer workflow** (queue, lease, assignment, escalation) for relations and no-valid-bridge decisions: **not built**. Today a review is a code change that has to carry a real reviewer record, and the validator refuses one without it.
- **Full-topic gate.** 0 of 4,485 skills reviewed: 5 are named by proposals, 4,480 not reviewed. `fullReady: false`. Nothing was fabricated to raise the count.
- **Learner/adult controls** (decline a relation or support, correct a hypothesis). The planner takes them as inputs, but no stored control or UI feeds them yet.
- **Consent.** "Permitted" currently means the tenant gate is on. A per-learner cross-domain data-use consent check isn't wired.
- **Access facets are approximations.** They come from whether Sage sessions were served with `readAloudAuto`. There is no per-item delivery receipt, so this is session-level.
- **Coordinated units / assignments / reports** through curriculum units and weekly plans: **not built**. Only the facet-receipt contract exists.
- **Child-facing cue.** It is the reviewed bridge copy rendered as a normal teach card. No studio-specific bridge tool (e.g. opening a table aligned to the target variables) was built.
- **Mobile**: no change. Bridge steps render as ordinary teach cards; the access flags already exist there.
- **Live / representative-user validation** of any transfer: none.

## 5. Commands run (this environment, local Postgres 16)

| Command | Result |
|---|---|
| `packages/pedagogy` `vitest run` | 13 files · 179 passed (21 new) |
| `packages/lesson-shell` `vitest run` | 58 files · 673 passed |
| `packages/feature-flags` `vitest run` | 138 passed |
| `apps/web` `vitest run src/components/brain src/components/learner/lesson-shell` | 75 files · 1255 passed |
| recommendation-svc `transfer-trials.db.test.ts` (real PG) | 6 passed |
| learning-svc `cross-domain-support.integration.test.ts` (real PG) | 4 passed, 0 skipped |
| Typecheck: pedagogy, lesson-shell, learning-svc, recommendation-svc, tutor-svc, web | clean |
| `pnpm cross-domain:coverage:check` · `k12:coverage:check` · `subject:coverage` · `adaptive:no-bypass` · `lesson:eval:test` (28/28) | pass |
| `db-certification check-manifest` | pass (new suite registered) |
| Migration 0388: up → down (row exported, then deleted) → up via the repo runner | pass |
| learning-svc: all 61 prepare-path DB suites, incl. both new integration suites (real PG, gates off by default) | 307 / 307 passed, 0 failed, 0 skipped |
| recommendation-svc: full `vitest run` (real PG) | 36 files · 267 passed |
| `packages/db` `vitest run` | 31/32 files pass; `learning-migration-compatibility.integration` needs a Docker container runtime (absent here) and fails identically on the untouched baseline |
