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
- Persist one row per attempt in `tutor_k_step_answers` (migration 0395): `id, tenant_id, learner_id,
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
→ upsert into `tutor_k_try_at_home_acks` (migration 0395: `tenant_id, learner_id, task_id, outcome,
acknowledged_by_user_id, acknowledged_by_role, acknowledged_at`, unique `(tenant_id, learner_id, task_id)`).
Idempotent: the same outcome again → 200 `{ changed: false }`; a different outcome replaces it → 200 `{
changed: true, previous }`. Adult-reported; no outbox row, no mastery write.

## K6 — K facilitator observations (assessment-svc, S1)

Migration `0394_k_facilitator_observations`: `ALTER TABLE prek_observation_evidence ADD COLUMN grade_band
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

#### Migration `0394_k_facilitator_observations` (journal idx 394, when 1792526404505)

`packages/db/drizzle/0394_k_facilitator_observations.sql`: `ALTER TABLE prek_observation_evidence ADD COLUMN
grade_band varchar(8) NOT NULL DEFAULT 'PRE_K'`; `chk_prek_observation_graph` replaced with `graph_id LIKE
'k12w5-prek-%' OR graph_id IN (<the 23 K graph ids of the K6 design>)`; `chk_prek_observation_source` widened with
`'facilitator_observation'`; new `chk_prek_observation_grade_band CHECK (grade_band IN ('PRE_K','K'))`; new index
`idx_prek_observation_evidence_learner_band_subject (learner_id, grade_band, subject, observed_at)`. Down file
`drizzle/down/0394_k_facilitator_observations.down.sql` drops the index, DELETEs the K rows (`grade_band <> 'PRE_K'
OR source = 'facilitator_observation'` — the 0390 constraints would otherwise refuse them), drops the grade-band
CHECK, restores the 0390 graph/source CHECKs and drops the column (marked IRREVERSIBLE with the export as restore
path). `destructive-exports.json["0394_k_facilitator_observations"]` exports the deleted rows and every row's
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
