# Kindergarten (K) screens — design and integration note

Status: frontend components only; not mounted in navigation until the K backend contracts below exist.
Mockups: [k-screens-mockups.html](./k-screens-mockups.html) (open in a browser; self-contained).

## Facts this design is grounded in (verified in the repo)

- K is a **measured** level: 15 authored `packages/content-pack/src/seeds/*-k-fall-2026.ts` packs on CCSS-K graphs,
  phases `instruction → guided_practice → formative_check → reteach → independent_practice → transfer → summative`,
  interaction types `multiple_choice | tap | voice | narration | draw | drag_drop`, summatives carry rubrics
  (criteria with levels 1 Emerging / 2 Developing / 3 Secure), functioning-level variants
  `STANDARD | SUPPORTED | LOW_VERBAL | NON_VERBAL | PRE_SYMBOLIC` with per-activity `variants[level].{prompt,responseMode,supports}`.
- PreK (Claude's `twf6vb-integration`) is **observational**: `prek-observation/1` ladder
  `independent | prompted | partner_assisted | not_observed`, adult-recorded, only `aivo.<subject>.prek.*` skills;
  PreK baseline keeps `placement.gradeBand = "K", measuredBand = "PRE_K", status = "not_measured"`.
- Runtime band matrix: every tutor binds an exact K pack (`A/E` at K).
- Early tier theme ("Soft Meadow", `TIER_THEME_DATA_WARM.early`), `a11yFor(level)` hit targets 48/56/72/88/96.
- Access states `baseline-access-states/1` (B14); construct restriction `letter_sounds` refuses read-aloud.
- Completion receipt `delivery.state` `pending | retrying | delivered` (B11); never claim saved early.
- Adult review: `GET /api/learning/domain-reviews`, `POST /api/learning/domain-reviews/:responseId/decide` (B03/B04).
- No answer key is ever sent to the client (F01); stale task → 409 `SURFACE_TASK_CHANGED`.

## Screens

| id | screen | phase / source | backend need |
|---|---|---|---|
| K-L1 | Today (K home, resume card, ≤3 tutor cards) | persisted lesson session | existing |
| K-L2 | Learn (instruction, read-aloud, subtitles) | `instruction`, `narration` | K2 |
| K-L3 | Try together (touch-to-count overlay, Help me) | `guided_practice` | K2 (touch trace) |
| K-L4 | Check + feedback (no red marks; miss → reteach) | `formative_check`, `reteach` | K2 |
| K-L5 | Your turn: sort / draw (Done gated until a move) | `independent_practice`, `drag_drop`/`draw` | K2, C1 (ink persistence) |
| K-L6 | Say it (voice item; honest tap fallback) | `voice` | C3 (speech capture) |
| K-L7 | Use it somewhere new (transfer, try-at-home) | `transfer` | K5 |
| K-L8 | Show what you know (summative; no reveal; teacher will check) | `summative` + rubric | K3 |
| K-L9 | Lesson done (independent count; Saving… until delivered) | completion receipt | existing (B11) |
| K-L10 | K starting check (letter_sounds no read-aloud, break) | adaptive baseline | K1 |
| K-L11 | Do-it-together (PRE_SYMBOLIC facilitator ladder) | `PRE_SYMBOLIC` variant | K6 |
| K-A1 | Parent K progress (per-skill status + source, PreK panel kept separate, try at home) | progress projection | K4, K5 |
| K-A2 | Teacher rubric review (criteria × levels, concurrent-decision state) | domain reviews | K3 |

## Backend contracts requested (K1–K6)

- **K1 — K placement provenance.** Baseline/placement response for a K learner: `measuredBand: "K"`, per-subject
  `delivery_levels_status`, and `transitionedFromPreK: { at, prekObservationStatuses }` so the UI can show PreK
  history separately and never as K scores. (Related open item: B12 cross-graph PreK→K prerequisite.)
- **K2 — K lesson step payload.** Each served step exposes `phase`, `interaction`, the resolved functioning-level
  variant (`prompt`, `responseMode`, `supports[]`), `assetRefs` resolved to safe inline assets, and `taskId/version`;
  never `correct` flags. Answer submission accepts `touchTrace: { targetId, at }[]` for counting items. Response:
  `result: correct | incorrect | support`, `nextStepId` (reteach routing decided server-side).
- **K3 — rubric review payload.** Domain review rows for K summatives include `rubric.criteria[{ id, description,
  levels[{ score, label, descriptor }] }]`, the learner answer and the touch trace; decide body
  `{ criteria: [{ id, score }], decision: "confirm" | "needs_another_look" }`; 409 `review_already_decided` with
  `decidedBy` display name.
- **K4 — K progress projection.** `GET` per learner × subject: `skills[{ skillId, title, status: not_started |
  emerging | developing | secure, independentCount, supportedCount, teacherChecked }]`, `measuredAt`. Not θ,
  not a percentile, not a grade equivalent.
- **K5 — try-at-home transfer tasks.** List of transfer prompts per learner and an adult acknowledgement
  `POST { taskId, outcome: tried | not_yet }` (idempotent). Adult-reported; never moves mastery.
- **K6 — K facilitator observations.** Same ladder and rules as `prek-observation/1`, accepting K skill ids
  (`ccss-math.K.*` etc.) for `PRE_SYMBOLIC` variants, recorded as adult-reported, never folded into mastery.

## Code (this branch)

| Screen | Web (`apps/web/src/components/learner/kindergarten/`) | Native (`apps/mobile/src/components/kindergarten/`) |
|---|---|---|
| shared rules | `kModel.ts` | `kModel.ts` (byte-identical apart from the provenance comment; a node test enforces it) |
| K-L2…K-L8 | `KLessonStep.tsx` | `KLessonStepNative.tsx` (+ `KStageMeter.tsx`, `kStyles.ts`) |
| K-L9 | `KLessonComplete.tsx` | `KLessonCompleteNative.tsx` |
| K-L11 | `KFacilitatorObservation.tsx` | `KFacilitatorObservationNative.tsx` |
| K-A1 | `KParentProgress.tsx` | `KParentProgressNative.tsx` |
| K-A2 | `KRubricReview.tsx` | `KRubricReviewNative.tsx` |
| K-L1, K-L10 | reuse the existing learner home and baseline screens with K data (no new component) | same |

Copy: `learner.kindergarten.*` in all 10 catalogs of `apps/web/messages` and `apps/mobile/src/messages` (translated;
`pnpm i18n:audit` 0 findings, `pnpm i18n:call-sites` 0 defects).
Tests: `apps/web/.../kindergarten/kModel.test.ts`, `KScreens.test.tsx` (incl. every web locale renders with no intl
error); `apps/mobile/src/__tests__/kindergarten-model.test.ts`, `__tests__/components/kindergarten-screens.test.tsx`.

## Integration note for Claude Code

The components are presentational: they take data and async callbacks, return `KResult<T>`
(`{ ok: true, data } | { ok: false, status?, error?, decidedBy? }`) and own no fetching. They are **not mounted**
in any route, so route/journey inventories are unchanged. To integrate once the K backend lands:

1. **Serve K2 steps.** In the learner stage (`apps/web/src/components/learner/TutorStageClient.tsx`,
   `apps/mobile/src/screens/TutorStage.tsx`), when the session's planning band is `K`, map each served step to
   `KStep` and render `KLessonStep` / `KLessonStepNative`. Never put `correct` on a choice. `onSubmit` posts
   `submissionFor()` output (`stepId, taskId, taskVersion, choiceId, placements?, touchTrace?`) and returns
   `{ result, nextStepId }`; return `{ ok:false, status:409, error:"SURFACE_TASK_CHANGED" }` for a stale task so
   the screen reloads. The server picks reteach via `nextStepId`.
2. **Variants.** Resolve the activity's `adaptations.variants[functioningLevel]` server-side into `prompt`,
   `supports`, `functioningLevel`. `NON_VERBAL` counting items set `countTargets`. `PRE_SYMBOLIC` steps render
   `KFacilitatorObservation` instead of `KLessonStep`.
3. **Access.** Pass `voiceState` from `GET /api/assessment/baseline/access-modes` (`modes[speech].state`) and set
   `readAloudSuppressed` from the served item's `readAloudSuppressed`. Leave `voiceCapture` unset until C3 ships;
   voice items with choices then fall back to tapping, and free-response voice items (no choices) show a skip that calls `onSkip(stepId)`. The server should record those as unanswered, not incorrect. Pass `inkSurface` from the existing ink surface (F02) for `draw` items.
   Without it, Done stays disabled and the item shows `drawUnavailable`.
4. **Completion.** Render `KLessonComplete` with the step outcomes (`supported` = hint, partner or co-learning
   used) and the completion receipt `delivery.state`; poll or re-read it until `delivered`.
5. **Teacher review (K3).** Feed `KRubricReview` from `GET /api/learning/domain-reviews` rows for K summatives
   (needs rubric criteria + touch trace on the row). `onDecide` posts to `…/:responseId/decide`. Map a concurrent
   decision to `{ ok:false, status:409, decidedBy }`. Candidate mount: `TeacherTeachReview` (mobile) and the web
   teacher review page.
6. **Parent progress (K4/K5).** Mount `KParentProgress` on the parent learner detail page for K learners. `prek`
   comes from `GET /api/assessment/prek/observations` (`statuses`), only for learners who came up from PreK (K1).
   Pass `tryAtHome`/`onTryAtHome` only once K5 exists; omit them otherwise and the panel stays hidden.
7. **Facilitator (K6).** Pass `onSave` only when the K observation endpoint exists. Until then the screen shows
   "ask your teacher to record this one" and records nothing.
8. **When mounting** any of these in a route: add BFF allowlist entries, run `pnpm journeys:inventory:write`,
   `pnpm route:audit`, `pnpm destinations:audit`, `pnpm check:mobile-web-parity`, `pnpm mobile:parity:strict`, and
   keep both `kModel.ts` copies identical.
