# Antigravity Report: Learner Switch-On — B6.7 Web & Mobile Half

- **Branch:** `antigravity/611-switch-on` (branched from `claude/611-switch-on` @ `93ebd191`)
- **Scope completed:** B6.7 web and mobile half (`switch-on/proposal-regulation-supports-delivery.md` §2.5 and §3.2 Tests 4 & 5, plus older-app `support_undeliverable` refusal UI).
- **Scope intentionally held:** D7 client half — not started; waiting on the lead's notice that the owner approved Devin's `switch-on/proposal-v2-eligibility.md`.
- **Gate / boundary compliance:** No migration, no new route, no contract shape change, no PR opened, no GitHub Actions run, no staging or store build touched, zero native mobile files touched (OTA-safe).

## Commits

- `91e29158` — `feat(learner): B6.7 regulation support capabilities and support_undeliverable refusal UI`
  - **Web & React Native capabilities:** `apps/web/src/lib/lesson-shell/clientCapabilities.ts` (`detectClientCapabilities`, `prepareClientCapabilities`) and `apps/mobile/src/lib/learnerPresentationAdapter.ts` (`mobileLessonClientCapabilities`) now advertise `first_then: true` and `visual_timer: true` on both prepare and reconcile (`apps/web/src/lib/api/lesson-shell.ts`, `apps/web/src/lib/api/profile-visibility.ts`). Typed additively (`ClientCapabilities & { first_then?: boolean; visual_timer?: boolean }`) so it compiles cleanly both before and after Devin's service half adds those keys to `@aivo/pedagogy` `CLIENT_CAPABILITIES`.
  - **Renderer verification:** Confirmed `apps/web/src/components/learner/lesson-shell/LessonShellClient.tsx` → `<LessonRegulationSupports>` (`packages/learner-ui/src/RegulationSupports.tsx`) and `apps/mobile/src/screens/TutorStage.tsx` → `<LessonRegulationSupportsNative>` (`apps/mobile/src/components/RegulationSupportsNative.tsx`) read `renderProfile.firstThen` and `renderProfile.visualTimer` booleans directly via `resolveRegulationSupports`, honour explicit `false` opt-out, render nothing when absent, and pause cleanly on break.
  - **Older-app `support_undeliverable` refusal UI:** `apps/web/src/lib/lesson-shell/useLessonSession.ts` recognizes `support_undeliverable` across HTTP refusal error code, `status: "support_unavailable"` with `reason: "support_undeliverable"` (or readiness `reasonCodes`), and direct `status: "support_undeliverable"`. Web (`LessonShellClient.tsx`, `LessonStateScreen.tsx`) and mobile (`TutorStage.tsx`, `apps/mobile/src/components/lessonShell.tsx`, `apps/mobile/src/lib/lessonShellSemantics.ts`) render calm adult-facing copy telling the adult to update the app or open the lesson on web — never a blank lesson, crash, or clinical jargon — localized across all 10 catalogs (`apps/web/messages/{en,ar,de,es,fr,hi,ja,ko,pt,zh}.json`, plus updated `docs/i18n/platform-i18n-matrix.json`).
  - **Tests 4 & 5:** Added `apps/web/src/components/learner/lesson-shell/RegulationSupportsDelivery.test.tsx` and `apps/mobile/src/__tests__/components/RegulationSupportsDeliveryNative.test.tsx`, plus capability and gate tests in `clientCapabilities.test.ts`, `profile-visibility.test.ts`, `LessonStateScreen.test.tsx`, and `learnerPresentationAdapter.test.tsx`.
- *(plus this report commit)*

## Failing-First Verification (before implementation edits)

Every new assertion failed on unmodified `claude/611-switch-on` before implementation edits:

- **Web (`vitest run` on 4 files):** 3 failed, 1 passed (`7 failed | 48 passed` of 55)
  - `clientCapabilities.test.ts`: 2 failed (`first_then` / `visual_timer` were `undefined` on web and React Native)
  - `LessonStateScreen.test.tsx`: 1 failed (`support_unavailable` + `support_undeliverable` fell back to generic reading-aloud copy)
  - `RegulationSupportsDelivery.test.tsx`: 4 failed (missing `first_then` / `visual_timer` on prepare; HTTP `support_undeliverable` fell back to generic `ErrorState`; `support_unavailable` + `reason: "support_undeliverable"` showed generic copy; direct `status: "support_undeliverable"` threw `TypeError` in `LessonStateScreen`)
- **Mobile (`jest` on 3 files):** 2 failed, 1 passed
  - `learnerPresentationAdapter.test.tsx`: 1 failed (`first_then` / `visual_timer` absent from `mobileLessonClientCapabilities()`)
  - `RegulationSupportsDeliveryNative.test.tsx`: 4 failed, 1 passed (missing `first_then` / `visual_timer` on prepare; all 3 `support_undeliverable` refusal shapes failed, with direct status crashing `<SystemStateCard>`)

## Passing Verification Runs

| Suite / Check | Command | Result / Counts |
| --- | --- | --- |
| Web B6.7 + lesson-shell regression suites | `pnpm --filter @aivo/web exec vitest run src/lib/lesson-shell/clientCapabilities.test.ts src/lib/api/profile-visibility.test.ts src/lib/api/__tests__/lesson-shell-legacy-prepare.test.ts src/lib/api/__tests__/generated-actions-capability.test.ts src/lib/api/__tests__/lesson-shell-dual-typed-refusal.test.ts src/components/learner/lesson-shell/LessonStateScreen.test.tsx src/components/learner/lesson-shell/LessonShellPrepareRefusal.test.tsx src/components/learner/lesson-shell/RegulationSupportsDelivery.test.tsx src/lib/lesson-shell/__tests__/placementDeferred.test.tsx` | **PASS** — 9/9 files, **120/120 tests** (including 16/16 in `RegulationSupportsDelivery.test.tsx` across all 10 locales + prepare/reconcile + Test 4) |
| `@aivo/learner-ui` full suite | `pnpm --filter @aivo/learner-ui test` | **PASS** — 24/24 files, **1,853/1,853 tests** (including 8/8 in `RegulationSupports.test.tsx`) |
| Mobile B6.7 + TutorStage Jest suites | `npx jest --config jest.config.cjs src/__tests__/components/learnerPresentationAdapter.test.tsx src/__tests__/components/RegulationSupportsNative.test.tsx src/__tests__/components/RegulationSupportsDeliveryNative.test.tsx src/__tests__/components/lessonShellHostWiring.test.tsx` (in `apps/mobile`) | **PASS** — 4/4 suites, **31/31 tests** (including Test 5 served-response render, prepare/reconcile capabilities, break pause/resume, omitted/false absence, and all 3 `support_undeliverable` refusal shapes) |
| Mobile node unit & contract suite | `npm test` (in `apps/mobile`) | **PASS** — **1,656/1,656 tests**, 0 failed, 0 skipped |
| Web TypeScript typecheck | `NODE_OPTIONS="--max-old-space-size=8192" pnpm --filter @aivo/web typecheck` | **PASS** — 0 errors |
| Mobile TypeScript typecheck | `npm run typecheck` (in `apps/mobile`) | **PASS** — 0 errors |
| Strict i18n audit & untranslated check | `pnpm run i18n:audit:strict && pnpm run i18n:untranslated:strict` | **PASS** — 0 findings (`P0=0 P1=0 P2=0 P3=0`), 0 missing, 0 empty, 0 EN-identical across all 10 locales (29,320 keys) |
| Mobile i18n consumption check | `pnpm run mobile:i18n-consumption` | **PASS** — 119/119 screens localized, 0 regressions |
| Mobile/web parity check | `pnpm run check:mobile-web-parity` | **PASS** — 5 role groups checked |
| OTA native-safety gate | `node scripts/ci/check-ota-native-safety.mjs --base origin/claude/611-switch-on --head HEAD` | **PASS** — 0 native-affecting changes (JS/asset-only under fingerprint policy) |

## What Was Not Run

- **Combined Devin + Antigravity live service integration:** Devin's branch (`devin/611-switch-on`, owning `packages/pedagogy`, `packages/lesson-shell`, `services/brain-svc`, and `services/learning-svc`) has not been merged yet. Tests 4 and 5 build real `PrepareLessonResponse` payloads through `packages/lesson-shell`'s `deriveAdaptationProfile` and `renderProfileSchema` extended with the agreed B6.7 optional boolean contract (`firstThen`, `visualTimer`), so the lead can run both halves together directly after merging.
- **Full monorepo test matrix:** Did not run unrelated backend service suites (`services/*`), full `apps/web` Vitest suite across non-lesson-shell directories, or full `apps/mobile` 300+ file Jest suite outside the targeted B6.7 + TutorStage + node contract suites.
- **Live browser / Maestro E2E, staging deploy, GitHub Actions, or store build:** Not run per handoff rules.
- **D7 client half:** Held pending lead confirmation that the owner approved `switch-on/proposal-v2-eligibility.md`.
