# Scratch Pad Architecture

The scratch pad is AIVO's core learner work surface: handwriting, stylus input,
drawing, annotation, math scratch work, ELA writing, science diagrams, and
subject-specific scratch work across **all 14 tutors** — not a standalone
drawing toy. Every session is owned by a lesson or standalone practice context,
adapts to the learner profile, persists vector strokes, and feeds tutor
feedback + mastery evidence.

## Layering

```
┌────────────────────────────────────────────────────────────────────┐
│ @aivo/scratch-pad (packages/scratch-pad) — pure shared domain      │
│  mode registry (19) · template registry (20) · stroke model        │
│  canvas reducer (undo/redo/confirmed clear) · adaptation resolver  │
│  confidence-aware recognition policy · local recognizer            │
│  autosave payloads (seq-idempotent) · handwriting glyph sets       │
│  SVG preview renderer · analytics sanitizer · coverage matrix      │
├────────────────────────────────────────────────────────────────────┤
│ Clients                                                            │
│  web  apps/web/src/components/learner/scratch-pad/                 │
│        ScratchPadCanvas (Pointer Events, pressure/tilt, palm       │
│        rejection, template guides, typed + tap-to-place            │
│        alternatives, RTL/left-handed/reduced-motion)               │
│        ScratchPadSurface (tutor-stage beat mount)                  │
│        ScratchPadPractice (standalone practice tool)               │
│  mobile apps/mobile/src/components/ScratchPadCanvasNative.tsx      │
│        (react-native-svg, SwitchScan targets, same reducer)        │
├────────────────────────────────────────────────────────────────────┤
│ APIs (identical contract)                                          │
│  canonical  services/learning-svc  /api/learning/scratch-pad/*     │
│  BFF        apps/web/src/app/api/learn/scratch-pad/*  (dev/PGlite) │
├────────────────────────────────────────────────────────────────────┤
│ Persistence                                                        │
│  packages/db scratch_pad_* tables (migration 0152)                 │
│  web mirror  apps/web migrations/0037 (artifacts inline)           │
│  artifacts   private bucket / local fallback, tenant+learner keys  │
├────────────────────────────────────────────────────────────────────┤
│ Integrations                                                       │
│  ai-svc prompt protocol → open_scratchpad (mode/template/policy)   │
│  tutor-svc surface-submit → process scoring + session feedback     │
│  mastery-svc observe (gated: scored + confident/confirmed only)    │
│  audit chain (SCRATCH_PAD_*) · review-event ledger · analytics     │
└────────────────────────────────────────────────────────────────────┘
```

## Session lifecycle (lesson runtime integration)

1. Tutor plans an `open_scratchpad` command (`buildScratchpadCommand`,
   `packages/tutor-surface-protocol`) carrying `scratchPadMode`,
   `scratchPadTemplate`, and `recognitionPolicy`; the stageplan builder also
   emits deterministic show-your-work beats for math/science/ELA-writing
   topics (`services/learning-svc/src/services/stageplan-builder.ts`).
2. The beat adapter direct-renders `scratchpad` surfaces
   (`apps/web/src/lib/tutor-stage/beatAdapter.ts`); `ScratchPadSurface`
   opens a durable session (`POST /sessions`) linked to lesson/beat/surface.
3. The learner draws/writes/types; autosave flushes seq-numbered deltas every
   ~4s. Replays are no-ops against the `(session, page, seq)` ledger, so
   leaving, resuming, and offline retry never lose or duplicate work.
4. Submit merges pages, persists the vector JSON artifact + SVG preview,
   runs policy-gated recognition, and returns counts + a confidence band.
5. The beat runner converts the result into a turn signal (visible work =
   engagement credit — mirrors `@aivo/scoring` `scoreProcess`); tutor-svc
   `surface-submit` scores process evidence and posts tutor feedback back to
   the session; low-confidence recognition can never flip visible work to
   incorrect.
6. Mastery evidence is emitted only for `scored` policy with a confident
   deterministic result or a human confirmation (`scratch-pad-mastery.ts`),
   idempotent by session id.

## Clinical and educational boundary

The scratch pad supports educational handwriting practice, fine-motor
practice, visual-motor coordination, expression, and learning access. It
**never** claims to diagnose or treat motor disorders, dysgraphia, dyspraxia,
autism, ADHD, or any disability. Insights derive exclusively from the fixed
`EDUCATIONAL_INSIGHT_KEYS` set in `packages/scratch-pad/src/handwriting.ts`
("needs more space between lines", "forms numbers more consistently with
tracing support", "may need additional adult support", "consider discussing
with a teacher or qualified professional") — clinical phrasing is
structurally impossible because insight surfaces can only reference that
enum. Rubrics are typed `scoresPenmanship: false`.

## Recognition guardrails

`decideRecognitionOutcome` (`packages/scratch-pad/src/recognition.ts`):

| Band (confidence) | Scoring | Assistive | Next step |
|---|---|---|---|
| recognized (≥0.85) | only under `scored` policy | yes | accept |
| uncertain (≥0.5) | never | yes | ask learner to confirm |
| not_recognized (≥0.2) | never | no | tutor follow-up |
| human_review_recommended (<0.2) | never | no | ask adult to confirm |

`mayMarkIncorrect` is true **only** for `scored` + `recognized`; learner or
adult confirmation is the only other path (`canRecordIncorrect`). Local
recognition is honest: typed text and tap-placed labels are deterministic
(0.88–0.98); raw ink is *not* pretend-OCRed — it returns ≤0.35 so the flow
routes to confirmation. Math ink may delegate to math-recognizer-svc.

## Plan-tier neutrality

`resolveAdaptation()` takes the learner profile, mode, and template — the
subscription plan is deliberately not an input. Free, Pro, Premium, and
Enterprise learners get identical scratch pad personalization for any
subject they can access.

## Delivery matrix

| ID | Surface | Frontend | Mobile | Backend | DB entities | Storage | Permission rule | Tests | Status |
|---|---|---|---|---|---|---|---|---|---|
| SP-01 | Shared domain package | — | — | — | — | — | — | `packages/scratch-pad/src/__tests__/*` (42) | done |
| SP-02 | DB schema + migrations | — | — | `@aivo/db` | `scratch_pad_sessions/pages/strokes/artifacts/activity_links/recognition_results/feedback/exports/review_events` | — | — | covered via route tests | done |
| SP-03 | Canonical APIs | — | — | `services/learning-svc/src/routes/scratch-pad.ts` | all SP-02 | `lib/scratch-pad-storage.ts` (S3/local, tenant+learner keys) | `lib/scratch-pad-access.ts` (relationship-aware) | `tests/scratch-pad-routes.test.ts` (8) | done |
| SP-04 | BFF mirror APIs | `apps/web/src/app/api/learn/scratch-pad/**` | — | `apps/web/src/server/services/scratch-pad/service.ts` | web `scratch_pad_*` (0037) | inline artifact rows | `canParticipate` + review ledger | e2e `learner-scratch-pad.spec.ts` (10) | done |
| SP-05 | Web canvas + lesson stage | `ScratchPadCanvas/ScratchPadSurface/ScratchPadPractice`, `beatAdapter`, `TutorSurfaceRenderer` | — | — | — | — | learner scope via APIs | web vitest suite + e2e | done |
| SP-06 | Mobile canvas + review | — | `ScratchPadCanvasNative`, `LearnerSurfaces`, `LearnerWork` | — | — | — | same APIs | mobile node:test (48) incl. read-parity | done |
| SP-07 | Review surfaces | `parent/learners/[id]/work`, `teacher/students/[id]/work`, `ScratchPadWorkReview` | `LearnerWork` | history/preview/feedback APIs | review_events | preview stream | `canParticipate` / teacher link; views ledgered | e2e parent/teacher tests | done |
| SP-08 | Tutor/AI integration | — | — | `tutor-surface-protocol`, ai-svc `prompt_builder.py`, tutor-svc normalizer + `surfaceSubmit`, `stageplan-builder` | — | — | service token | protocol vitest (12), ai-svc pytest (126), learning-svc suite (111) | done |
| SP-09 | Mastery evidence | — | — | `lib/scratch-pad-mastery.ts` (+ recognize/confirm wiring) | — | — | scored+confirmed gate | route tests | done |
| SP-10 | i18n (10 locales, RTL) | `messages/*.json` (101 keys × 10) | shared catalogs | — | — | — | — | `pnpm i18n:audit` P0=0 P1=0 | done |
| SP-11 | Analytics + events | `@aivo/events` scratchpad_* + `sanitizeAnalyticsPayload` | — | audit chain + event bus | — | — | counts only, no stroke data | sanitizer unit tests | done |
| SP-12 | Offline | web outbox kinds `scratchpad.autosave/submit` | native same-seq retry | idempotent ledger | scratch_pad_strokes | — | — | autosave replay tests (unit + e2e) | done |
