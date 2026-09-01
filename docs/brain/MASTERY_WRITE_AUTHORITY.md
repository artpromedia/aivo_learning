# Canonical Brain / Mastery Write Authority

- **Mission:** CC-08 (AIVO RunPod Adaptive Model Red-Team Prompt Pack, 2026-09-01)
- **Base commit:** `1118c73a3d206b7e4e6f977187fa5679efc1ab5e`
- **Closes:** `P1-COMPETING-MASTERY-WRITERS`, `P1-LEARNING-COMPLETE-CLIENT-MASTERY` (ledger status is
  updated by the ledger owners; see the evidence bundle under
  `docs/aivo-model-program/evidence/cc-08/`).
- **Enforced by:** `scripts/check-mastery-write-authority.mjs` (structural gate, `--self-test`
  mutation-proof), `scripts/reconcile-mastery-authority.mjs` (dry-run reconciliation), and the
  service suites named in §7.

## 1. The ownership decision (unchanged — this document restates what the repo already decided)

| Field / store | Canonical owner | Everyone else |
|---|---|---|
| Per-skill mastery — `learner_skill_mastery` (+ append-only `mastery_observations`) | **mastery-svc** (BKT / DKT) | submits OBSERVATIONS; never writes |
| Brain state — `brain_states` (profiles, `scaffold_levels`, `active_accommodations`, `approval_status`, alignment, memory, …) | **brain-svc** | sends typed COMMANDS to the brain inbox; never writes |
| `brain_states.mastery_levels` | **projection** — content authority mastery-svc (canonical subject mean); interim source the owner-adjudicated session fold | read only |
| `gradebook_entries` | **projection** derived by learning-svc / tutor-svc from server-side evidence | teacher reporting read; only service identities may write |
| `web_skill_masteries` / `web_mastery_maps` | **projection** derived by learning-svc from server-derived movements | web selection/path reads |
| `lesson_sessions.mastery_after` | **evidence snapshot** written by learning-svc from its own derivation | replay source for projections |

Models propose; owning deterministic/human-governed services adjudicate and write official state.
Nothing here changes that: brain-svc and mastery-svc are the only writers of their canonical
fields, and every other party — including the web and mobile clients — proposes evidence.

## 2. The three writes that were competing, and where they went

| Before (base SHA) | After |
|---|---|
| `services/learning-svc/src/services/completion-rollup.ts:239` `db.update(brainStates).set({masteryLevels})` — session accuracy EWMA folded straight into brain-svc's row | `proposeSessionMasteryToBrainState` computes the same pure fold as a **proposal** and enqueues `brain.mastery_projection.fold` (evidence: subject, correct/attempted, topic, proposedSubjectAfter) through the transactional outbox |
| `services/learning-svc/src/routes/lesson-shell.ts:2303` `db.update(brainStates).set({scaffoldLevels})` — scaffold ladder folded straight into brain-svc's row | `enqueueScaffoldEvidenceCommand` sends `brain.scaffold.apply_evidence` (per-skill attempted/correct/supports, difficulty band, proposedNext); `scaffold_end` on the plan row records the proposed rung |
| `services/recommendation-svc/src/services/apply-persistence.ts:568` `tx.update(brainStates)` — human-approved effect applied to brain-svc's row | `enqueueOwnerCommand` sends `brain.recommendation_effect.apply` in the **same transaction** as the governed-profile revision, carrying **DELTAS** (`effects[]`: `list_add` / `list_remove` / `merge` / `mastery_nudge`) — never a full-column value computed from the row this transaction read. brain-svc folds each delta onto the row it locks (two approvals against the same stale row both survive), bounds the nudge (±0.1, fraction scale) and applies it in the stored leaf's scale (pct / fraction / nested map). Delivered by recommendation-svc's drain worker (`brain-command-delivery.ts`); the receipt's `details.brainEffect` is `pending` until the owner answers, then `applied`, or `refused` (+ dead-letter) on a 422 |
| `POST /api/learning/sessions/:id/complete` accepted client `masteryUpdates` and persisted them to `lesson_sessions.mastery_after`, `gradebook_entries`, `web_skill_masteries` and the recommendation signals; client-claimed correctness (`correctAnswers/attemptedAnswers`, advisory `correct` flags) drove the mastery fold | Any client-mastery key → **400 `CLIENT_MASTERY_REJECTED`** before the session is read. Mastery is derived ONLY from items the server re-graded against the answer keys it served (`source: server_verified`); a legacy count-only body or a v2 body with only unverifiable items completes for XP/quality with **no** fold, **no** `mastery_after` movement, **no** gradebook / web-store write and **no** recommendation/BKT signal. `AIVO_LEGACY_COMPLETION_COUNTS=deny` refuses the legacy body outright |
| `POST /api/learning/gradebook/update` accepted `masteryScore` from any authenticated caller | Service identity (`x-internal-service` + `x-service-token` matching the **shared** `@aivo/security` secret — `matchesInternalServiceToken`, fails closed in production when unconfigured) required; a learner/adult token → **403 `CLIENT_MASTERY_REJECTED`** |

## 3. Owner inboxes (migration `0252_mastery_write_authority`)

### brain-svc — `POST /api/brain/inbox/commands` (`brain_state_commands`)

- **Vocabulary (closed):** `brain.scaffold.apply_evidence`, `brain.mastery_projection.fold`,
  `brain.recommendation_effect.apply`. Anything else → `rejected/UNKNOWN_COMMAND_TYPE`.
- **Identity:** service callers only (`UNAUTHORIZED_SOURCE` for any JWT). The learner, a parent, a
  teacher — or a client that knows the command shape — cannot command the inbox.
- **Idempotency:** unique `idempotency_key`; a redelivery answers `duplicate` with the stored verdict
  and applies nothing. Keys: `brain-cmd:scaffold:<sessionId>`,
  `brain-cmd:mastery-fold:<sessionId>:<subject>`, `brain-cmd:recommendation-effect:<recommendationId>`.
- **Tenant revalidation:** the command's tenant must equal the brain row's tenant (`CROSS_TENANT_ID`).
- **Monotonic version:** `brain_states.state_seq` (bigint, default 0) increments on every applied
  command; the command records `applied_state_seq`. Producers may pin `expectedStateSeq`
  (`STALE_STATE_SEQ` on mismatch). learning-svc and recommendation-svc do **not** pin (the
  governed-profile version is recommendation-svc's currency guard; folds may legitimately race).
- **Replay / convergence:** evidence folds are replayed from an anchored ledger sorted by
  `observed_at` (then `received_at`) — duplicate and out-of-order deliveries converge to the same
  state (`test_inbox_adjudication.py::test_replay_converges_for_every_delivery_order`,
  `test_inbox_realdb.py::test_out_of_order_scaffold_evidence_converges_to_observed_order`). Every
  applied command stores `baseline`, `before`, `after`, `anchorId`, `replayed`, `outOfOrder`; the
  projection is reproducible from the ledger alone. An owner-side edit between commands (parent
  amendment, master upgrade, canonical sync) re-anchors the window so replay never clobbers it.
- **Precedence:** when mastery-svc holds canonical `learner_skill_mastery` rows for the subject the
  session fold is `superseded` and the projection is set to the canonical mean.
- **Evidence provenance (closed):** `brain.mastery_projection.fold` is applied only when `source ∈
  {server_verified, lesson_shell}` (`MASTERY_FOLD_SOURCES`). `body`, `client_reported`,
  `beat_progress`, a missing source — anything a client claimed — is `INVALID_PAYLOAD`
  (`test_client_claimed_fold_source_is_refused_by_the_owner`), independently of the producer's own
  refusal (`brain-command-emitter.ts` → `refusedReason: client_claimed_source`).
- **Recommendation effects are DELTAS:** `brain.recommendation_effect.apply` carries `effects[]` —
  `list_add` / `list_remove` (`activeAccommodations`, or a list inside a profile object via `path`),
  `merge` (recursive object merge on `functioningLevelProfile` / `sensoryProfile` /
  `curriculumAlignment`), `mastery_nudge` (`subjectKey`, `delta`, only via `mastery_adjustment`,
  |delta| ≤ 0.1). The owner folds them onto the row **as it is** under `FOR UPDATE`
  (`apply_recommendation_effects`); a full-column `patch` is refused outright. A nudge is applied in
  the stored leaf's own scale (`nudge_mastery_leaf`: (0,1] fraction → ±delta, pct → ±delta×100,
  nested topic maps per leaf, unknown subject from the 50 pct midpoint) — the row
  `{"math": 55.0, "ela": {"Reading": 62.5}}` that the old shape could not nudge now lands
  (`test_mastery_nudge_lands_in_the_rows_scale_on_pct_and_nested_rows`), and two accommodation adds
  approved against the same stale row both survive
  (`test_two_effects_approved_before_either_is_delivered_both_land`).
- **Proposal mismatch:** the owner recomputes with the same pure fold (ports of
  `scaffold-fading.ts` / `completion-rollup.ts`); a differing proposal is recorded
  (`proposalMismatch`) and the owner's computation wins.

### mastery-svc — `POST /api/mastery/observations/intake` (`mastery_observation_intake`)

- **Contract:** `LessonCompletionObservation` v2 (`@aivo/aivo-intelligence-contracts`).
  Batch idempotency key `observation_id = <sessionId>:<attemptId>`; `evidence_hash` binds the body.
- **Refusals (closed):** `CLIENT_MASTERY_REJECTED` (any mastery key, checked first),
  `OBSERVATION_CONTRACT_VERSION_UNSUPPORTED`, `ATTEMPT_ID_MISSING`, `CONTENT_VERSION_MISSING`,
  `STALE_SKILL_GRAPH_VERSION` (catalogue digest pin), `UNKNOWN_ITEM`, `UNKNOWN_SKILL`
  (registry, enforce mode), `IMPOSSIBLE_TIMING`, `DUPLICATE_OBSERVATION`,
  `EVIDENCE_HASH_MISMATCH` (tamper, including a replay of an accepted attempt with a different
  body), `CROSS_TENANT_ID`, `OBSERVATION_LIMIT_EXCEEDED`.
- **Apply path:** accepted server-verifiable items go through the SAME `mastery_store.observe`
  (BKT/DKT) as every other graded answer, idempotent per item `event_id`
  (`<observation_id>:item:<itemId>:<capturedAt>`); unverifiable items are recorded in the ledger
  and never move the posterior. Duplicate deliveries in any order leave one observation per item
  (`test_observation_intake.py::test_item_level_idempotency_converges_across_delivery_orders`).

## 4. The completion contract — clients submit observations, not mastery

`POST /api/learning/sessions/:id/complete` accepts, additively:

- the legacy count-only body (`beatsCompleted`, `beatsTotal`, `correctAnswers`, `attemptedAnswers`,
  `xpEarned`, …) — still accepted, still cannot carry mastery;
- the versioned v2 body (`contractVersion: "2"`): `attemptId`, `sessionId`, `contentVersion`
  (server-issued `cv1:<sha256>` of the served beats, echoed by the client), `curriculumVersionId`,
  `skillGraphVersion`, `timings {startedAt, completedAt, activeMs}`, `observations[]`
  (`itemId`, `skillId?`, `responseKind`, `responseKey` — answer identity only, never prose —
  `correct?` advisory, `responseMs`, `capturedAt`, `supported?`, `hintsUsed?`) and `evidenceHash`
  (SHA-256 of the canonical key-sorted, observation-sorted body — computed by a pure,
  platform-neutral implementation shared by web and mobile).

learning-svc adjudicates against the session it served (`mastery-observation-contract.ts`):
client-mastery keys (400), contract shape, `CROSS_TENANT_ID` (learner/tenant/session echoes),
replay (byte-identical accepted attempt → idempotent 200 `replay: true`; same attempt + different
body → 409 `EVIDENCE_HASH_MISMATCH`; new attempt on a completed session → 409
`DUPLICATE_COMPLETION`), `STALE_CONTENT_VERSION`, `STALE_CURRICULUM_VERSION`, timings
(session-clock referenced; `IMPOSSIBLE_TIMING`), `UNKNOWN_ITEM`, `UNKNOWN_SKILL`,
`DUPLICATE_OBSERVATION`. Grading is **recomputed** against the served answer keys
(`surface.choices[].correct` / `surface.correctAnswer`); the client's `correct` is advisory and
disagreements are counted.

**Mastery evidence is server-graded only.** The mastery fold (and with it `lesson_sessions.mastery_after`,
the gradebook, the web mastery store and the recommendation/BKT signals) is derived **exclusively**
from `verdict.verified` — items the server could grade — with `source: server_verified`
(`SessionCorrectness`, a type distinct from the XP-only `EngagementCounts`). What a client claims —
the legacy `correctAnswers/attemptedAnswers` counts, an advisory `correct` on an item without an
answer key (`verdict.reported`), the beat-progress telemetry cursor — feeds XP and completion quality
only. When nothing is server-verifiable the session completes with **no** mastery movement
(`learning.mastery_not_derived`; receipt `observation.masteryDerived: false`) — never invented, never
escalated (`sessions.client-mastery.test.ts` MALICIOUS CLIENT cases: legacy `100/100` and an
unverifiable `correct: true` produce no fold command, no projection write, no signal; a gradable item
the client calls right but the key calls wrong folds as 0/1). The emitter and brain-svc refuse any
other fold source (`MASTERY_EVIDENCE_SOURCES` / `MASTERY_FOLD_SOURCES`). The legacy count-only body
is DEPRECATED: it is logged (`learning.legacy_completion_body`) and `AIVO_LEGACY_COMPLETION_COUNTS=deny`
refuses it with 400 `OBSERVATION_CONTRACT_VERSION_UNSUPPORTED` before any read. The validated batch
(server verdicts only) is forwarded to mastery-svc's intake through the outbox (flag
`AIVO_MASTERY_MODEL_ENABLED`).

The web stage runtime (`apps/web/src/lib/tutor-stage/completionObservation.ts` +
`useBeatRunner.ts`) builds the payload from the beats it captured and — with an observation present —
sends **no** `correctAnswers/attemptedAnswers` at all (`buildCompletionRequestBody` strips them; only a
session started before the contract, which has no server-issued `contentVersion`, still sends the
deprecated counts). There is no field on the call by which it could name a mastery value. **Mobile**
does not use the stage runtime: `TutorStage.tsx` completes through the server-graded lesson-shell path
(`useLessonSession` → `completeLessonShellSession`, an empty body — every step was graded by the shell's
`answer` route), so the v2 stage contract is NOT_APPLICABLE to mobile today
(`apps/mobile/src/__tests__/completion-observation-contract.test.ts` pins that path).

## 5. Projections — reproducible, never authority

| Projection | Reproduced from | Precedence when it disagrees with canonical |
|---|---|---|
| `brain_states.mastery_levels[subject]` | mastery-svc canonical mean; else replay of applied `brain.mastery_projection.fold` commands from the anchored baseline | canonical mean wins (`superseded`) |
| `brain_states.scaffold_levels` | replay of applied `brain.scaffold.apply_evidence` commands | owner-side edit re-anchors; the ledger records it |
| `gradebook_entries` | `lesson_sessions.mastery_after` (server-derived per session) | reporting only; never read as mastery truth |
| `web_skill_masteries` | same session movements folded with the web EWMA | selection heuristics only |

`scripts/reconcile-mastery-authority.mjs` (read-only session, `default_transaction_read_only=on`)
reports every divergence with an explanation: canonical-vs-projection gaps (explained while an owner
command/observation batch is in flight), owner edits since the last command (explained), gradebook
vs web-store (explained: two folds of the same evidence), dead-lettered owner traffic (unexplained),
rejected commands/batches by reason code.

## 6. Classified writer inventory and the ratchet

The machine-readable inventory of every writer to `brain_states`, `learner_skill_mastery`,
`gradebook_entries`, `web_skill_masteries` and related projections — writer, trigger, fields, owner,
precedence, idempotency, purpose, classification ∈ {canonical_owner, read_projection, cache,
migration_backfill, competing_authority, NEEDS_HUMAN_DECISION} — is
`docs/aivo-model-program/evidence/cc-08/write-authority-inventory.json`.

Writers outside CC-08's remit that still compete (family-svc brain-approval / recommendation-effects,
assessment-svc curriculum-alignment and baseline anchor rows, the apps/web local-mirror writers owned
by CC-06, tutor-svc session completion reading client `masteryUpdates`, family-svc parent mastery
amendments) are carried by the gate as a **ratchet baseline**: each is a HOLD with an id, owner and
remediation, must still exist exactly where recorded (remove the entry when remediated), and no new
competing writer may appear. `--strict` fails on the baseline — the target state.

## 7. Proof

- Contracts: `packages/aivo-intelligence-contracts/src/mastery-observation.test.ts` (FIPS vectors,
  canonical hash, strict schema refuses every forbidden key, tamper, replay, timings).
- brain-svc: `tests/test_inbox_adjudication.py` (pure folds = TS ports, closed vocabulary, bounded
  nudge, replay convergence over all permutations), `tests/test_inbox_realdb.py` (duplicate,
  monotonic `state_seq`, stale pin, cross-tenant, malicious effect, out-of-order convergence,
  canonical precedence) — real Postgres.
- mastery-svc: `tests/test_observation_intake.py` (forbidden keys, frozen canonical digest = TS
  fixture, every closed refusal, tamper vs replay, cross-tenant, stale catalogue, unknown skill,
  item-level idempotency across delivery orders).
- learning-svc: `tests/mastery-observation-contract.test.ts` (malicious-client suite),
  `tests/brain-command-emitter.test.ts` (client-claimed sources refused, vocabulary pinned),
  `tests/completion-rollup.test.ts` (`proposeSessionMasteryToBrainState` refuses non-server sources),
  `src/routes/__tests__/sessions.client-mastery.test.ts` (400/403 refusals before any read; MALICIOUS
  CLIENT: legacy 100/100 and unverifiable `correct:true` → no fold / no projection write / no signal;
  server verdict wins; `AIVO_LEGACY_COMPLETION_COUNTS=deny`),
  `tests/authored-variant-gate.test.ts` (real DB: ladder untouched, command enqueued, scaffold_end).
- brain-svc (owner side of the same vectors): `test_mastery_fold_accepts_only_server_verifiable_evidence_sources`,
  `test_client_claimed_fold_source_is_refused_by_the_owner` (real DB),
  `test_recommendation_effects_vocabulary_is_closed_and_mastery_nudge_is_bounded`,
  `test_two_effects_approved_against_the_same_stale_row_both_land`,
  `test_mastery_nudge_applies_in_the_stored_leafs_scale`, and the real-DB twins.
- recommendation-svc: `src/__tests__/apply-persistence.test.ts` (real DB: delta command in the same
  transaction, brain row untouched, two approvals → two independent deltas, receipt `pending`),
  `src/__tests__/brain-command-delivery.test.ts` (stubbed owner responses against a real
  `profile_recommendations_v2` row: 200 → `applied`, 422 → `refused` + dead-letter + error log,
  503 → retryable, URL unset → retryable).
- apps/web: `completionObservation.test.ts` (incl. "no client counts next to an observation");
  apps/mobile: `completion-observation-contract.test.ts` (lesson-shell path, empty completion body).
- Gates: `node scripts/check-mastery-write-authority.mjs [--self-test|--strict]`,
  `node --test scripts/__tests__/check-mastery-write-authority.test.mjs`,
  `AIVO_CC08_RECONCILE_DATABASE_URL=… node --test scripts/__tests__/reconcile-mastery-authority.test.mjs`.

## 8. Operator notes

- Migration `0252_mastery_write_authority` is additive; the hand-written down migration drops the
  two inboxes and `brain_states.state_seq` and touches no learner row.
- Producers need `BRAIN_SVC_URL` (learning-svc drain worker; recommendation-svc drain worker) —
  the same variable the web configmap already ships. Without it recommendation-svc's brain commands
  stay `pending` (retryable, visible in `/internal/outbox-backlog`), never lost.
- The mastery-svc observation hop remains behind `AIVO_MASTERY_MODEL_ENABLED` (existing rollout
  flag). With it OFF, canonical per-skill mastery does not move; projections still move from
  server-derived evidence, and the reconciliation report makes the gap visible.
- `AIVO_LEGACY_COMPLETION_COUNTS` (learning-svc): unset/`allow` accepts the deprecated count-only
  completion body for XP/quality (never mastery) and logs `learning.legacy_completion_body`; `deny`
  refuses it (400 `OBSERVATION_CONTRACT_VERSION_UNSUPPORTED`). Set `deny` once every stage client
  submits the v2 contract (only pre-contract sessions without a `contentVersion` still send counts).
- An owner refusal of a human-approved effect is visible twice: the recommendation receipt
  (`appliedReceipt.details.brainEffect.status = refused`, with the closed `reasonCode`) and the
  dead-lettered outbox row (`/internal/outbox-backlog`). Replay = fix the cause, flip the row back to
  `pending` (`replayDeadLetters`); the command is idempotent at the owner.
