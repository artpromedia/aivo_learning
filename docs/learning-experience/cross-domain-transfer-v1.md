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
- **Rollout gate** `AIVO_FEATURE_CROSS_DOMAIN_SUPPORT`, per tenant, default **ON** since 2026-11-09 (product owner's decision; it was OFF before). It still serves only relations whose human review matches their current digest, and only for learners with personalization consent and no decline. A tenant opts out with `"false"`; `AIVO_KILL_CROSS_DOMAIN_SUPPORT` turns it off everywhere. The configmap now sets `"true"`.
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

## 4. Follow-up implemented (previously "not done")

| Item | What now exists | Evidence |
|---|---|---|
| **Reviewer workflow** | Relations (`cross_domain_relation`) and per-skill no-valid-bridge decisions (`cross_domain_no_bridge`) are items in the existing qualified human review record (`learning_content_reviews`, digest-bound). Migration 0389 adds a **reviewer registry** (`content_reviewers`: qualifications, subjects, capacity) and a **leased queue** (`content_review_assignments`): one lease per item × required group (partial unique index); capacity-aware routing that also matches subject; 7-day leases; expiry returns the group to the queue and two expiries mark it **escalated**. If nobody qualified is available the queue says `no_qualified_reviewer`; it never guesses a pass. A review that would satisfy a group leased to someone else is refused unless the operator overrides with a reason (the other lease is then superseded). Recording a review completes the reviewer's lease. Subject groups count only approvals from a reviewer **registered for that subject**, and the two subject groups need **two different reviewers**. Routes: `POST/GET /api/learning/content-reviewers`, `GET /api/learning/content-reviews/queue`, `POST …/assignments`, `POST …/assignments/:id/release`. | R: `cross-domain-governance.integration.test.ts` case 4 |
| **Relation servability** | At runtime a relation is `reviewed` only when the human review record matches its current digest (`effectiveRelations`), with re-review due a year after the latest approval. The code-level flag is never trusted, and an edit returns the relation to pending. | R: governance case 4 (unreviewed → reviewed → bridge served) |
| **Learner/adult controls** | `cross_domain_support_controls` (revocable, never deleted; in the lifecycle inventory and learning-svc export/erase). Routes `GET/POST /api/learning/learners/:id/cross-domain[/controls[/:id/revoke]]` behind `requireLearnerRelationshipAccess`. A decline covers everything, one relation or one support. A learner may decline for themselves and withdraw only their own; authorized adults may do either. Every change is audited. Web: `CrossDomainControlsPanel` on the parent Learning Profile tab. | R: governance case 3; web: `CrossDomainControlsPanel.test.tsx` |
| **Consent** | `crossDomainPermission`: the latest decision of each consent type that authorizes `runtime-personalization` (`child_data_collection`, `ai_personalization`). At least one must be an active grant and none may be declined or revoked. No record, expiry or a read error fails closed. Without permission no other-subject evidence is read at all. Permission is re-checked at completion, so a withdrawal mid-lesson stops that lesson's trial. | R: governance case 1 |
| **Per-item delivery** | Source observations use the per-step `support_delivery_reported` events. Read-aloud that was only *available* has unknown delivery: it still counts as skill evidence but is kept out of the decoding/oral facets (`deliveryKnown: false`). | R: governance case 2; U: projection test |
| **Coordinated units** | Built on E2 projects (no parallel store). Objectives carry their authority: teacher **assignment** objectives are the primary goals, listed first; **template** objectives are companions. `GET /api/learning/projects/:id/goal-report` produces one observation per artifact × objective: the newest review per criterion, criteria combined conservatively (met only if every assessed criterion is met). Not-eligible reviews are listed with reasons and never counted. A completed project still shows its unmet goals. `masteryWritten: false`. Web: `GoalReportCard` in the project workspace. | R: `lx-e2-projects-portfolio.integration.test.ts` (new case); web: `GoalReportCard.test.tsx` |
| **Subject-specific bridge tools** | `bridge.tool` with three kinds: evidence highlighter (reading → science/history explanation), given/unknown sorter (reading → math word problem), observation table (target variables and units → science data). All are validated, ride on the bridge step as `bridgeTool`, and are rendered as unscored try-its with a reviewed model answer — on web by `BridgeToolView`, on mobile by `BridgeToolNative` (switch-scan targets, checkbox/radio states, polite live region). Nothing is sent to the server. The step's chunks carry only the model: the tool's explanation is never put in the chunks, so the answer is not shown before "Check my thinking". | U: pedagogy + lesson-shell (`cross-domain-apply.test.ts`); web: `BridgeToolView.test.tsx`; mobile: `BridgeToolNative.test.tsx` |
| **Live ledger** | `GET /api/learning/cross-domain/coverage` computes the full-topic ledger from the live review record (relations plus no-bridge decisions). | R: governance case 4 |
| **Reviewer notifications** | Migration 0390 adds `content_reviewers.contact_email` (optional; else `reviewer_id` is used when it is an address). The queue enqueues outbox events to comms-svc (`POST /api/comms/internal/content-review-event`): `content_review.assigned` in the lease's own transaction; `content_review.lease_expiring` once per lease when it ends within 48 h (leases that were short from the start are skipped); `content_review.escalated` in the transaction that flags the escalation, sent to `CONTENT_REVIEW_ESCALATION_EMAIL`. Idempotent keys mean one email per lease or escalation. No address means nothing is enqueued, and the sweep reports it as `unrouted`; the queue still shows the state. comms-svc answers 503 when email is not configured, so the outbox retries and then dead-letters visibly. Payload: item, group, lease end, optional `CONTENT_REVIEW_PACKET_URL`. No learner data. | R: governance case 5; comms-svc `content-review-events.test.ts` (9) |
| **AI pre-review + draft bridge copy** | `docs/learning-experience/cross-domain-relation-pre-review.md`, labelled **not a review**. Relations are now **v2** with draft bridge copy and a try-it each: SCI-002 has an observation table, MATH-001 a given/unknown sorter (no operation named, pinned by a test), and SCI-001 an evidence highlighter. SCI-001 is re-scoped from `reasoning_strategy` to `vocabulary_relation`. Trigger wording now says what the runtime checks and what it does not. All three remain `proposed` and unserved. The packet shows each tool readably (model answer included) and adds a checklist line for tools. | U: pedagogy catalogue tests; `content-review:packet --check` |
| **Mobile parity** | `BridgeToolNative` in the teach step (after the last chunk). `CrossDomainControlsNative` on the native parent Learning Profile. `GoalReportNative` in the native project workspace. Same routes (BFF allowlist already covers them), same copy. | mobile: `BridgeToolNative.test.tsx` (4), `CrossDomainNative.test.tsx` (4) |

## 5. Still not done / owners

- **The qualified human reviews themselves.** No relation is reviewed and no no-bridge decision is recorded. An AI or engineer must not record them: the workflow requires a registered, qualified person per group, and an LLM judgement is insufficient by design. The pre-review document and the v2 draft copy make that review ready to run. Owner: curriculum review (three distinct people per relation).
- **Operator configuration for notifications.** Set `CONTENT_REVIEW_ESCALATION_EMAIL` (and optionally `CONTENT_REVIEW_PACKET_URL`) on learning-svc, and register reviewers with a contact address. Until then those events are counted `unrouted`, not sent. There is no operator review-queue UI (API only).
- **Machine-checked triggers.** Bridges are offered on the runtime gate only. The intended triggers, such as observed wording trouble, are stated for reviewers but not detected.
- **Live / representative-user validation** of any transfer: none. This needs real learners under consent and cannot be done in this environment.

## 6. Commands run (this environment, local Postgres 16)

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

### Follow-up run (governance, units, tools) — fresh, migrated Postgres 16 databases

| Command | Result |
|---|---|
| learning-svc: the package's full test list (`tests/*.test.ts src/routes/__tests__/*.test.ts evals/__tests__/*.test.ts`) | 1206 / 1206 passed, 0 failed, 0 skipped |
| recommendation-svc: full `vitest run` (own database) | 36 files · 267 passed |
| apps/web: full `vitest run` | 969 files passed, 7 skipped (pre-existing) · 9757 tests passed, 21 skipped |
| packages/pedagogy · packages/lesson-shell | 181 · 674 passed |
| Typecheck: learning-svc, recommendation-svc, tutor-svc, web | clean |
| Migration 0389: up → down (4 tables exported first) → up via the repo runner | pass |
| `content-review:packet --check` · `cross-domain:coverage:check` · `k12:coverage:check` · `subject:coverage` · `adaptive:no-bypass` · `lesson:eval:test` · `db-certification check-manifest` | pass |

### Follow-up run 2 (notifications, pre-review, draft bridges, mobile): fresh, migrated Postgres 16 databases

| Command | Result |
|---|---|
| learning-svc: full test list (`tests/run-tests.sh tests/*.test.ts src/routes/__tests__/*.test.ts evals/__tests__/*.test.ts`) | 1207 / 1207 passed (11 + 1196), 0 failed, 0 skipped |
| learning-svc `cross-domain-governance.integration.test.ts` | 5 / 5 passed (case 5 is new: notifications) |
| comms-svc: full `node --test tests/*.test.ts` (real PG) | 385 passed, 0 failed, 3 skipped (env-gated, pre-existing) |
| apps/mobile: `npm test` (node) · `jest` (components) | 1377 passed · 249 suites / 2424 tests passed |
| apps/web: `vitest run` lesson-shell + cross-domain + learning-experience components | 69 files · 1229 passed |
| packages/pedagogy · packages/lesson-shell | 182 · 674 passed |
| Typecheck: learning-svc, comms-svc, pedagogy, lesson-shell, db, mobile | clean |
| Migration 0390: up → down (contact column exported first) → up via the repo runner | pass |
| `content-review:packet --check` · `cross-domain:coverage:check` · `adaptive:no-bypass` · `db-certification check-manifest` | pass |

Known test-hygiene caveat: governance case 4 uses a fixed fixture key, so it needs a fresh database. Re-running it on a used database fails on leftover leases. Case 5 uses a per-run key.
