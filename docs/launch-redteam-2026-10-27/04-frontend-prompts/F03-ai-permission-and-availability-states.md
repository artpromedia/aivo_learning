# [F03] AI permission, availability and rate-limit states in learner and parent surfaces

## Gaps closed
- G-007 (frontend half) Learner surfaces must render the typed "guardian permission required" refusal
- G-026 (frontend half) Hosted-AI kill switch must render an honest unavailable state
- G-025 (frontend half) Per-learner rate limit must render a calm wait state
- G-005/G-006 (frontend half) Features unavailable because a processor is not registered (Speech Buddy, images, photo homework) render honestly

## Prerequisites
- B08 merged (consent and processor errors). B10 merged (rate limit). Final API shapes, as they reach the browser through `/api/bff/tutor/...`, `/api/bff/homework/...` and web BFF routes unchanged:
```
403 { "code": "ai.guardian_permission_required", "learnerId": "<uuid>", "purpose": "third_party_ai" | "ai_personalization" }
503 { "code": "ai.processor_unavailable", "feature"?: "speech_buddy" | "image" | "vision" }
503 { "code": "ai.temporarily_unavailable" }
429 { "code": "ai.learner_rate_limited", "retryAfterSeconds": <int> }   + Retry-After header
429 { "code": "ai.quota_exhausted" }   (existing tenant cap)
```
- Human decision D-01 decides which features are unavailable at launch; build every state regardless.

## App and routes
- apps/web learner: tutor stage and chat (`tutorTurn` in `apps/web/src/lib/api/index.ts:1090` and its components), homework (`apps/web/src/components/learner/homework/HomeworkWorkspace.tsx`, `HomeworkChatPanel.tsx`), Speech Buddy entry points (grep `speech`/`SpeechBuddy` under `apps/web/src/components/learner`).
- apps/web parent: learner settings/permissions page where guardian consent is managed (grep `consent` under `apps/web/src/app/parent` and `components/parent`).
- apps/mobile: `src/screens/TutorStage.tsx`, `Homework.tsx`, `HomeworkSession.tsx`, `Tutors.tsx`.

## Context
After B08, AI calls for a learner without guardian permission for third-party AI processing return a typed 403 instead of silently sending data to vendors. Today the UI treats any non-200 as a generic error. Learners are 3 to 18, many neurodivergent; the learner copy must be short, calm, never blaming, and must not mention consent law or vendors. Parents need a clear path to review and grant permission. Learners are on Chromebooks, tablets and phones; parents mostly on phones.

## Files to read first
1. `apps/web/src/lib/api/index.ts` (`tutorTurn` and homework functions; how errors map into `Result`)
2. `apps/web/src/components/learner/homework/HomeworkWorkspace.tsx`, `HomeworkChatPanel.tsx`
3. Learner tutor stage components (grep `tutorTurn(` call sites)
4. `apps/web/src/components/states/*`
5. `packages/learner-ui`, `packages/stage-ui` (learner-facing primitives)
6. Parent consent UI (grep `hasActiveConsent|consent` in `apps/web/src/components/parent`)
7. `apps/mobile/src/screens/TutorStage.tsx`, `HomeworkSession.tsx`
8. `apps/web/messages/en.json` (copy key conventions)

## Required changes
1. Map the five codes into the existing `Result` error union in `apps/web/src/lib/api/index.ts` (add a typed `aiCode` field; do not change URLs or request bodies).
2. Learner surfaces (tutor chat, homework chat, photo homework, Speech Buddy), per code:
   - `ai.guardian_permission_required`: replace the AI panel with a calm card. Title "Your helper is resting". Body "A grown-up needs to say yes before your helper can talk with you. You can still do your lessons." Primary button "Go to my lessons" (to learner home). No retry button. Notify-parent is handled server-side; do not add a client call.
   - `ai.processor_unavailable` with `feature`: hide the entry point for that feature on the learner home and stage (do not show a disabled button). If reached directly: Title "This isn't ready yet", Body "Let's try something else.", button "Go to my lessons".
   - `ai.temporarily_unavailable`: Title "Your helper is taking a break", Body "Try again in a little while. Your lessons still work.", buttons "Go to my lessons" and "Try again".
   - `ai.learner_rate_limited`: inline in the chat, not a full replacement: "Let's take a short break. You can ask again in {minutes} minute(s)." Disable the send button with a countdown from `retryAfterSeconds`; re-enable automatically.
   - `ai.quota_exhausted`: same as temporarily unavailable.
3. Parent surface: on the learner's settings or permissions page, if the parent's learner has no third-party AI permission, show a notice. Title "AI helper needs your permission". Body "{LearnerName}'s AI tutor and homework helper use AI services from our providers. Review what is shared and choose whether to allow it." Button "Review and decide" linking to the existing consent management flow for that learner (if no such flow exists for this purpose, link to the existing consent page and report the gap; do not build a new consent writer, consent writes go through the existing server action that mirrors to governance).
4. Mobile: the same states in `TutorStage`, `HomeworkSession`, `Homework`, `Tutors` using existing mobile components and copy keys.
5. Add every string to all 10 `apps/web/messages/*.json` files (English in non-English files is acceptable for launch if marked for translation per repo convention) and to the mobile i18n source.

## Design constraints
- Use existing design tokens from `packages/design-tokens` and shared learner components from `packages/learner-ui` / `packages/stage-ui`. Do not introduce new colors, spacing values, or one-off components.
- Accessibility: state cards move focus to their heading; countdown is not announced every second (announce once at start and once when re-enabled via `aria-live="polite"`); no motion when `prefers-reduced-motion`; minimum 44px touch targets on learner surfaces; contrast AA using existing tokens; icon-only controls have labels.
- Reduced cognitive load on learner cards: one sentence body, at most two actions, no jargon.
- Responsive: must work at 360px, 768px, and 1280px widths.

## Do not
- Do not modify API clients outside `apps/web/src/lib/api/` or change request shapes.
- Do not add dependencies.
- Do not show vendor names, legal terms, or error codes to learners.
- Do not write consent from the learner app.

## Tests to write
- `apps/web/src/lib/api/__tests__/ai-error-codes.test.ts`: each code maps to the typed error.
- Component tests for each learner state in the tutor chat and homework panel (`*.test.tsx` next to the components): renders copy, focus on heading, countdown re-enables send.
- Parent notice component test.
- Playwright `e2e/tests/ui/learner-ai-states.ui.spec.ts`: route `/api/bff/tutor/**` responses to each code and assert the state; one axe check per state.
- Mobile: `apps/mobile/src/__tests__/ai-states.test.tsx`.

## Verification
```
pnpm --filter @aivo/web typecheck && pnpm --filter @aivo/web lint && pnpm --filter @aivo/web test
cd apps/mobile && npm test
cd e2e && npx playwright test tests/ui/learner-ai-states.ui.spec.ts --project=ui-chromium
node scripts/check-learner-safety.mjs
node scripts/i18n-audit.mjs
pnpm ci:design-system
```
Manual checklist: as a learner whose guardian has not granted permission, open the tutor; confirm the resting card and that lessons still open. As the parent, open the learner's settings and follow "Review and decide". Send 31 chat messages quickly on staging and confirm the break countdown.

## Definition of done
- Verification passes.
- Screenshots of each state at 360, 768, 1280 attached to the PR (learner web, parent web, one mobile capture per state).
- No learner surface shows a generic error for any of the five codes.

## Report back
State what was changed, what was not changed and why, and any new gap discovered while working.
