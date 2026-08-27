# Frontend architecture & file map (grounded in repo tree @main)

## Verified existing anchors
- apps/web/src/app/learner/(app)/ — learner shell: page, classwork, homework/[assignmentId], quizzes, rewards, settings, special-needs, stage/[tutorId], calm. New learner routes join this group and its layout/pin gates.
- apps/web/src/app/parent/ — home, learners/[learnerId]/{brain-profile, learning-profile, progress, team, gradebook, curriculum…}, privacy/{consent,export,delete}. New parent surfaces extend these; digest + supports + plan-changes are new siblings.
- apps/web/src/app/(staff)/ — staff + learners groups for teacher surfaces.
- apps/web/src/app/{caregiver,therapist}/ — care-team shells (relationship scope already enforced).
- apps/platform-admin/src/app/platform/ — console shell; intel/ already exists → Adaptive Intelligence Ops lives at platform/intel/* beside tutor-ops, generation-health, ai-governance (adjacent to Model Operations, never merged).
- apps/mobile/App.tsx + apps/mobile/src/ — Expo app for phone/AIVO Pad parity.
- Brand: packages/brand (tokens), fonts already vendored (fredoka/nunito woff2 in app/fonts). Use tokens — no raw hex in production code.

## Component hierarchy (per screen)
Route/Layout → Feature Screen → { Context bar · Data/State boundary · Feature sections (domain components + AIVO primitives) · Drawers/Sheets · Action/Receipt region }. Business policy stays out of visual components: typed view models in, typed intents out; mutations via existing API adapters/server actions with source-state envelopes.

## Shared additions (only genuinely shared)
- packages/…/adaptive-states: state vocabulary types + chip token mapping (03-STATE-VOCABULARY).
- packages/…/plan-view-models: TodayPlanItemVM, WhyThisVM, ReviewOutcomeVM, SupportEfficacyVM — shared web/mobile.
No server secrets, no authorization, no policy in shared client packages.

## Rules honored from the repo
Strict TS, server/client boundaries, existing auth/tenant seams, i18n message catalogs (no embedded user-facing English), 44×44 targets, reduced motion, focus management, no color-only meaning.
