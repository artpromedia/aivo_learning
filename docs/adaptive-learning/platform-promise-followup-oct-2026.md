# Platform-promise follow-up (Oct 2026) — backend & routing report (Prompts B2 / R2)

Scope of this change: **PF01–PF06** (backend profile/evidence correctness and
objective-bound planning, routing and session lifecycle) in `tutor-svc`,
`@aivo/aivo-intelligence-contracts` and `@aivo/db`. **PF07** (mobile release /
PR #244) and **PF08** (phone/tablet design and device QA) belong to the
release and frontend owners (Prompts V2/F2) and were not touched here.

Branch `claude/zen-curie-rxuemn`; commits `b9a9b08c` (contracts + migration
0321) and `9946b7c9` (tutor-svc). Synthetic learners only. Nothing was
deployed and nothing in this document is a learner outcome.

Status vocabulary used throughout, kept separate on purpose:
**implemented** (source on the branch) · **local-tested** (commands below, this
container, local Postgres 16) · **CI** · **staging** · **native-device** ·
**operational** (production metrics/alerts). Only the first two were run.

---

## 1. The invariant chain and who owns each arrow

`Authorized objective → eligible versioned activity → actual rendered variant →
valid learner response → bound scorer receipt → eligible evidence → qualified
summary → next instruction`

| Arrow | Canonical owner (source path) | Enforced now | Gap that remains (owner) |
|---|---|---|---|
| Authorized objective | `loadAuthorizedLearner` (`services/tutor-svc/src/lib/scope.ts`); plan composition `composeAndPersistPlanForSession` (`src/routes/learningPlan.ts`) | Every plan/replan/outcome call re-authorizes tenant + learner relationship; a session opened for a lesson run plans **that run's** target skill, read server-side from learning-svc's plan row (`src/lib/lesson-run-objective.ts`); unmappable runs get no plan (`objective_unmapped`); sessions without a lesson run use an explicit objective or the least-mastered skill a reviewed pack can teach end-to-end | — |
| → eligible versioned activity | `composeLearningPlan` + `validatePlanAgainstContent` (`src/agent/planner.ts`); `resolvePinnedContentPack` (`src/routes/learningPlan.ts`) | Every segment teaches an objective skill (or is an explicit probe/bridge); activity skill/phase/response semantics validated against the pack and graph; replan uses the **exact** pinned pack id+version(+digest) | Content gaps per tutor/level — see [tutor-objective-coverage-ledger.md](./tutor-objective-coverage-ledger.md) (content owners) |
| → actual rendered variant | surface path: `src/routes/tutorSurface.ts` records `activity_id` + pack id/version on `tutor_served_surfaces` | Served activity identity is server-held | The deterministic surface planner (`planSession`) still serves from the starter pack, not from the agent plan's segments (tutor-svc deterministic engine owner); lesson-shell steps are learning-svc content with no reviewed mapping to plan skills |
| → valid learner response | `POST /api/tutor/surface-submit` (`src/routes/surfaceSubmit.ts`, served spec only); lesson-shell answer route (learning-svc) | Unchanged from F13 (server-held answer key; inline client scores refused) | — |
| → bound scorer receipt | `tutor_scoring_receipts` (+ `activity_id`, `content_pack_*`, migration 0321); `lesson_shell_events` verdict rows | Receipt copies activity/pack from the served row, never the body | Per-submission support telemetry for the surface path is not recorded (surface receipts are `supportRecord: "unrecorded"`) — tutor-svc + F2 |
| → eligible evidence | `resolveReceiptObservation` (`src/lib/receipt-observation.ts`); `composeOutcomeRecord` (`src/agent/outcome-updater.ts`); `tutor_outcome_receipt_claims` | Lesson run, session start, step stage/role, segment activity and pinned version checked; typed refusals; unverifiable links kept as `unverified`; one claim per receipt per tenant | Reviewed lesson-shell skill-code ↔ skill-graph mapping (curriculum owner) |
| → qualified summary | `summarizeMastery` (`src/agent/outcome-updater.ts`) — a report, never a mastery write | Per-skill criteria with met/unmet/pending/unavailable/not_applicable; only verified target evidence counts | Delayed-retrieval evidence producer: the summary consumes later retrieval rows but no job emits them yet (tutor-svc scheduler owner) |
| → next instruction | replan composer `composePlanRevision` (`src/agent/replan.ts`); next plan's misconception/exposure inputs | Replacement filtered by skill/prerequisite, level, response method, representation, pinned version; required accommodations ride along | — |

---

## 2. PF closure matrix

| ID | Finding | Status (this owner) | What changed | Regression tests | Remaining |
|---|---|---|---|---|---|
| PF01 | Fingerprint omitted nested facts | **Implemented, local-tested** | `adaptiveStateDigest` canonicalizes a semantic snapshot recursively (key order irrelevant; declared sets sorted, sequences ordered; `builtAt`/fetch times excluded; non-finite values throw). Scheme `adaptive-state-digest/2` recorded as `provenance.adaptiveStateDigestScheme`; plans without it read as `adaptive-state-digest/1-toplevel` (`adaptiveStateDigestSchemeOf`) and keep their original meaning. Consumers traced: plan provenance only (no cache/authorization keyed on it) | `pf-followup-regressions.test.ts` › Q01 (5 cases incl. reproduction of the original defect) | CI/staging not run |
| PF02 | Access needs lost/contradicted | **Implemented, local-tested** | The adapter read `brain.accommodations`, a key the brain row does not have (`active_accommodations`) — approved accommodations never reached plans. Now: canonical codes (`TUTOR_ACCOMMODATION_CODES`) from structured or free-text entries ("Read aloud for dyslexia" → `read_aloud`, diagnosis dropped); clinical text with no recognizable support → `unresolvedFields` (`clinical_text_needs_review`), never silently dropped. Individual `functioning_level_profile.response_modes` override level defaults; typed `conflicts`; required methods from accommodations. Provenance: `fetchedAt` vs `assessedAt` (null = unknown), `sourceVersion`, `validity: "unknown_age"`; the invented 7-day `staleAfter` is gone. `fieldStatus` distinguishes present/none/unmapped/unavailable for gaps, goals, accommodations, mastery. Planner uses a **true** intersection | Q02 (3), Q03 (5) in `pf-followup-regressions.test.ts`; `agent-learning-plan.test.ts` | Goal refs have no authorized owner on this path (`unmapped`); prerequisite gaps read only when the brain row carries them |
| PF03 | Objective/representation diverge from activity | **Implemented, local-tested** | Objective-bound selection (`tutor-learning-planner@3.0.0`); the plan route tries each reviewed pack in order and refuses (`no_usable_content` + `objective_content_gap` issues) when none can teach; contract validator refuses `segment_objective_mismatch`, `bridge_on_objective_skill`, `bridge_without_return`; content validator checks activity skill/phase/response compatibility and prerequisite validity. Representations + context families from reviewed activity metadata; interest examples claimed only for tagged content. Replan: skill/prerequisite/level/response/representation filters, fresh items, recomputed options/supports, access failures routed to access alternatives, references re-pointed on replacement, **pinned version** or `pinned_content_unavailable` + recovery | Q03, Q06 (3) unit; Q12 DB; `agent-k12-journey.test.ts` (70, all 14 tutors' machinery); `replan-route.test.ts` (7) | Deterministic `planSession` fallback is not objective-bound (see §7); content gaps per ledger |
| PF04 | Evidence attributed to the wrong segment | **Implemented, local-tested** | `resolveReceiptObservation(db, session, ref, plan)` returns typed binding errors (§3.3). Lesson-shell: must be the agent session's `lessonRunId`, not older than the session, stage must match, a bridge step never backs target evidence. Surface: recorded segment, served **activity in the segment**, **pinned content version**. Legacy null links → `linkStatus: "unverified"` with reasons. Hints, scaffolds and answer exposure (`verdict.practice === "guided"`) come from server rows. Existing authorization and inline-score refusal preserved | Q04 (DB, 1 case covering 8 sub-cases); `learning-plan-route.test.ts` (17) | Reviewed scoring mapping lesson-shell skill codes → skill graph (curriculum) |
| PF05 | Summary overstated mastery | **Implemented, local-tested** | `TutorMasterySummaryV2` per objective skill: independent (server-recorded support, no exposure, distinct receipts), representations (one per rendered activity, metadata-sourced), transfer (`minTransferItems` distinct items with verified novelty), explanation (any **scored** method — nonverbal allowed), retrieval (pending until real later evidence). Bridge/other-skill/unverified evidence listed in `excludedEvidence`. `transferSatisfiesMastery` requires verified novelty + linkage. Modality rows: counts + `provisional_sparse`/`observed_confounded`, `effect` always `neutral`; recommendations only with ≥3 observations per cell and non-causal wording. Consumers audited: the only consumer is the `/outcome` response; nothing persists or acts on `criteriaMet` | Q07 (2), Q08 (2), Q09 (2); journey matrix | Retrieval evidence producer (§7) |
| PF06 | Close blocks richer outcome; plan races | **Implemented, local-tested against Postgres** | Migration 0321: one canonical root per session (index + `duplicate_root` history), outcome `completeness`/`summary_revision`/`prior_documents`, `tutor_outcome_receipt_claims`. Root insert arbitrates on the index (loser adopts winner). Replan: CAS supersede of the **active** base in the same transaction as the new version + audit; request digest (same key, different content → 409); `requestedBy` from the verified caller. Close writes `provisional`; `/outcome` finalizes by CAS enrichment (history kept, review anchor kept); retries replay; finalized + new evidence → 409 | Q10 (4), Q11 (2), Q12 (1), Q05 (1) in `pf-evidence-lifecycle.db.test.ts` (real Postgres, mounted routes); stable over 5 runs | Staging/operational not run |
| PF07 | Mobile release failed | **Not in this owner's scope** | — | — | Release owner (V2), PR #244 |
| PF08 | Phone/tablet design | **Not in this owner's scope** | Backend contracts in §3 are the API side of the design/API matrix | — | Frontend owner (F2/Devin) |

---

## 3. Contracts, fixtures, typed errors and version rules

### 3.1 Version identifiers

| Identifier | Where | Rule |
|---|---|---|
| `adaptive-state-digest/2` | `plan.provenance.adaptiveStateDigestScheme` | Absent ⇒ legacy `adaptive-state-digest/1-toplevel` (attested top-level scalars only). Never recompute or relabel a stored digest |
| `adaptive-state-v2@2` | `adaptiveState.policyId` | Canonical accommodations + individual methods + honest provenance |
| `tutor-access-profile/1` | `adaptiveState.accessProfile.contractVersion` | Additive; absent on pre-PF02 states |
| `tutor-learning-planner@3.0.0` | `plan.provenance.plannerVersion` | Objective-bound selection; plans from `@2.0.0` may contain segments outside the objective (dry-run counts them) |
| `tutor-mastery-summary/2` | `/outcome` → `masterySummary.summaryVersion` | Replaces the 4-field boolean summary; legacy fields kept and derived from criteria |
| migration `0321_tutor_evidence_lifecycle` | `packages/db/drizzle` | Additive; see §5 |

### 3.2 Access profile (in the adaptive state; adult/operator data, never learner copy)

```json
{
  "contractVersion": "tutor-access-profile/1",
  "accommodations": [{ "code": "read_aloud", "label": "Read aloud", "required": true }],
  "responseMethodsSource": "individual",
  "requiredResponseMethods": [],
  "unresolvedFields": [{ "field": "accommodations", "reason": "clinical_text_needs_review", "index": 2 }],
  "conflicts": [{ "kind": "individual_method_outside_level_default", "method": "text" }],
  "fieldStatus": { "prerequisiteGaps": "unmapped", "goalRefs": "unmapped", "accommodations": "present", "skillMastery": "present" }
}
```

### 3.3 Routes (`tutor-svc`)

ID ownership: `sessionId`, `planId`, `segmentId`, `outcomeRecordId` are
server-minted. `requestId` (replan) is the **client's** idempotency key
(`[A-Za-z0-9._-]{1,128}`). Receipt ids are server-minted and returned to the
client by `POST /api/tutor/surface-submit` (`receiptId`) and the lesson-shell
answer route (`receiptId` = the verdict event id).

**`POST /api/tutor/agent/session/:id/plan`** — `{ gradeBand?, contentPackId?, objectiveSkillIds? }`

| Status | Body | Recovery |
|---|---|---|
| 200 | `{ created: true\|false, plan }` (learner callers get the learner-safe view) | — |
| 409 | `{ code: "CONTENT_UNAVAILABLE" }` | no reviewed pack for the band |
| 409 | `{ code: "band_not_authored" \| "band_not_declared" }` | honest coverage refusal |
| 422 | `{ code: "no_usable_content", error }` — every candidate pack listed with what it lacks | content task; the session continues on deterministic tutoring |

**`POST /api/tutor/agent/session/:id/replan`** — `{ targetSegmentId, reason, basePlanVersion, requestId?, misconceptionId? }` (`requestedBy` in the body is ignored for identity; a **named service** may label its component: `turn_agent` / `deterministic_engine` / `outcome_updater`)

```json
{ "revision": {
    "requestId": "help-1", "planId": "…", "newPlanVersion": 2, "disposition": "inserted",
    "newSegments": [{ "segmentId": "seg-2-concept-r2", "phase": "concept", "skillId": "ccss-ela.K.RF.2",
      "objectiveRole": "target", "representation": "pictorial", "representationSource": "activity_metadata",
      "activityRefs": ["sage-k-inst-02"], "responseMethodOptions": ["selection", "pointing"],
      "supports": ["accommodation:read_aloud"], "evidenceChannel": "supported" }],
    "cursorSegmentId": "seg-2-concept-r2", "requestedBy": "learner",
    "requestDigest": "…64 hex…", "changes": ["activity", "representation"] } }
```

| Status | Code | Meaning / recovery |
|---|---|---|
| 200 | `replayed: true` | same `requestId` + same content already committed |
| 200 | `revision.disposition: "refused"` + `currentPlanVersion` | stale base / unknown segment / no eligible material — re-read; nothing written |
| 400 | `invalid_request_id` | malformed key |
| 409 | `plan_version_conflict` (`retryable`, `currentPlanVersion`) | a concurrent revision won — re-read, never overwrite |
| 409 | `idempotency_key_conflict` | same `requestId`, different request |
| 409 | `pinned_content_unavailable` + `recovery: { action: "compose_new_plan" }` | the pinned pack version is gone; nothing substituted |

**`POST /api/tutor/agent/session/:id/outcome`** (adult or service callers; learners → 403) — `{ observations: [{ segmentId, receipt }], adultObservations?, misconceptions?, supportsUsed? }`

```json
{ "created": false, "enriched": true, "completeness": "final", "outcomeRecordId": "…",
  "unverifiedObservations": [{ "segmentId": "seg-6-independent_practice", "reasons": ["legacy_receipt_without_segment", "receipt_without_activity", "receipt_without_content_version"] }],
  "masterySummary": { "summaryVersion": "tutor-mastery-summary/2", "criteriaMet": false, "progress": "supported_progress",
    "skills": [{ "skillId": "…", "criteria": {
      "independentSuccesses": { "status": "unavailable", "required": 2, "observed": 0, "reason": "support_use_unrecorded" },
      "representations": { "status": "pending", "required": 2, "observed": 0, "reason": "no_independent_evidence_yet" },
      "transfer": { "status": "pending", "required": 1, "observed": 0, "reason": "no_transfer_evidence_yet" },
      "explanation": { "status": "pending", "required": 1, "observed": 0, "reason": "no_scored_explanation_evidence_yet" },
      "retrieval": { "status": "pending", "required": 1, "observed": 0, "reason": "scheduled_review_not_yet_due" } },
      "performance": { "immediateIndependent": 0, "supported": 1, "transfer": 0, "retained": 0 } }],
    "excludedEvidence": [{ "evidenceId": "…", "reason": "unverified_link:legacy_receipt_without_segment+receipt_without_activity+receipt_without_content_version" }],
    "modalityObservations": [{ "representation": "pictorial", "responseMethod": "selection", "correct": 1, "total": 1, "qualifier": "provisional_sparse" }],
    "independentSuccesses": 0, "representationsDemonstrated": 0, "transferDemonstrated": false },
  "nextReviewAt": "2026-10-21T17:00:00.000Z" }
```

| Status | Code | Meaning |
|---|---|---|
| 200 | `created: true` | first (final) record |
| 200 | `enriched: true` | the close-time provisional record was finalized in place (history in `prior_documents`, review anchor kept) |
| 200 | `replayed: true` | identical evidence set already final |
| 403 | `learner_caller_forbidden`, `adult_observation_requires_adult` | unchanged |
| 422 | `client_scored_observation_rejected`, `duplicate_receipt_reference` | unchanged |
| 422 | `unverified_observation` (`bindingCode: receipt_not_found`) | no receipt for this learner/session |
| 422 | `receipt_segment_unknown` | segment not in the current plan |
| 422 | `receipt_lesson_run_mismatch` | event from a lesson run this agent session was not opened for |
| 422 | `receipt_predates_session` | event older than the agent session |
| 422 | `receipt_stage_mismatch` | step stage ≠ segment stage |
| 422 | `receipt_step_unknown` | step not in the served lesson |
| 422 | `receipt_bridge_for_target` | a bridge step nominated for target evidence |
| 422 | `receipt_segment_mismatch` | receipt recorded a different segment |
| 422 | `receipt_activity_not_in_segment` | served activity is not one the segment serves |
| 422 | `receipt_content_version_mismatch` | receipt scored a different pack version than the plan pinned |
| 409 | `receipt_already_consumed` (`receiptKey`) | the receipt already backs another outcome record |
| 409 | `outcome_already_final` | new evidence after finalization → correction review |
| 409 | `outcome_conflict` (`retryable`) | three consecutive concurrent changes; retry |

**`POST /api/tutor/agent/session/:id/close`** — unchanged response; the outcome
record it writes is now `completeness: "provisional"` and proves no criterion.

---

## 4. Qualification status

| Item | Implemented | Local tests | CI | Staging | Native device | Operational |
|---|---|---|---|---|---|---|
| PF01 digest | yes | pass | not run | not run | n/a | not run |
| PF02 profile semantics | yes | pass | not run | not run | n/a (F2) | not run |
| PF03 objective-bound planning/replan | yes | pass | not run | not run | n/a (F2) | not run |
| PF04 receipt binding | yes | pass (incl. real Postgres) | not run | not run | n/a | not run |
| PF05 criteria summary | yes | pass | not run | not run | F2 must render statuses verbatim | not run |
| PF06 lifecycle | yes | pass (real Postgres, concurrency) | not run | not run | n/a | not run |
| Migration 0321 | yes | applied + down/up round-trip on local Postgres | not run | not run | n/a | not run |
| PF07 / PF08 | no (other owners) | — | — | — | — | — |

---

## 5. Commands and results (this container, 2026-10-19)

| Command | Result |
|---|---|
| `cd packages/aivo-intelligence-contracts && npx vitest run` | 27 files, **960/960** pass |
| `cd packages/aivo-intelligence-contracts && npx tsc --noEmit` ; `cd packages/db && npx tsc --noEmit` ; `cd services/tutor-svc && npx tsc --noEmit -p .` | clean |
| `cd packages/db && DATABASE_URL=… pnpm run db:migrate` | 0321 applied |
| `psql … -f drizzle/down/0321_….down.sql && psql … -f drizzle/0321_….sql` | round-trip OK |
| `cd packages/db && npx tsx scripts/check-schema-drift.ts` | OK (732 tables) |
| `cd packages/db && node scripts/generate-down-migrations.mjs --check` | OK (339 down files) |
| `node scripts/check-adaptive-no-bypass.mjs` | passed |
| `cd services/tutor-svc && DATABASE_URL=… npx tsx --test tests/*.test.ts` | **1100/1100** pass, 0 skipped (baseline before this change: 1061/1061) |
| `cd services/tutor-svc && DATABASE_URL=… npx tsx --test tests/pf-evidence-lifecycle.db.test.ts` (×5) | 9/9 each run |
| `cd services/learning-svc && DATABASE_URL=… npx tsx --test tests/*.test.ts src/routes/__tests__/*.test.ts evals/__tests__/*.test.ts` | **712/712** (shares the changed `@aivo/db` schema; includes agentic discovery) |
| `cd packages/lesson-shell && npx vitest run` | **387/387** |
| `cd apps/web && npx vitest run src/server/__tests__/ src/server/services/lesson-shell/` ; `npx tsc --noEmit -p .` | 1380 passed, 6 skipped (pre-existing DB-gated); tsc clean; includes the new mirror test (5/5) |
| `cd services/tutor-svc && npx tsx scripts/objective-coverage-ledger.ts` | regenerates the ledger |
| `cd services/tutor-svc && DATABASE_URL=… npx tsx scripts/pf-historical-impact.ts` | read-only dry run (synthetic test DB only) |

---

## 6. Migration, compatibility and rollback

**Up (additive).** Marks pre-existing duplicate v1 roots per session as
`duplicate_root` (kept as history; the earliest stays canonical) before
creating the partial unique index; adds outcome columns with defaults that
describe existing rows truthfully (`final`, revision 1, no prior documents);
creates `tutor_outcome_receipt_claims`; adds nullable activity/pack columns.
No existing document is rewritten.

**Compatibility.** Legacy plans stay readable (`loadLatestPlanRow` follows the
canonical root lineage); legacy digests are labelled legacy, not re-attested;
legacy final outcome records replay idempotently when a request cites the same
receipt ids they recorded; legacy receipts resolve as unverified evidence;
legacy transfer rows no longer satisfy `transferSatisfiesMastery` (they carry
no novelty evidence) — the stored rows are unchanged.

**Rollback.** Preferred: redeploy the previous tutor-svc image and keep 0321
(old code ignores the new columns; the root index turns a duplicate-root race
into an error instead of a silent second root). Full rollback: run
`0321_tutor_evidence_lifecycle.down.sql`; `src/migrate-down.ts` first exports
the destructive selections registered in `drizzle/down/destructive-exports.json`
(claims, enrichment history, activity/pack identity). `duplicate_root` marks
stay (they were never canonical).

**Rollout proposal (not executed).** 1) apply 0321 in staging; run
`pf-historical-impact.ts`; 2) deploy tutor-svc to staging; run the DB suite and
the journey matrix there; watch `422 receipt_*`, `409 receipt_already_consumed`,
`409 outcome_conflict` and plan-at-open `no_usable_content` rates (expected to
rise for Nova/Chrono/Lingua — that is the honest gap, not a regression);
3) production only under the established deployment authority.

---

## 7. Historical impact (dry run) and remaining blockers

`scripts/pf-historical-impact.ts` reports (read-only) legacy-digest plans,
plans with segments outside their objective, duplicate roots, outcome records
whose evidence links/novelty are unknown, causal modality labels, and receipts
without segment/activity/version — with known vs unknown lineage. It was run
only against the local synthetic test database; **staging/production counts
were not measured** (no access). Canonical mastery is not affected: tutor
outcome records never wrote mastery, and the old `criteriaMet` was only
returned in an HTTP response with no in-repo consumer. If an owner finds
historical summaries were relied on, scope a learning-svc correction incident
(F1) from the dry-run counts; do not rewrite outcome documents in place.

| Blocker | Effect today | Owner |
|---|---|---|
| Reviewed mapping lesson-shell skill codes (e.g. `GEO.3.W1`) → skill-graph ids | lesson-shell evidence is recorded but `unverified` for skill criteria | curriculum + learning-svc |
| Per-submission support telemetry on the surface path | surface evidence cannot satisfy the independent criterion (`support_use_unrecorded`) | tutor-svc + frontend (F2) |
| Delayed-retrieval evidence producer for scheduled reviews | `retrieval` stays `pending` (correct), `criteriaMet` cannot become true from live traffic yet | tutor-svc scheduler |
| Objective-bound content for Nova, Chrono, Lingua and most high-support levels | no agent plan is bound; sessions run on deterministic tutoring | content owners — see the ledger |
| Deterministic fallback (`planSession` in the surface/session routes) is not objective-bound | Q13 fallback parity is **not** closed for that path | tutor-svc deterministic engine |
| learning-svc prepare never returned `agentic.sessionRoute`; only the web-local mirror did | **fixed here on the owner's instruction**: prepare now advertises tutor-svc's availability decision on fresh/resumed/replayed lessons, and the agent plan binds to the lesson run's objective; activating it in an environment still needs `TUTOR_AGENTIC_MODE` (currently OFF, certification-held) with a sealed live-model scorecard for the deployed image and per-tutor `AGENT_ENABLED_TUTORS` | release owner (activation) |
| Web-local prepare mirror stripped assignment/intake/holiday/concept fields | **fixed here** — refused as recoverable `tutor_unavailable` (`entry_requires_learning_service`); test `apps/web/src/server/__tests__/q13-mirror-pinned-entry.test.ts` | — |
| Interest-tagged reviewed content | no plan claims an interest example | content owners |
| Exposure history comes from tutor outcome records only (not lesson-shell exposure) | novelty can be under-detected for activities seen only in lesson-shell runs | tutor-svc + learning-svc |
| CI, staging, native-device and operational verification | not run | release owner |
| PF07, PF08 | out of this scope | release (V2), frontend (F2) |
