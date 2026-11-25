# K1–K6 — Kindergarten backend contracts and screen wiring (design, binding for the streams)

Requested by `docs/frontend/k-screens/k-screens-design.md` (the unmounted K screens on the merged
`devin/1794111535-classroom-screen-wiring` branch). This document fixes the contracts the three
implementation streams build against; the "as built" sections are filled in by each stream.

Facts the design is grounded in (verified in the repo on 2026-11-08):

- The live learner stage is `LessonShellClient` + `useLessonSession` (learning-svc lesson shell), not
  the tutor agent plan; **no route serves a plan's activities to a learner today**, and nothing resolves
  `adaptations.variants[level]` into a served step. The K lesson packs (K12-6: 16 generated
  `<subject>-k-lessons-fall-2026` packs, 328 skills) and the hand-authored K packs are planner-bound
  but never delivered. K2 is therefore a new serving path owned by tutor-svc.
- `POST /api/tutor/agent/session/open` is gated by the agentic flag and the eval scorecard. A K lesson is
  deterministic authored content, so K2 opens its own session type (`k_lesson`) and never depends on that gate.
- Adult domain reviews (`GET /api/learning/domain-reviews`, `POST …/:responseId/decide`) are
  learning-svc's, keyed to `domain_items` / `domain_item_responses` / `domain_response_reviews`; the decision
  today is one boolean and the compare-and-set `UPDATE … WHERE status='pending'` already yields exactly one
  winner (409 `review_already_decided`). The rubric lives on `domain_items.rubric` (jsonb).
- PreK observation evidence (`prek_observation_evidence`, B07) validates skills against `k12w5-prek-*`
  graphs only (service catalogue + DB CHECK `chk_prek_observation_graph`), derives per-subject statuses, and
  writes the alignment only for PreK learners.
- `GET /api/baseline/:learnerId/placements` returns `{ learnerId, gradeBand, baselineCompletedAt,
  placements[] }` from `learners.curriculum_alignment`; the PreK interim writes `measured_band_extended:
  "PRE_K"` and `prek_observation_*` keys. A K baseline finalize never clears `measured_band_extended`, so a
  learner who came up from PreK still reads as PreK to `learnerIsPrek` — K1 fixes that.
- Tutor-svc's outcome record keeps `masteryEvidence` in `tutor_outcome_records`; it does not post to
  mastery-svc (only PreK probes to assessment-svc). K4 therefore reads K evidence from tutor-svc's own K
  tables (internal endpoint), never from `learner_skill_mastery`, and never writes mastery.
- Web BFF: generic proxy `apps/web/src/app/api/bff/[svc]/[...path]/route.ts` gated by
  `apps/web/src/lib/services/bff-allowlist.ts`; clients call through `viaService` / `viaServiceWrite`
  (`apps/web/src/lib/api/wire/transport.ts`). Mobile shares the web API client (`@/*` → `apps/web/src`).
- The K component contract is `apps/web/src/components/learner/kindergarten/kModel.ts` (mirrored for
  native; a test enforces identity): `KStep`, `submissionFor`, `KStepResult`, `KResult<T>`, `KOutcome`,
  `KDeliveryState`, `KRubricReviewItem`, `KSubjectProgress`, `KTryAtHomeTask`, `KLadderLevel`.

Streams: **S1 assessment-svc** (K1, K6), **S2 tutor-svc + stage** (K2, K5, the internal progress feed),
**S3 learning-svc + adult surfaces** (K3, K4, teacher and parent mounts). Migration numbers: S1 `0394`,
S2 `0395`; S3 adds no table (if it must, `0396`). Journal `when` = previous + 1.

---

## K2 — K lesson session: steps, answers, completion (tutor-svc, S2)

### Routes (`services/tutor-svc/src/routes/kLessons.ts`, registered in `src/index.ts`)

All routes authenticate like the agent session routes (`loadAuthorizedLearner`: the learner themself,
or an adult / service with access to the learner). Tenant scoping as everywhere else.

`POST /api/tutor/k-lessons/open` — body `{ learnerId, tutorKey }`

1. Resolve the canonical teaching context and planning band exactly as the agent open does
   (`resolveCanonicalTeachingContext` → `selectPlanningBand`). If the band is not `"K"` → `409
   { error: "not_k_band", planningBand, planningBandSource }`. Nothing is created.
2. Negotiate the functioning level (`negotiateFunctioningLevelDetailed`), resolve the delivery level, insert
   a `tutor_sessions` row with `sessionType: "k_lesson"` and the same agent-state fields the agent open
   stores (no `lessonRunId`).
3. Compose and persist the plan with `composeAndPersistPlanForSession(db, request, session, {}, {
   planningBand: "K", planningBandSource })` — the real planner on the real resolver (the hand-authored K
   pack leads, the K lessons pack follows). `not_plannable` / `content_unavailable` → 409 with the planner
   code (same mapping as `POST …/plan`). The plan's objective is the lesson's skill.
4. Return the step projection below plus `{ contract: "k-lesson/1", sessionId, planId, planVersion,
   tutorKey, tutorName, functioningLevel, planningBand: "K", skill: { skillId, title }, firstStepId }`.

`GET /api/tutor/k-lessons/:sessionId/steps` — the same projection (resume). 404 unknown session, 403 not
yours, 409 `session_closed` once completed.

**Step projection** (`KStep` of kModel, server-side `projectKStep`): walk `plan.segments` in order; for each
`activityRef` resolve the activity from the pinned pack (`resolvePinnedContentPackWithCms`, id + version +
digest). One step per (segment, activity):

| KStep field | Source |
|---|---|
| `stepId` | `<segmentId>:<activityId>` |
| `taskId` | `activityId` |
| `taskVersion` | `plan.planVersion` (a replan changes it → stale answers 409) |
| `phase` | `activity.phase` (content-pack phase; the K screens' `KPhase`) |
| `interaction` | `activity.type`, with content-pack `match` → `"drag_drop"` (choices = left items, `bins` = distinct `value`s); `audio`/`video` → `"narration"` |
| `functioningLevel` | the session's negotiated level |
| `prompt`, `supports` | `activity.adaptations.variants[level]` when present, else `activity.prompt` and the pack's `levelAdaptations[level].supports`; `PRE_SYMBOLIC` prompts keep their `Facilitator:` prefix |
| `assets` | `activity.assetRefs` resolved to `{ id, alt, svg }` for `inline_svg` assets whose SHA-256 matches `asset.checksum`; a checksum mismatch drops the asset and is logged (never served) |
| `choices` | `{ id, label }` only — `correct`, `value` and `expectedAnswer` are never serialised |
| `countTargets` | for `NON_VERBAL` / `LOW_VERBAL` on `tap` items with ≥ 2 choices: the choices (touch-to-count overlay) |
| `readAloudSuppressed` | `true` when the activity's tags include `construct:decoding` or the skill's sub-domain is `phonics` / `print-concepts` (letter-sound items) |

The response is checked by a server-side "no key" test (`JSON.stringify(steps)` never matches
`"correct"`, `"value"`, `expectedAnswer`).

`POST /api/tutor/k-lessons/:sessionId/steps/:stepId/answer` — body is `submissionFor()`'s shape:
`{ stepId, taskId, taskVersion, choiceId?, placements?, touchTrace?: [{ targetId, at }] }` (`touchTrace` ≤ 200
entries, `at` relative ms). Rules:

- `taskVersion !== plan.planVersion` or `taskId` not the step's activity → `409 { error: "SURFACE_TASK_CHANGED",
  current: { taskId, taskVersion } }` (the client reloads the steps).
- Scoring is server-side against the pack: `multiple_choice`/`tap` → `choiceId === correct choice id`;
  `drag_drop` (pack `match`) → every left item placed in the bin equal to its `value`; `narration` → no answer
  needed, result `correct`; `voice` with `expectedAnswer` → not used by the K packs (reject 422
  `interaction_unsupported` rather than pretend); `draw` → result `support` (rubric-only, adult reviews).
- `result`: `correct` → `"correct"`. Incorrect on `guided_practice` → `"support"`. Incorrect elsewhere →
  `"incorrect"`. `summative` → the verdict is stored but the client renders "teacher will check" (kModel).
- `nextStepId` is server-decided: the next step in plan order, except an incorrect `guided_practice` /
  `independent_practice` / `formative_check` answer routes to the skill's `reteach` step when one exists and
  has not been served in this session yet; after `reteach` the sequence resumes at the step after the one
  that missed. The last step → `null`.
- Persist one row per attempt in `tutor_k_step_answers` (migration 0401): `id, tenant_id, learner_id,
  session_id, plan_id, plan_version, step_id, activity_id, content_pack_id, content_pack_version, skill_id,
  phase, interaction, attempt_no, result ('correct'|'incorrect'|'support'|'skipped'), supported boolean
  (guided phase, or a reteach already served for the skill in this session), response jsonb ({ choiceId,
  placements, touchTrace }), response_digest sha256, answered_at`. Unique `(session_id, step_id,
  attempt_no)`. `supported` and `result` are server facts; nothing client-declared is scored.
- A `summative` answer also enqueues the K3 intake row on the same transaction (see K3 → "Intake").

`POST /api/tutor/k-lessons/:sessionId/steps/:stepId/skip` — records `result: "skipped"` (voice items with
no capture; counted as unanswered, never incorrect) and returns `{ nextStepId }`.

`POST /api/tutor/k-lessons/:sessionId/complete` — builds the `SegmentObservationInput[]` from the stored
answers (origin `deterministic_scorer`, `receiptId` = answer row id, `isCorrect`, `hintsUsed`/`scaffoldsUsed`
from `supported`, `responseMethod` from the variant's response mode, `linkage: { linkStatus: "verified",
unverifiedReasons: [], supportRecord: "server_recorded", answerExposed: false, receiptKey: "k_step:<answerId>"
}`), then records the outcome exactly as `POST …/outcome` does (`composeOutcomeRecord` final, outcome record +
receipt claims, audit) — factor the existing route body into a shared `recordSessionOutcome(...)` rather than
duplicating it. Closes the session. Returns `{ status: "completed", outcomes: KOutcome[], delivery }` where
`delivery` is `{ state: "none"|"pending"|"retrying"|"dead_letter"|"delivered", rows, delivered, pending,
retrying, deadLetter }` over `adaptive_event_outbox` rows with `aggregateId = sessionId` (same shape as
learning-svc's `outboxDeliveryFreshness`; add `tutorOutboxDeliveryFreshness` in `lib/outbox-drain.ts`).

`GET /api/tutor/k-lessons/:sessionId/receipt` → `{ sessionId, status, outcomes, delivery }` (polled until
`delivered`; `none` means nothing was enqueued, which the K screen shows as saved).

`GET /api/tutor/k-lessons/eligibility?learnerId=&tutorKey=` → `{ eligible: boolean, planningBand,
planningBandSource }` — the stage page's switch (no session is created).

Internal (service token only, consumed by K4): `GET /api/tutor/internal/k-lessons/progress?tenantId=&learnerId=`
→ `{ learnerId, skills: [{ skillId, subject, tutorKey, independentCount, supportedCount, attempts, sessions,
lastAnsweredAt, transferServed }] }` where `independentCount` = correct answers with `supported = false` on
`independent_practice` / `transfer` / `summative` steps, `supportedCount` = correct answers with `supported =
true` or on `guided_practice`. `subject` is the universe subject key of the pack (`math`, `reading`, …).

### Stage mounting (S2)

- Web: `apps/web/src/app/learner/(app)/stage/[tutorId]/page.tsx` asks the eligibility route (server-side
  fetch with the session's token, or a small server component) and renders `KStageClient` (new,
  `apps/web/src/components/learner/kindergarten/KStageClient.tsx`) when `eligible`, else the existing
  `LessonShellClient` unchanged. `KStageClient`: opens the K session, renders `KLessonStep` per step with
  `onSubmit` → answer route (maps 409 `SURFACE_TASK_CHANGED` to `{ ok:false, status:409, error }` and reloads
  on `onTaskChanged`), `onSkip` → skip route, `voiceState` from `GET /api/assessment/baseline/access-modes`
  (`modes.find(m => m.mode === "speech").state`), `onSpeak` via the existing read-aloud helper, `inkSurface`
  from the existing ink surface where available; `PRE_SYMBOLIC` steps render `KFacilitatorObservation` with
  `onSave` → K6; at the end calls `complete`, renders `KLessonComplete` with the outcomes and `delivery.state`
  (mapping `none` → `delivered`, `dead_letter` → `retrying` for `KDeliveryState`), and polls the receipt
  until `delivered`.
- Mobile: `apps/mobile/src/screens/TutorStage.tsx` performs the same switch and renders `KStageNative`
  (new, `apps/mobile/src/components/kindergarten/KStageNative.tsx`) with the native components.
- API client: `apps/web/src/lib/api/k-lessons.ts` (shared by mobile through `@/lib/api`), BFF allowlist
  entries under `tutor:` for every K route above (plus `MANUAL_REVIEW` entries for parameterised paths).

## K3 — rubric review of K summatives (learning-svc, S3)

### Intake (from tutor-svc's outbox, service token)

`POST /api/learning/internal/k-summative-reviews` — body
```
{ tenantId, learnerId, sessionId, stepId, taskId, taskVersion, contentPackId, contentPackVersion,
  skillId, subject, title, prompt,
  response: { choiceId, choiceLabel, placements?, touchTrace? },
  serverVerdict: "correct" | "incorrect",
  rubric: { version: "<packId>@<packVersion>:<activityId>", criteria: [{ id, description, levels: [{ score, label, descriptor }] }] },
  answeredAt, idempotencyKey: "k-summative:<sessionId>:<stepId>:<attemptNo>" }
```
Tutor-svc enqueues it with `enqueueAdaptiveEvent` (`eventType "tutor.k_summative_review"`, `aggregateType
"tutor_session"`, `audience "learning-svc"`, `targetPath` above, `idempotencyKey` above); S2 adds
`LEARNING_SVC_URL` routing to `deliverTutorOutboxRow` (dev default `http://localhost:3005`, learning-svc's
`PORT` default; production fails closed like the other audiences).

learning-svc, in one transaction: upsert a `domain_items` row (`item_key = "k-lesson:<packId>@<packVersion>:<activityId>"`,
`version 1`, `schema "k_summative"`, `construct = skillId`, `payload { title, prompt }`, `answer_key null`,
`scoring_mode "adult_review"`, `rubric` as received, `status "approved"`, `subject`, `grade "K"`, `surface
"k_lesson"`); insert `domain_item_responses` (`session_id = sessionId` — the column is a plain uuid with no FK, and
tutor session ids are uuids), `step_id`, `response = { ...response, serverVerdict,
source: "k_lesson" }`, `result "pending_review"`, `idempotency_key`; insert `domain_response_reviews`
(`status "pending"`, `rubric_version = rubric.version`). A replay (same idempotency key) returns 200 with the
existing ids. Response `{ responseId, reviewId, deduped }`.

### Queue rows

`GET /api/learning/domain-reviews` rows gain, for every row: `kind: "k_summative" | "domain_item"`,
`rubric: { version, criteria } | null` (from `domain_items.rubric`), `title`, `prompt`, `answer` (the
`choiceLabel` for K rows), `touches` (count of `touchTrace`) and `objects` (distinct targets) when a trace
exists, `subject`, `grade`. Existing fields are unchanged. The web client's `DomainReviewQueueItem` is
extended accordingly.

### Decide

`POST /api/learning/domain-reviews/:responseId/decide` accepts, in addition to the legacy body, the K body
`{ criteria: [{ id, score }], decision: "confirm" | "needs_another_look" }`. For a `k_summative` row:

- every rubric criterion must be scored with one of its level scores → else 400 `rubric_incomplete`
  (`missing: [ids]`);
- the skill is `domain_items.construct` (no lesson-shell binding: there is no lesson session); the B04
  compare-and-set applies unchanged; a concurrent second decision → `409 { error: "review_already_decided",
  decidedBy: "<reviewer display name>", decidedAt }` (reviewer name from `users` by `reviewer_id`, falling
  back to the role);
- `confirm` → review `status "confirmed"`, `score = { criteria, decision }`, response `result =
  serverVerdict`, and ONE mastery observation on the existing emitter (`source "adult_review"`, `correct =
  accuracy score is the criterion's top level`, `supported = independence score is below its top level`,
  `event_id "<sessionId>:step:<stepId>:review:<reviewId>"`) — nothing else moves mastery;
- `needs_another_look` → review `status "needs_another_look"`, response `result "recorded"`, no evidence.
  Response `{ ok: true, decision, reviewId, skillId, masteryEnqueued }`.

The legacy body on a `domain_item` row behaves exactly as today.

### Mounts (S3)

- Web `apps/web/src/app/teacher/review-queue/page.tsx`: rows with `kind === "k_summative"` render
  `KRubricReview` (`KRubricReviewItem` from the row: `responseId, learnerName, title, answer, touches,
  objects, criteria`); `onDecide` posts the K body and maps 409 to `{ ok:false, status:409, decidedBy }`.
- Mobile `apps/mobile/src/screens/TeacherHome.tsx`: the first pending `k_summative` row renders
  `KRubricReviewNative` in place of the web hand-off.

## K4 — K progress projection (learning-svc, S3)

`GET /api/learning/learners/:learnerId/k-progress?subject=` (adults with access to the learner; the
learner themself may read) →
```
{ contract: "k-progress/1", learnerId, measuredAt,
  source: { tutorEvidence: "ok" | "unavailable", reviews: "ok" },
  subjects: [{ subject, title, skills: [{ skillId, title, status, independentCount, supportedCount, teacherChecked }] }] }
```
- Counts come from tutor-svc's internal progress feed (K2) via `callInternalService`; when tutor-svc is
  unreachable the response is `source.tutorEvidence: "unavailable"` with `subjects: []` and HTTP 200 (the
  parent screen shows its retry state; nothing is invented).
- `teacherChecked` = a `confirmed` `k_summative` review exists for `(learnerId, skillId)`.
- `status` (never θ, a percentile or a grade equivalent): `not_started` no attempt; `emerging` attempts but
  no independent correct answer; `developing` ≥ 1 independent correct; `secure` ≥ 3 independent correct across
  ≥ 2 sessions **and** `teacherChecked`.
- `title` of a skill from `@aivo/skill-graphs` (`SEED_GRAPHS`); subject titles from the K12-6 subject map.

Mount: web `apps/web/src/app/parent/learners/[learnerId]/page.tsx` (and the progress view) renders
`KParentProgress` when the learner's placement says `measuredBand === "K"` (K1), with `subjects` from K4,
`prek` from `GET /api/assessment/prek/observations` only when `transitionedFromPreK` is set, `tryAtHome` /
`onTryAtHome` from K5. Mobile `apps/mobile/src/screens/LearnerDetail.tsx` mounts `KParentProgressNative`
the same way.

## K5 — try-at-home transfer tasks (tutor-svc, S2)

`GET /api/tutor/k-lessons/learners/:learnerId/try-at-home` (adults with access; LEARNER 403) →
`{ learnerId, tasks: [{ taskId, title, body, skillId, subject, acknowledged: { outcome, at, byRole } | null }] }`
— one task per skill the learner has reached the `transfer` step of in any K session: the pack's transfer
activity (`taskId = "<packId>@<packVersion>:<activityId>"`, `title` = the activity title's setting part,
`body` = the activity prompt).

`POST /api/tutor/k-lessons/learners/:learnerId/try-at-home/ack` body `{ taskId, outcome: "tried" | "not_yet" }`
→ upsert into `tutor_k_try_at_home_acks` (migration 0401: `tenant_id, learner_id, task_id, outcome,
acknowledged_by_user_id, acknowledged_by_role, acknowledged_at`, unique `(tenant_id, learner_id, task_id)`).
Idempotent: the same outcome again → 200 `{ changed: false }`; a different outcome replaces it → 200 `{
changed: true, previous }`. Adult-reported; no outbox row, no mastery write.

## K6 — K facilitator observations (assessment-svc, S1)

Migration `0400_k_facilitator_observations`: `ALTER TABLE prek_observation_evidence ADD COLUMN grade_band
varchar(8) NOT NULL DEFAULT 'PRE_K'`; replace `chk_prek_observation_graph` with `(graph_id LIKE
'k12w5-prek-%' OR graph_id IN (<the K graph ids>))` where the K graph ids are `ccss-math-k, ccss-ela-k,
ccss-writing-k-8, ngss-k2-physical-science, casel-sel-k2, c3-social-studies-k2, csta-coding-k2, k12w1-math-k-8,
k12w1-reading-k-8, k12w1-writing-k-8, k12w1-science-k-8, k12w1-social-studies-k-8, k12w1-sel-k-8,
k12w2-coding-k-8, k12w2-speech-k-8, k12w2-geography-k-8, k12w2-music-k-8, k12w2-physical-education-k-8,
k12w2-world-languages-k-8, k12w2-engineering-k-8, k12w2-executive-function-k-8, k12w2-life-k-8, k12w2-art-k-8`;
widen `chk_prek_observation_source` with `'facilitator_observation'`; add `chk_prek_observation_grade_band
CHECK (grade_band IN ('PRE_K','K'))` and index `(learner_id, grade_band, subject, observed_at)`. Down file
restores the old constraints and drops the column; `destructive-exports.json` entry exports `grade_band`.

Service: the protocol catalogue gains every skill with `gradeBand === "K"` of those graphs, `gradeBand: "K"`,
`subject` = the universe subject key (graph subject → key: math→math, ela→reading, writing→writing,
science→science, social_studies→social-studies, sel→social, coding, speech, geography, music,
pe_health→physical-education, world_languages→world-languages, stem_engineering→engineering,
executive_function→executive-function, life_skills→life, creative_arts→art). PreK protocols are unchanged.
Validation accepts both; rows carry their `grade_band`; statuses are derived **per grade band** (K rows never
mix with PreK rows); **the alignment is never written for K rows** (adult-reported, informational).

Routes (`services/assessment-svc/src/routes/prek-observations.ts`, same authorization as PreK):
`POST /api/assessment/k/observations` (default `source: "facilitator_observation"`; body as the PreK route;
`skillId` must be a K skill, else `observations_invalid` with `unknown_skill`) and `GET
/api/assessment/k/observations?learnerId=` (same summary shape over K rows; `ladder` included). The PreK routes
reject K skill ids as today. The internal intake is unchanged.

BFF allowlist: `GET/POST /api/assessment/k/observations` and `GET/POST /api/assessment/prek/observations`
(missing today). Web client `apps/web/src/lib/api/k-observations.ts`: `recordKObservation`, `getKObservations`,
`getPrekObservations`. The K stage wires `KFacilitatorObservation.onSave(level)` → one observation
`{ skillId, level, activityRef: stepId, sessionRef: sessionId }`.

## K1 — K placement provenance (assessment-svc, S1)

- `buildBaselineAlignmentPatch` (school-grade finalize): when the existing alignment carries
  `measured_band_extended === "PRE_K"`, the patch sets `measured_band_extended` to the resolved grade band
  (e.g. `"K"`) and `prek_transition: { at, from: "prek_observational_interim", prek_observation_statuses:
  alignment.prek_observation_status ?? {} }`. The `prek_observation_*` keys stay as history.
  `learnerIsPrek` then reads false for the learner, so adult PreK observations recorded afterwards no longer
  touch the alignment.
- `GET /api/baseline/:learnerId/placements` adds (additive): `measuredBand` (`measured_band_extended ??
  delivery_level ?? gradeBand`), `deliveryLevelsStatus` (the per-subject status map), `transitionedFromPreK:
  { at, prekObservationStatuses } | null`, `placementSource` (`delivery_level_source`). The web
  `BaselinePlacement`/`getBaselinePlacements` types carry the new fields; mobile shares them.

## Gates every stream runs before handing back

Service `tsc --noEmit`; the service's node:test suites on a real Postgres database of its own
(`createdb aivo_test_<stream>`; `DATABASE_URL=postgres://postgres@localhost:55432/aivo_test_<stream>`;
`pnpm --filter @aivo/db run db:migrate`); `pnpm --filter @aivo/db run db:check:down`; `pnpm --filter @aivo/db
run check:schema-drift`; `pnpm -w run mastery:write-authority`; for web/mobile changes `apps/web` `tsc` and
the touched vitest files, `node apps/web/scripts/extract-bff-calls.mjs --check`, `pnpm -w run i18n:call-sites`.
The final integration runs `journeys:inventory:write`, `route:audit`, `destinations:audit`,
`check:mobile-web-parity`, `mobile:parity:strict` and `i18n:audit`.

---

## As built

_(filled in per stream)_

### As built — S1 (K1, K6)

Branch `worktree-agent-ac2fe16bfdaa39722` off `twf6vb-integration` (40170cf6); commits: db → assessment-svc K6
→ assessment-svc K1 → web → docs. Nothing of K2–K5 was touched.

#### Migration `0400_k_facilitator_observations` (journal idx 400, when 1794585605000)

`packages/db/drizzle/0400_k_facilitator_observations.sql`: `ALTER TABLE prek_observation_evidence ADD COLUMN
grade_band varchar(8) NOT NULL DEFAULT 'PRE_K'`; `chk_prek_observation_graph` replaced with `graph_id LIKE
'k12w5-prek-%' OR graph_id IN (<the 23 K graph ids of the K6 design>)`; `chk_prek_observation_source` widened with
`'facilitator_observation'`; new `chk_prek_observation_grade_band CHECK (grade_band IN ('PRE_K','K'))`; new index
`idx_prek_observation_evidence_learner_band_subject (learner_id, grade_band, subject, observed_at)`. Down file
`drizzle/down/0400_k_facilitator_observations.down.sql` drops the index, DELETEs the K rows (`grade_band <> 'PRE_K'
OR source = 'facilitator_observation'` — the 0396 constraints would otherwise refuse them), drops the grade-band
CHECK, restores the 0396 graph/source CHECKs and drops the column (marked IRREVERSIBLE with the export as restore
path). `destructive-exports.json["0400_k_facilitator_observations"]` exports the deleted rows and every row's
`(id, tenant_id, learner_id, grade_band)`. Verified on a scratch database: migrate → insert one K + one PreK row → down
(K row gone, PreK row kept, constraints restored) → forward re-applied cleanly. Drizzle schema
(`packages/db/src/schema/prek-observation-evidence.ts`): `gradeBand` column (default `PRE_K`),
`PREK_OBSERVATION_SOURCES` + `facilitator_observation`, `OBSERVATION_GRADE_BANDS` / `ObservationGradeBand`.

#### K6 service (`services/assessment-svc/src/services/prek-observation-evidence.ts`)

- Catalogue per band. `K_OBSERVATION_GRAPH_IDS` (the 23 ids; pinned with the DB CHECK) and `K_GRAPH_SUBJECT_KEYS`
  (graph subject → universe key exactly as the K6 table). The K band holds every `gradeBand === "K"` skill of those
  graphs: **352 protocols, 16 subjects** (no duplicate ids across graphs, none colliding with PreK). PreK protocols
  are unchanged (`k12w5-prek-*`, 16 subjects). `PrekProtocol.gradeBand` is `"PRE_K" | "K"`.
- New band-aware functions with PreK-defaulting wrappers kept for every existing caller:
  `observationProtocolCatalogue(band)`, `resolveObservationProtocol(skillId, band)`, `observationSubjects(band)`,
  `observationProtocolsForSubject(subject, band)`, `observationGradeBandOf(rowOrFact)`, `factOfRow(row)`;
  `derivePrekSubjectStatus(subject, facts, band = "PRE_K")` skips facts of another band;
  `derivePrekStatuses(facts, subjects?, band = "PRE_K")`; `summarizePrekObservations(rows, band = "PRE_K")` filters
  rows to the band and returns `gradeBand`; `validatePrekObservations(inputs, { …, gradeBand })` — a K skill on the
  PreK band and a PreK skill on the K band are `unknown_skill`; `loadPrekObservations(db, learnerId, band = "PRE_K"
  | null)`; `recordPrekObservations(db, { …, gradeBand })` inserts `grade_band`, re-derives over the band's rows only,
  treats a replayed key whose band differs as `idempotency_key_conflict`, and writes the alignment **only when
  `gradeBand === "PRE_K"` and `learnerIsPrek`** — K rows never touch `learners.curriculum_alignment`.
  `prek-observational.ts` (the PreK baseline) is untouched and keeps PreK-only behaviour through the defaults.

#### K6 routes (`services/assessment-svc/src/routes/prek-observations.ts`)

One `registerObservationSurface(app, db, surface)` registers each band's POST + GET pair; the PreK surface keeps the
previous behaviour plus a `gradeBand` field on its responses. Authorization (`resolveObserver`) and idempotency rules
are shared unchanged. The internal intake `POST /api/assessment/internal/prek-observations` is unchanged (PreK only).

`POST /api/assessment/k/observations` — headers `Idempotency-Key?` (`^[A-Za-z0-9._:-]{1,200}$`); body
`{ learnerId: uuid, source?: "facilitator_observation" | "adult_observation" | "play_discovery" (default
facilitator_observation; `first_lesson_probe` is refused by the schema), sessionRef?, observations: [{ skillId,
level: independent|prompted|partner_assisted|not_observed, cue? ≤200, note? ≤280, activityRef?, sessionRef?,
observedAt?, idempotencyKey? }] (1..50) }`. Responses: `201` recorded / `200` replay
`{ learnerId, gradeBand: "K", source, recorded, deduped, dedupedCount, statuses: { <subject>: not_measured |
emerging | observed_independent } (touched subjects, K rows only), alignmentUpdated: false }`;
`400 observations_invalid { details: [{ index, code: unknown_skill | invalid_level | cue_too_long | note_too_long |
invalid_observed_at | invalid_ref | invalid_idempotency_key, skillId }] }`, `400 idempotency_key_invalid`,
`401`, `403 adult_observer_required | observer_role_not_allowed | observer_relationship_required`,
`404 learner_not_found`, `409 idempotency_key_conflict { idempotencyKey }`, `503 authorization_unavailable`.
Audit event `K_OBSERVATIONS_RECORDED` (details `{ gradeBand, source, observerRole, recorded, deduped, subjects }`).

`GET /api/assessment/k/observations?learnerId=` → `200 { learnerId, gradeBand: "K", evidenceCount, statuses (all
16 K subjects), subjects: [{ subject, status, independentSkillCount, independentOccasions, observedSkillCount,
unobservedSkillCount, protocolCount, skills: [{ skillId, title, counts, latest }] }] (subjects with rows),
nextSteps: [{ subject, skillId, title, evidenceStatement, entryPoint }] (K protocols, ≤ 3 per subject),
unobservedCount, ladder: ["independent","prompted","partner_assisted","not_observed"], thresholds: { minSkills: 3,
minOccasions: 2 } }`; `401 | 403 | 404 | 503` as the POST. The PreK GET now also carries `gradeBand: "PRE_K"`.

#### K1 (`curriculum-alignment.ts`, `routes/baseline-run.ts`)

`buildBaselineAlignmentPatch`: when `base.measured_band_extended === "PRE_K"` the patch sets
`measured_band_extended = <resolved grade band>` and `prek_transition = { at: now, from:
"prek_observational_interim", prek_observation_statuses: base.prek_observation_status ?? {} }` (exported
`PrekTransitionRecord`, `PREK_INTERIM_SOURCE`, `PREK_MEASURED_BAND`). The `prek_observation_*` keys stay; a later
finalize over an already-transitioned alignment leaves the record alone. `learnerIsPrek` reads false afterwards
(verified: a PreK observation recorded after the transition answers `alignmentUpdated: false` and the alignment is
byte-identical).

`GET /api/baseline/:learnerId/placements` additive fields: `measuredBand` (`measured_band_extended ??
delivery_level ?? gradeBand`), `deliveryLevelsStatus` (the stored `delivery_levels_status` map, `{}` when absent),
`transitionedFromPreK: { at, prekObservationStatuses } | null`, `placementSource` (`delivery_level_source`, null when
absent). The IX01-frozen fixture `FIXTURE_BASELINE_PLACEMENTS` / `BaselinePlacementsPayload`
(`packages/ui-state-contracts/src/payloads.ts`) carries the four fields so the exact key-set pin holds; its own test
lists the new keys. Web `BaselinePlacementsResult` / `getBaselinePlacements` (`apps/web/src/lib/api/baseline-new.ts`,
shared by mobile) carry them with safe defaults (`measuredBand` falls back to `gradeBand`).

#### Web (K6)

`apps/web/src/lib/services/bff-allowlist.ts` (assessment): `GET/POST /api/assessment/k/observations`,
`GET/POST /api/assessment/prek/observations`. `apps/web/src/lib/api/k-observations.ts`:
`recordKObservation(learnerId, observation | observations[], { source?, sessionRef?, idempotencyKey? })` →
`Result<RecordObservationsResult>` (relabels `observations_invalid`, `adult_observer_required`,
`idempotency_key_conflict` onto `error.code`), `getKObservations(learnerId)` and `getPrekObservations(learnerId)` →
`Result<ObservationsSummaryResult>`; exports `OBSERVATION_LADDER`, `ObservationLadderLevel`,
`ObservationSubjectStatus`, `KObservationInput`. The K stage (S2) wires `KFacilitatorObservation.onSave(level)` →
`recordKObservation(learnerId, { skillId, level, activityRef: stepId, sessionRef: sessionId })`.

#### Tests and gates (all on `aivo_test_k1`, Postgres 16)

- `services/assessment-svc/test/k-facilitator-observations.test.ts` — 5/5: K catalogue (352 protocols, subject
  mapping, no cross-band resolution, PreK unchanged); band validation; per-band derivation; K route accepted /
  PreK route rejected / PreK skill rejected on K / probe source refused, LEARNER 403, unlinked teacher 403, grade_band
  + default source stored, replay 200 deduped, conflict 409, K learner alignment untouched, audit row; statuses + GET
  summary over K rows only beside a PreK row of the same learner (PreK-interim alignment untouched by K rows), GET 403s.
- `test/k1-placement-provenance.test.ts` — 3/3 (interim → `PRE_K`/`prek_observational_interim`/null; after finalize →
  `K` + transition record + `baseline_theta`, later PreK observation leaves the alignment alone; bare learner).
- `test/curriculum-alignment.test.ts` — 17/17 (two new K1 cases). `test/prek-observation-evidence.test.ts` — 10/10
  unchanged. `test/ix01-contract-placements.test.ts` — 1/1. `test/bx02-placement-for-every-subject.test.ts` — 7/7.
  `test/bd3-curriculum-link.test.ts` — 8/8. `@aivo/ui-state-contracts` — typecheck + 53/53.
- Gates: assessment-svc `tsc --noEmit` clean; `pnpm --filter @aivo/db run db:check:down` OK (411 down files);
  `check:schema-drift` OK (818 tables); `pnpm -w run mastery:write-authority` PASS; `node
  apps/web/scripts/extract-bff-calls.mjs --check` OK (701 web sites covered); `pnpm -w run i18n:call-sites` 0 defects;
  `apps/web` `tsc --noEmit` clean; web vitest `baseline-result.test.tsx` + `starting-levels.test.ts` 9/9.

Not done by S1 (out of scope or other streams): the K stage / parent mounts that call the new client (S2/S3); the
final-integration audits (`journeys:inventory:write`, `route:audit`, `destinations:audit`, parity, `i18n:audit`).

### As built — S3 (K3, K4, adult mounts)

Branch `s3-k3-k4-mounts` off `twf6vb-integration` (40170cf6). No migration: K3 lands on `domain_items` /
`domain_item_responses` / `domain_response_reviews` exactly as designed (`domain_response_reviews.status` has no
CHECK, so `needs_another_look` is a plain new value; `domain_item_responses.session_id` is a bare uuid, so a tutor
session id is stored without a FK).

#### K3 — learning-svc (`src/services/k-summative-reviews.ts`, `src/routes/domain-items.ts`)

**Intake** `POST /api/learning/internal/k-summative-reviews` — service token only (`request.auth.role === "service"`,
else `403 { error: "internal_route" }`; no token → 401 from the auth hook). Body as the contract; every field is
validated (`tenantId` / `learnerId` / `sessionId` uuids, `taskVersion` integer, `answeredAt` parseable,
`serverVerdict` `correct|incorrect`, `rubric.version` + ≥ 1 criterion each with ≥ 1 numeric-score level,
`response.choiceLabel` string; `touchTrace` kept to 200 entries) → `400 { error: "invalid_intake", missing: [field] }`.
Unknown learner in that tenant → `404 { error: "learner_not_found" }`. One transaction:
- `domain_items` upsert on `(item_key, version)`: `item_key = "k-lesson:<packId>@<packVersion>:<taskId>"`, `version 1`,
  `schema "k_summative"`, `construct = skillId`, `payload { title, prompt }`, `answer_key null`,
  `scoring_mode "adult_review"`, `rubric` as received, `status "approved"`, `subject`, `grade "K"`,
  `surface "k_lesson"`, `authored_by "tutor-svc"`;
- `domain_item_responses` insert with `onConflictDoNothing` on `(tenant, session, step, idempotency_key)`;
  `response = { ...response, serverVerdict, source: "k_lesson", taskId, taskVersion, answeredAt }`, `result
  "pending_review"`, `item_version 1`;
- `domain_response_reviews` insert `status "pending"`, `rubric_version = rubric.version`.
Response `200 { responseId, reviewId, deduped }`; a replay (conflict on the response key) re-reads the existing
response + review and answers `deduped: true` with no new rows. One audit row `K_SUMMATIVE_REVIEW_QUEUED` per new row.

**Queue rows** `GET /api/learning/domain-reviews` — the select now `LEFT JOIN`s `domain_items` and every row gains
`kind` (`"k_summative"` when the item schema is `k_summative`, else `"domain_item"`), `rubric`
(`{ version, criteria } | null` from `domain_items.rubric`; a legacy rubric stub such as `{ version: "r@v1" }` reads
`{ version: "r@v1", criteria: [] }`), `title`, `prompt` (from `payload`), `answer` (`response.choiceLabel`, K rows
only), `touches` / `objects` (count / distinct `targetId`s of `response.touchTrace`, null without a trace),
`subject`, `grade`. Every pre-existing field is unchanged (test-asserted).

**Decide** `POST /api/learning/domain-reviews/:responseId/decide` — the body shape selects the path:
`{ criteria: [{ id, score }], decision: "confirm" | "needs_another_look" }` is the K body; anything else is validated
as the legacy body exactly as before. A K body on a non-K row, or a legacy body on a K row → `400 { error:
"invalid_decision", detail }`. Then (same order as legacy) 404 `response_not_found`, reviewer authority
(`reviewerCanAccess`: 401 / 403 `adult_review_authority_required` for parents / 403
`active_learner_relationship_required`), 409 `response_tenant_mismatch`, and for an already-decided row
`409 { error: "review_already_decided", decidedBy, decidedAt }` (K body; the legacy 409 body is unchanged). K row:
- the rubric is the item's (`409 rubric_unavailable` if unusable); every criterion must carry one of its own level
  scores (unknown ids ignored) → `400 { error: "rubric_incomplete", missing: [criterionId] }` — applied to BOTH
  decisions, so a stored `score` is always a real rubric reading;
- skill = `domain_items.construct` (`409 skill_binding_unresolved` if empty or equal to the step id); no lesson-shell
  binding;
- `decideKSummativeReview`: `SELECT … FOR UPDATE` + `UPDATE … WHERE status = 'pending'` (the B04 compare-and-set),
  `score = { criteria: [{ id, score }] in rubric order, decision }`, `reviewer_id`, `reviewed_at`;
  `confirm` → `status "confirmed"`, response `result = response.serverVerdict` (`scored_at` set) and ONE
  `emitMasteryObservations` step: `skill_id = construct`, `source "adult_review"`, `correct = accuracy score ===
  max(accuracy levels)`, `supported = independence score < max(independence levels)`, `subject = item.subject`,
  `event_id "<sessionId>:step:<stepId>:review:<reviewId>"`, outbox key
  `mastery-observations:<sessionId>:<learnerId>:review:<reviewId>`, meta `{ reviewerId, reviewId, responseId,
  rubricVersion, skillBinding: "construct", criteria, serverVerdict, surface: "k_lesson" }`;
  `needs_another_look` → `status "needs_another_look"`, response `result "recorded"`, nothing enqueued;
- the CAS loser answers `409 { error: "review_already_decided", decidedBy, decidedAt }`;
- response `{ ok: true, decision, reviewId, skillId, masteryEnqueued }` (`masteryEnqueued` false when the mastery
  model flag is off); audit `DOMAIN_REVIEW_CONFIRMED` / `DOMAIN_REVIEW_NEEDS_ANOTHER_LOOK` with `kind: "k_summative"`.
`decidedBy` = `users.name` by `reviewer_id` (the column is text; joined through `users.id::text`), falling back to
`"service"` for a service decision, then the user's `role`, then `"reviewer"`.

Deviations / interpretations: (1) a rubric without an `accuracy` criterion falls back to the server verdict for
`correct`, and one without `independence` is `supported: false` (the K packs always carry both; documented in
`kObservationSignals`). (2) `rubric_incomplete` is enforced for `needs_another_look` too (the contract names it for
every criterion; a decision with an off-scale score would otherwise be stored as evidence of a reading nobody made).
(3) The intake records `taskId` / `taskVersion` / `answeredAt` inside `response` (additive; the queue row keeps
exposing the raw `response`).

#### K4 — learning-svc (`src/services/k-progress.ts`, `src/routes/k-progress.ts`, registered in `src/index.ts`)

`GET /api/learning/learners/:learnerId/k-progress?subject=` — `requireLearnerAccess(…, "read")` (the learner
themself, any active adult relationship or linked class teacher, a named internal service; every denial is the shared
`404 { error: "not_found" }`, no token 401). Response exactly `{ contract: "k-progress/1", learnerId, measuredAt,
source: { tutorEvidence: "ok" | "unavailable", reviews: "ok" }, subjects: [{ subject, title, skills: [{ skillId,
title, status, independentCount, supportedCount, teacherChecked }] }] }`, subjects and skills sorted by title.
- Counts: `callInternalService` `GET <TUTOR_SVC_URL>/api/tutor/internal/k-lessons/progress?tenantId=&learnerId=`
  (`audience "tutor-svc"`, the learner's tenant, 2.5 s timeout, 1 retry, typed parse). Base URL `tutorSvcBaseUrl()`:
  `TUTOR_SVC_URL`, dev default `http://localhost:3006` (tutor-svc's `PORT` default), production fails closed
  (`null` → unavailable). Network failure, non-2xx, an off-contract body or no base URL → `source.tutorEvidence:
  "unavailable"`, `subjects: []`, HTTP 200. Tests inject `fetchImpl` / `tutorBaseUrl` through
  `registerKProgressRoutes(app, db, deps)`.
- `teacherChecked`: a `confirmed` review joined to a `k_summative` item for `(tenant, learner)` whose `construct` is
  the skill.
- `status`: `attempts === 0` → `not_started`; `independentCount === 0` → `emerging`; `independentCount >= 3 &&
  sessions >= 2 && teacherChecked` → `secure`; else `developing` (verbatim; boundary-tested).
- Titles: skill title from `@aivo/skill-graphs` `SEED_GRAPHS` (first graph that defines the id; the id itself when
  unknown); subject title from `K_SUBJECT_TITLES`, a copy of the K12-6 `SUBJECTS` map (the script is an `.mjs`
  outside the package graph; the key itself when unmapped).

#### Web client (`apps/web/src/lib/api/`)

- `index.ts`: `DomainReviewQueueItem` gains the optional K3 fields (`kind`, `rubric`, `title`, `prompt`, `answer`,
  `touches`, `objects`, `subject`, `grade`), new types `DomainReviewRubricCriterion`, `DomainReviewLegacyDecision`,
  `DomainReviewKDecision`, `DomainReviewLegacyOutcome`, `DomainReviewKOutcome`; `decideDomainReview` is now an
  overloaded function (legacy body → legacy outcome, K body → K outcome; same route, same transport; a 409 keeps the
  body in `error.details`).
- `k-progress.ts` (new): `getKProgress(learnerId, subject?)`, plus the minimal typed reads the parent screen
  composes with — `getPrekObservations` (S1 owns `k-observations.ts`; absent in this worktree) and
  `listKTryAtHome` / `ackKTryAtHome` against `/api/tutor/k-lessons/learners/:learnerId/try-at-home[/ack]` (S2 owns
  `k-lessons.ts`; absent). The integrator reconciles duplicates.
- `k-review.ts` (new, shared with mobile): `toKRubricReviewItem(row)` (K row with a non-empty rubric →
  `KRubricReviewItem`, else null), `decideKReview(responseId, scores, decision)` → `KResult`, `toKResult` (maps
  `ref "AIVO-SVC-<n>"` to `status` and carries `details.decidedBy`).
- `k-parent-progress.ts` (new, shared with mobile): `kPlacementSwitch` (`measuredBand === "K"` when the field exists,
  else `gradeBand === "K"`; `transitionedFromPreK` only when the object is present), `kSubjectsResult` (an
  `unavailable` tutor feed is the failed/retry state, never "no work yet"), `kPrekResult`, `kTryAtHomeResult`.
- BFF allowlist: `GET learning /api/learning/learners/:param/k-progress`, `GET assessment
  /api/assessment/prek/observations`, `GET tutor /api/tutor/k-lessons/learners/:param/try-at-home`, `POST tutor
  …/try-at-home/ack` (S1/S2 add the same entries for their routes; duplicates are a one-line merge).
- `kModel.ts` (web and mobile, identical): `KRubricCriterion.levels[].score` widened from `1 | 2 | 3` to `number` —
  the K packs score 0 | 1 | 2 (`packages/content-pack/src/seeds/k-shared.ts`) and the server treats "top level" as
  the criterion's maximum score.

#### Mounts

- Web `apps/web/src/app/teacher/review-queue/page.tsx`: a row with `toKRubricReviewItem(row) !== null` renders
  `KRubricReview` (`onDecide` → `decideKReview`; success reloads the queue; 409 → read-only "already checked by").
  Legacy rows render exactly as before.
- Mobile `apps/mobile/src/screens/TeacherHome.tsx`: `firstPendingKSummativeReview(reviews)` renders
  `KRubricReviewNative` inside the L1 slot in place of the web hand-off; a decision (or a 409) reloads the queue.
  Legacy rows keep the web hand-off card.
- Web parent: `apps/web/src/components/parent/KParentProgressMount.tsx` (new) reads `getBaselinePlacements`, mounts
  `KParentProgress` only when `kPlacementSwitch(...).isK`, `subjects` from K4, `prek` only when
  `transitionedFromPreK`, `tryAtHome` / `onTryAtHome` from the K5 client, `onRetry` per section. Mounted in
  `app/parent/learners/[learnerId]/page.tsx` (under the level strip) and in `components/parent/views/ProgressView.tsx`
  (also on the empty-mastery branch, so a K learner with no mastery map still sees K progress).
- Mobile parent: `apps/mobile/src/components/kindergarten/KParentProgressMountNative.tsx` (new) does the same with
  `KParentProgressNative`; mounted in `screens/LearnerDetail.tsx` on the overview and progress tabs for parent /
  teacher roles.
- No new visible copy: every string comes from the existing `learner.kindergarten` and `teacher.reviewQueue` keys
  (`subjectNames` for the PreK panel titles), so no catalog changed.

#### Tests and gates (run on 2026-11-08 in this worktree)

- learning-svc `tests/k-summative-reviews.test.ts` (5 tests: intake auth/validation/create/replay/reuse/404; queue
  rows K vs legacy; decide K confirm — rubric_incomplete, one observation `correct/supported` both ways, 409 with
  `decidedBy`; needs_another_look + 3-round concurrent race; pure rules) and `tests/k-progress.test.ts` (3 tests:
  ok feed with teacherChecked / titles / authorization / `?subject=`; unreachable, HTTP 500 and malformed feed →
  unavailable; status rule boundaries + base URL fail-closed): **8/8 pass** on `aivo_test_k3`
  (`AIVO_MASTERY_MODEL_ENABLED=true`). The RLS runtime role could not be provisioned ("learning-svc declares no
  runtimeRole"), so the suites ran as `postgres`.
- Existing domain suites `domain-review-integrity`, `domain-item-list-route`, `domain-item-list-query`,
  `domain-item-scoring`, `banked-domain-answer-route`, `d02-domain-response`, `adaptive-domain-view`: **67/67 pass**.
- learning-svc `tsc --noEmit`: clean. `pnpm -w run mastery:write-authority`: PASS (baseline HOLDs only).
- Web vitest: `review-queue/__tests__/page.test.tsx` (3 legacy + 2 K), `components/parent/KParentProgressMount.test.tsx`
  (6), `lib/api/k-parent-progress.test.ts` (4), `kindergarten/kModel.test.ts` (8), `kindergarten/KScreens.test.tsx`
  (12): **35/35 pass**. Mobile `src/__tests__/kindergarten-model.test.ts` (kModel identity + catalogs): 3/3 pass.
- `node apps/web/scripts/extract-bff-calls.mjs --check`: ok (702 web call sites covered). `pnpm -w run
  i18n:call-sites`: 0 defects. `apps/web` `tsc --noEmit` (8 GB heap): clean. `apps/mobile` `tsc --noEmit` cannot run
  in this worktree (the mobile `node_modules` have no react-native / expo packages after the offline install: 2,460
  `TS2307 Cannot find module` errors across every mobile file, none specific to the S3 files); the S3 mobile files
  only use the shared web API modules and the existing native K components, both typechecked above.
- Not run (no schema change in S3): `db:check:down`, `check:schema-drift`.

### As built — S2 (K2, K5, stage)

Branch `worktree-agent-a9e80caf2b0ccfaad` off `twf6vb-integration` (40170cf6). Nothing in learning-svc or
assessment-svc was touched; K1/K3/K4/K6 are untouched except the K6 client stub noted below.

**Tables — migration `0401_k_lesson_sessions`** (journal idx 401, when 1794585606000; down file
`drizzle/down/0401_k_lesson_sessions.down.sql`; `destructive-exports.json` exports both tables; schema
`packages/db/src/schema/k-lessons.ts` → `tutorKStepAnswers`, `tutorKTryAtHomeAcks`, exported from `@aivo/db`).

- `tutor_k_step_answers` — `id, tenant_id, learner_id, session_id, plan_id, plan_version, step_id, activity_id,
  content_pack_id, content_pack_version, skill_id, phase, interaction, attempt_no, result, supported, response jsonb,
  response_digest, answered_at`; CHECK `result IN ('correct','incorrect','support','skipped')`, CHECK `attempt_no >= 1`,
  unique `(session_id, step_id, attempt_no)`, indexes `(session_id, answered_at)` and `(tenant_id, learner_id,
  skill_id, answered_at)`, `aivo_privacy_erasure_fence` trigger.
- `tutor_k_try_at_home_acks` — `id, tenant_id, learner_id, task_id, outcome, acknowledged_by_user_id,
  acknowledged_by_role, acknowledged_at`; CHECK `outcome IN ('tried','not_yet')`, unique `(tenant_id, learner_id,
  task_id)`, erasure-fence trigger.

**Routes** (`services/tutor-svc/src/routes/kLessons.ts`, `registerKLessonRoutes(app, db, { fetchBrainContext? })`,
registered in `src/index.ts` after the learning-plan routes). All learner-facing routes go through
`loadAuthorizedLearner`; sessions carry `sessionType: "k_lesson"` (the agentic flag / scorecard are never consulted).

| Route | Response / errors |
|---|---|
| `GET /api/tutor/k-lessons/eligibility?learnerId=&tutorKey=` | `{ eligible, planningBand, planningBandSource }`; 400 missing params, 404 unknown tutor, 401/403/404 from the learner gate, 409/503 governed-profile refusals. Creates nothing. |
| `POST /api/tutor/k-lessons/open` `{ learnerId, tutorKey }` | `{ contract: "k-lesson/1", sessionId, planId, planVersion, tutorKey, tutorName, functioningLevel, planningBand: "K", skill: { skillId, title }, firstStepId, steps: KStep[] }`. 409 `{ error: "not_k_band", planningBand, planningBandSource }`; 409 `functioning_level_unsupported`; planner refusals as `POST …/plan` maps them (409 `not_plannable` / `CONTENT_UNAVAILABLE` / `objective_unmapped` / `band_not_*`, 422 `no_usable_content` / `adaptive_state_invalid`) — the session row is closed (`completedAt`) when the plan cannot be composed, so it is never resumable. |
| `GET /api/tutor/k-lessons/:sessionId/steps` | same projection; 404 unknown / non-K session, 403 not yours, 409 `session_closed`, 404 `no_plan`, 409 `CONTENT_UNAVAILABLE` (pinned pack gone). |
| `POST …/:sessionId/steps/:stepId/answer` (`submissionFor()` body; `touchTrace` ≤ 200, `placements` ≤ 64) | `{ result: "correct"\|"incorrect"\|"support", nextStepId }`. 409 `{ error: "SURFACE_TASK_CHANGED", current: { taskId, taskVersion } }` on a stale `taskVersion` or a `taskId` that is not the step's activity; 400 malformed body / `answer_required`; 422 `interaction_unsupported` (voice; a drag_drop with no `value`s); 404 unknown step; 409 `session_closed`. |
| `POST …/:sessionId/steps/:stepId/skip` | `{ nextStepId }`; row `result: "skipped"`. |
| `POST …/:sessionId/complete` | `{ status: "completed", outcomes: KOutcome[], delivery: { state, rows, delivered, pending, retrying, deadLetter }, outcomeRecordId }`. Idempotent: a second call replays the final record (same outcome id) — the shared boundary's 409s (`outcome_already_final` with different receipts, `receipt_already_consumed`, `outcome_conflict`) and 422 `outcome_invalid` pass through. |
| `GET …/:sessionId/receipt` | `{ sessionId, status: "open"\|"completed", outcomes, delivery }`. |
| `GET /api/tutor/k-lessons/learners/:learnerId/try-at-home` | `{ learnerId, tasks: [{ taskId, title, body, skillId, subject, acknowledged: { outcome, at, byRole } \| null }] }`; LEARNER → 403 `adult_only`. |
| `POST …/learners/:learnerId/try-at-home/ack` `{ taskId, outcome }` | `{ changed: false, taskId, outcome }` / `{ changed: true, taskId, outcome, previous? }`; 400 bad body; LEARNER → 403. No outbox row. |
| `GET /api/tutor/internal/k-lessons/progress?tenantId=&learnerId=` | service role only (403 `service_token_required`), 400 non-uuid params, 404 learner not in tenant; `{ learnerId, skills: [{ skillId, subject, tutorKey, independentCount, supportedCount, attempts, sessions, lastAnsweredAt, transferServed }] }`. `subject` = `canonicalizeSubject(pack.subject)` of the exact seeded pack, else the tutor's canonical subject; `tutorKey` from the plan row. Not in the BFF allowlist. |

**Step projection** (`src/lib/k-lesson-steps.ts`, pure): `projectKSteps(plan, pinnedPack, level)` → one `KStep` per
(segment, activity) in plan order, `stepId = <segmentId>:<activityId>`, `taskVersion = planVersion`, `phase =
activity.phase`, `interaction` (`match` → `drag_drop`, `audio`/`video` → `narration`), prompt/supports from
`adaptations.variants[level]` else base prompt + `levelAdaptations[level].supports`, inline-SVG assets only when
`sha256(src) === checksum` (mismatch/missing/unknown dropped and logged; CDN assets contribute alt text only), choices
`{ id, label }`, `bins` = distinct `value`s (`bin-<n>`), `countTargets` for NON_VERBAL/LOW_VERBAL `tap` with ≥ 2
choices, `readAloudSuppressed` for `construct:decoding` tags or a `phonics*` / `print-concepts*` skill sub-domain.
Scoring (`scoreKAnswer`) reads the key once: choice id vs `correct`; drag_drop = every valued item in the bin whose
label equals its `value`; narration = correct; draw = support (rubric-only); voice = 422. `resultFor`: guided miss →
`support`, other miss → `incorrect`. Routing (`nextStepAfter`): plan order; a `support`/`incorrect` on
guided/independent/formative routes to the skill's reteach step once (then resumes after the step that missed); the last
step → `null`; skips never route. `supported` = guided phase, or a reteach row for the skill already exists in the session.
Attempts: `attempt_no = count + 1` with a unique-violation retry. A `summative` answer (`multiple_choice`/`tap`/
`drag_drop`) enqueues the K3 intake row on the same transaction (`src/lib/k-summative-intake.ts`:
`eventType tutor.k_summative_review`, `aggregateType tutor_session`, `aggregateId sessionId`, `audience learning-svc`,
`targetPath /api/learning/internal/k-summative-reviews`, idempotency key `k-summative:<sessionId>:<stepId>:<attemptNo>`,
payload exactly as the K3 "Intake" block; `rubric.version = <packId>@<packVersion>:<activityId>`).

**Completion** reuses the agent outcome boundary: the `POST …/outcome` body was factored into
`recordSessionOutcome(db, request, { session, plan, observations, misconceptions, supportsUsed, pinnedPack, audit })`
in `routes/learningPlan.ts` (same enrich-provisional / insert / receipt-claim / plan-completed / PreK-probe / audit
transaction; the agent route now calls it and maps `{ ok, status, body }`). The K route builds one
`SegmentObservationInput` per non-skipped answer row (`origin deterministic_scorer`, `receiptId` = row id, `isCorrect`,
`hintsUsed = supported ? 1 : 0`, `responseMethod` from the served variant's response mode, linkage `verified` /
`server_recorded` / `answerExposed false` / `receiptKey k_step:<rowId>` / `activityRef` / `contentPackRef`), then closes
the session. `tutorOutboxDeliveryFreshness(db, sessionId)` (`src/lib/outbox-drain.ts`) mirrors learning-svc's
`outboxDeliveryFreshness` over `source_service = 'tutor-svc'` rows. The drain now routes audience `learning-svc` through
`LEARNING_SVC_URL` (dev default `http://localhost:3005`, production fail-closed `unroutable_audience:learning-svc`).

**Stage mounting**: web `apps/web/src/components/learner/kindergarten/KStageClient.tsx` (+ `KStageSwitch.tsx`) mounted by
`apps/web/src/app/learner/(app)/stage/[tutorId]/page.tsx`; mobile `apps/mobile/src/components/kindergarten/KStageNative.tsx`
mounted by the new `TutorStage` wrapper in `apps/mobile/src/screens/TutorStage.tsx` (the former body is
`LessonTutorStage`). API client `apps/web/src/lib/api/k-lessons.ts` (`getKLessonEligibility`, `openKLesson`,
`getKLessonSteps`, `answerKStep` → `KResult`, `skipKStep`, `completeKLesson`, `getKLessonReceipt`, `getKTryAtHomeTasks`,
`ackKTryAtHomeTask`, `deliveryStateFor`, `toKResult`). BFF allowlist: the nine learner-facing K routes under `tutor:`
plus `POST /api/assessment/k/observations` under `assessment:` (no MANUAL_REVIEW entries were needed — every call site
is a literal template the extractor resolves). `voiceState` from `GET /api/assessment/baseline/access-modes`
(`modes.find(m => m.mode === "speech").state`); `onSpeak` via `useSpeech` (web) / `@mobile/speak`; `inkSurface` via the
existing `InkLayer` (web; none on native); completion maps `none` → `delivered`, `dead_letter` → `retrying` and polls
the receipt until `delivered`. No new i18n keys: the stage reuses `learner.kindergarten.*` and
`learner.lesson.states.loadingTitle`.

**Tests / results**

- `services/tutor-svc/tests/k-lessons-route.test.ts` (real Postgres `aivo_test_k2`, migrated to 0401): 11/11 — non-K
  learner 409 `not_k_band` with nothing created; K learner opens (`k_lesson` session, plan v1 on the hand-authored
  `math-k-fall-2026` pack + its draft supplement, no key in the JSON, resume identical, 403/404 gates); variant
  resolution at all five levels over `math-k-lessons-fall-2026` (prompts, supports, `Facilitator:` prefix,
  `countTargets`, bins, verified assets, tampered asset dropped, match/voice/draw scoring); stale `taskVersion` / wrong
  `taskId` 409; skip rows; guided miss = `support`; independent miss = `incorrect` + attempt 2; 400 on a missing choice
  / oversized trace; exactly one `tutor.k_summative_review` row with the contract payload and key (second attempt → its
  own key); complete writes the final outcome record (verified `k_step:` linkage, one receipt claim per scored answer,
  plan `completed`, session closed, idempotent replay) and returns outcomes + `delivery: pending`; receipt; K5 list +
  idempotent ack + LEARNER 403; internal progress counts + 403/404; the drain routes `learning-svc` with service auth
  and fails closed in production; pure routing (reteach once, resume after the miss, last → null).
- Full `services/tutor-svc` suite with `DATABASE_URL` (`tsx --test tests/*.test.ts`): 1628/1629 — the one failure,
  `tests/e3-homework-problem-session-complete.test.ts`, is environmental (it imports problem-session-svc, whose
  `@aivo/audit-svc/dist` is not built in this worktree: `ERR_MODULE_NOT_FOUND`) and unrelated to this stream; every
  learning-plan / agent-session / PreK-probe / outbox suite that exercises the factored `recordSessionOutcome` passes.
- Web vitest: `KStageClient.test.tsx` 3/3 (open → narration → step → 409 reload with the new `taskVersion` → summative →
  complete → receipt poll flips saving → saved; skip of a voice-only step; failed open → retry), `kModel.test.ts` 8/8,
  `KScreens.test.tsx` 12/12. Mobile `kindergarten-model.test.ts` 3/3 (kModel copies untouched, still byte-identical).
- Gates: `services/tutor-svc tsc --noEmit` OK; `db:check:down` OK (411 down files); `check:schema-drift` OK (820
  tables); `mastery:write-authority` PASS; `extract-bff-calls.mjs --check` OK (708 web call sites covered);
  `apps/web` `tsc --noEmit` OK. `apps/mobile tsc --noEmit` could not be evaluated in this environment: `react-native`
  and `react` are not installed under `apps/mobile/node_modules` (2,465 pre-existing `Cannot find module` errors across
  the app; the only errors naming the new files are that class, e.g. the JSX `key` prop on `KLessonStepNative`).

**Deviations from the design (and why)**

- *Reteach as a routed-only step.* The planner never cites a `reteach` activity from a segment (concept segments take
  `instruction[0]`), so "the skill's reteach step" is projected from the pack as `reteach:<activityId>`, attached to the
  skill's concept segment, outside the main sequence; when the pinned pack has no reteach activity for the skill (the
  hand-authored `math-k-fall-2026` lesson that leads for Nova at K), a miss continues in plan order.
- *One step per activity.* The planner cites the same activity from two segments (concept/context, application/reflection);
  a later citation is not re-served, so a learner never answers the same summative twice. Evidence lands on the first
  citing segment.
- *Narration is answered.* The K screens call `onContinue(null)` for narration; the stage posts a narration answer
  (`correct`, no work) so the server records the step as served and decides the next step.
- *PRE_SYMBOLIC steps.* The facilitator screen records the K6 observation (`recordKObservation`); the stage's "Next"
  records the step itself as served (narration → answer, otherwise skip) so routing and progress stay server-held.
- *Draw summatives* enqueue no K3 row (K3's `serverVerdict` is binary and a draw has none); no K pack that reaches the
  planner has one.
- *Stage switch.* Both stages ask the eligibility route from the client (`KStageSwitch` / the `TutorStage` wrapper)
  through the BFF rather than a server-side fetch, so web and mobile share one path and the proxy's identity handling;
  homework mode and deep-linked entries (assignment / intake / holiday item) always keep the lesson shell.
- *K6 client stub.* `apps/web/src/lib/api/k-observations.ts` (`recordKObservation` only) was created because S1's file
  is not in this worktree; the integrator reconciles it with S1's full client.
- *Audit events* `TUTOR_K_LESSON_OPENED`, `TUTOR_K_STEP_ANSWERED`, `TUTOR_K_STEP_SKIPPED`, `TUTOR_K_LESSON_COMPLETED`,
  `TUTOR_K_TRY_AT_HOME_ACK` were added to `TutorAuditEventType`.

### As built — C13 (K2 extension: learner work with truthful evidence status)

The audit found that the K clients unlock submission on one stroke but serialize only `choiceId`, `placements` or
`touchTrace`, so a drawing was never transmitted, and that a voice-only step could only be skipped. K2's answer contract
stays `k-lesson/1` and gains an extended body; the original body is accepted and stored exactly as before.

**Contract** (`packages/lesson-shell/src/k-lesson-work.ts`, exported from `@aivo/lesson-shell` and
`@aivo/lesson-shell/client`; runtime `services/tutor-svc/src/lib/k-learner-work.ts`). The reference types, the
interpretation status, the dispositions, the capture-denied reasons and the receipt are learner-work/v1's own
(`learner-work.ts`); nothing is redefined.

- `POST …/:sessionId/steps/:stepId/answer` — `{ taskId, taskVersion, choiceId?, placements?, touchTrace? }` plus, when
  `responseMode` is named: `attemptKey` (required, `^[A-Za-z0-9_.~-]{1,128}$`), `responseMode`
  (`choice | placements | touch | symbol | ink | voice | photo | observation | defer | capture_denied`),
  `artifactRef` + `interpretation: { status, text: null }` (ink / voice / photo), `symbolIds` (symbol on a step
  without choices), `observation: { level }` (the K6 ladder; adult callers only), `captureDenied: { mode, reason }`,
  `baseRevision?`. An extended body is strict: an unknown key is `400 invalid_work`, so strokes, an SVG, audio or an
  image cannot ride along. Answers `{ result, nextStepId, receipt, replayed }`; `result` is the scored verdict for
  `choice` / `placements` / `touch` / a `symbol` choice, `"recorded"` for kept unscored work and observations,
  `"skipped"` for `defer` and `capture_denied`. The original body now also returns `receipt`.
- `PUT …/steps/:stepId/draft` — the same fields with `baseRevision` (required) instead of `attemptKey`; saves the
  step's unsubmitted work on the session row (`tutor_sessions.agent_state.kWork.drafts[stepId]`). Never scored.
  `{ saved, replayed, revision, savedAt, receipt }`; a stale writer gets `409 draft_conflict` with the stored draft.
- `POST …/steps/:stepId/draft/withdraw` — `{ taskId, taskVersion, baseRevision }`; the draft's work is removed and
  only its revision is kept.
- `GET …/steps` and `POST …/open` gain `work: { contractVersion, resumeStepId, responseModes, drafts, receipts }`;
  `POST …/complete` and `GET …/receipt` gain `work: { contractVersion, receipts[] }` (one per attempt).

**Modes per interaction**: `multiple_choice` / `tap` → `choice`, `touch`, `symbol`, `defer`; `drag_drop` →
`placements`, `defer`; `voice` → `voice`, `symbol`, `observation`, `defer`, `capture_denied`; `draw` → `ink`, `photo`,
`symbol`, `observation`, `defer`, `capture_denied`; `narration` → the original empty body only. Anything else is
`422 work_modality_unsupported` with `supportedModes`.

**Rules**

- Every artifact reference is authorized against the store that owns it on every save and submission (scratch-pad
  session + artifact revision for ink, speech-eval-svc's internal attempt lookup for voice, the homework artifact
  owner for photo): `403 work_artifact_not_authorized` for an artifact that does not exist, is another learner's or
  tenant's, or whose scratch-pad session was deleted; `409 work_artifact_{revision,session,step,digest,version}_mismatch`;
  `503 work_artifact_verification_unavailable` (retryable) when speech-eval-svc cannot be read.
- An unconfirmed capture is a draft: handing it in is `409 work_interpretation_unconfirmed`.
- One attempt key is one row. The session row is locked for every K write; a retry with the same key and work
  replays the stored result and receipt (`replayed: true`), the key with other work is `409 attempt_key_reused`.
- A scored mode is scored and stored exactly as the original body. Every other mode is stored with
  `result = 'skipped'` and `response.work.scored = false`: no verdict, no reteach routing, no K3 row, no outcome
  observation, no receipt claim, no progress-feed attempt. `capture_denied` keeps the learner on the step.
- A handed-in response closes the step's draft; a deferral or an access failure keeps it for the retry.
- Receipt status (`classifyLearnerWork`): `independent` only for a first-try correct answer on an unsupported
  `independent_practice` / `transfer` step; `supported` for a guided or post-reteach correct answer, a correct retry
  after a miss, and an adult observation; `submitted` + `adult_review_pending` for a scored summative (the receipt
  never says whether it was right); `unassessed` for kept unscored work (`review: "available"`), narration, checks and
  access failures; `skipped` for a deferral. A row written with the original body has no stored receipt; its receipt
  is derived from the row's columns.

**Not built here**: no K3 review row is queued for a drawing or a recording (K3's intake needs a binary
`serverVerdict`). The follow-ups were built later as R15
(docs/learner-experience/backend-contract-response.md § "R15. Kindergarten artifact follow-ups"): the `k_artifact`
adult review item (a note and a "seen" mark, never a score; the receipt then reads `review: "reviewed"`) and the
kindergarten photo route `POST /api/tutor/k-lessons/:sessionId/steps/:stepId/photo` under the guardian's
`k_photo_capture` consent.

Tests: `packages/lesson-shell/tests/k-lesson-work.test.ts`, `services/tutor-svc/tests/c13-k-learner-work.test.ts`
(real Postgres through the routes). No migration.
