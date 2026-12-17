# Antigravity Report: Learner Switch-On — B6.7 & D7 Client Half

- **Branch:** `antigravity/611-switch-on` (branched from `claude/611-switch-on` @ `93ebd191`)
- **Scope completed:**
  1. **B6.7 web & mobile half** (`switch-on/proposal-regulation-supports-delivery.md` §2.5 and §3.2 Tests 4 & 5, plus older-app `support_undeliverable` refusal UI).
  2. **D7 client half** (`switch-on/proposal-v2-eligibility.md` client assignments behind server-resolved `AIVO_FEATURE_LEARNER_EXPERIENCE_V2`, built after lead confirmation that D7 was approved and built by Devin).
- **Gate / boundary compliance:** No migration, no new route, no contract shape change outside approved B6.7 & D7 proposals, no PR opened, no GitHub Actions run, no staging or store build touched, zero native mobile files touched (OTA-safe), zero overlap with Devin's server/package files (`packages/pedagogy`, `packages/lesson-shell`, `services/brain-svc`, `services/learning-svc`, `services/ai-svc`, `apps/web/src/server/services/learner-stage-config.ts`).

## Commits

1. `91e29158` — `feat(learner): B6.7 regulation support capabilities and support_undeliverable refusal UI`
   - **Web & React Native capabilities:** `apps/web/src/lib/lesson-shell/clientCapabilities.ts` (`detectClientCapabilities`, `prepareClientCapabilities`) and `apps/mobile/src/lib/learnerPresentationAdapter.ts` (`mobileLessonClientCapabilities`) advertise `first_then: true` and `visual_timer: true` on both prepare and reconcile (`apps/web/src/lib/api/lesson-shell.ts`, `apps/web/src/lib/api/profile-visibility.ts`).
   - **Renderer verification:** Verified `LessonShellClient.tsx` → `<LessonRegulationSupports>` and `TutorStage.tsx` → `<LessonRegulationSupportsNative>` read `renderProfile.firstThen` and `renderProfile.visualTimer` booleans directly via `resolveRegulationSupports`, honour explicit `false` opt-out, render nothing when absent, and pause cleanly on break.
   - **Older-app `support_undeliverable` refusal UI:** `apps/web/src/lib/lesson-shell/useLessonSession.ts` recognizes `support_undeliverable` across HTTP refusal error code, `status: "support_unavailable"` with `reason: "support_undeliverable"` (or readiness `reasonCodes`), and direct `status: "support_undeliverable"`. Web (`LessonShellClient.tsx`, `LessonStateScreen.tsx`) and mobile (`TutorStage.tsx`, `apps/mobile/src/components/lessonShell.tsx`, `apps/mobile/src/lib/lessonShellSemantics.ts`) render calm adult-facing copy telling the adult to update the app or open the lesson on web across all 10 catalogs (`apps/web/messages/{en,ar,de,es,fr,hi,ja,ko,pt,zh}.json` + `docs/i18n/platform-i18n-matrix.json`).
   - **Tests 4 & 5:** Added `apps/web/src/components/learner/lesson-shell/RegulationSupportsDelivery.test.tsx` and `apps/mobile/src/__tests__/components/RegulationSupportsDeliveryNative.test.tsx`, plus capability and gate tests in `clientCapabilities.test.ts`, `profile-visibility.test.ts`, `LessonStateScreen.test.tsx`, and `learnerPresentationAdapter.test.tsx`.
2. `1e6dab42` — `docs(handoff): add Antigravity B6.7 web and mobile report`
3. `911850bd` — `feat(d7): wire web and mobile Learner Experience V2 client eligibility, capabilities, and workspace UI`
   - **D7-B1 bootstrap eligibility (fail-closed `false`, off by default):**
     - Web: extended `apps/web/src/lib/api/learner-stage.ts` with `getLearnerStageConfig()` and `getLearnerExperienceV2Enabled()` reading `GET /api/learner/stage-config` (`cache: "no-store"`, fail-closed `false`); passed learner-only tenant-resolved `learnerExperienceV2` from stage SSR (`apps/web/src/app/learner/(app)/stage/[tutorId]/page.tsx`) and refreshed safely in `LessonShellClient.tsx` without restarting active sessions.
     - Mobile: added `apps/mobile/src/lib/learnerExperienceFlags.ts` reading `flags.learnerExperienceV2` from `GET /api/bff/identity/api/users/me/flags` (`no-store`, fail-closed `false`) and wired it into `TutorStage.tsx`.
   - **D7-B2 / D7-B4 client capability handshake & rolling-deploy safety:**
     - Advertises `learner_experience_v2: true` and `supported_activity_contract: "v2"` on prepare and reconcile ONLY when server-resolved `learnerExperienceV2 === true` AND `mode !== "homework"` (homework stays V1).
     - Extended `legacyCapabilities()` in `apps/web/src/lib/api/lesson-shell.ts` to downgrade unrecognized V2 renderer keys on older `learning-svc` builds without dropping support capabilities; widened `reconcileLessonSupports` in `apps/web/src/lib/api/profile-visibility.ts` and updated `useLessonSession.ts` `reconcileSupports` to read current capabilities via ref (mid-session stable).
   - **D7-B3 / D7-B5 / D7-B6 V2 workspace & Muse scoring:**
     - Added shared zero-dependency `apps/web/src/lib/lesson-shell/v2Experience.ts` (`slotToV2Beat`, `V2_BEATS`, `learnerExperienceV2Capabilities`, `isNoScoreActivity`, `isV2ActivityStep`).
     - Added `data-activity-contract` / `data-activity-template` attributes on web `GeneratedActivityWorkspace.tsx` and rendered calm no-score copy (`savedWork. noScore`) for Muse `keyed_no_mastery` on both web (`GeneratedActivityWorkspace.tsx`) and mobile (`lessonShellGeneratedActivity.tsx`).
   - **D7 client tests:** Added `apps/web/src/lib/api/learner-stage.test.ts`, `apps/web/src/components/learner/lesson-shell/LearnerExperienceV2.test.tsx`, `apps/mobile/src/__tests__/components/LearnerExperienceV2Native.test.tsx`, plus rolling-deploy downgrade and reconcile assertions in `lesson-shell-legacy-prepare.test.ts` and `profile-visibility.test.ts`.
4. *(plus this updated report commit)*

## Failing-First Verification (before implementation edits)

### B6.7 failing-first runs
- **Web (`vitest run` on 4 files):** 3 failed, 1 passed (`7 failed | 48 passed` of 55) — `first_then` / `visual_timer` absent on prepare; `support_undeliverable` fell back to generic `ErrorState` / reading-aloud copy or threw `TypeError` in `LessonStateScreen`.
- **Mobile (`jest` on 3 files):** 2 failed, 1 passed — `first_then` / `visual_timer` absent from `mobileLessonClientCapabilities()` and `TutorStage` prepare; all 3 `support_undeliverable` refusal shapes failed (direct status crashed `<SystemStateCard>`).

### D7 failing-first runs
- **Web (`vitest run` on 3 files):** 3 failed — `learner-stage.test.ts` (`2/2` failed: `getLearnerStageConfig is not a function`), `lesson-shell-legacy-prepare.test.ts` (`1` failed: did not downgrade `learner_experience_v2` / `supported_activity_contract`), `LearnerExperienceV2.test.tsx` (failed: missing `v2Experience` module).
- **Mobile (`jest` on `LearnerExperienceV2Native.test.tsx`):** failed before implementation (missing `learnerExperienceFlags` module).

## Passing Verification Runs

| Suite / Check | Command | Result / Counts |
| --- | --- | --- |
| Web B6.7 + D7 + lesson-shell & stage regression suites | `pnpm --filter @aivo/web exec vitest run src/lib/api/learner-stage.test.ts src/lib/lesson-shell/clientCapabilities.test.ts src/lib/api/profile-visibility.test.ts src/lib/api/__tests__/lesson-shell-legacy-prepare.test.ts src/lib/api/__tests__/generated-actions-capability.test.ts src/lib/api/__tests__/lesson-shell-dual-typed-refusal.test.ts src/components/learner/lesson-shell/LessonStateScreen.test.tsx src/components/learner/lesson-shell/LessonShellPrepareRefusal.test.tsx src/components/learner/lesson-shell/RegulationSupportsDelivery.test.tsx src/components/learner/lesson-shell/LearnerExperienceV2.test.tsx src/components/learner/lesson-shell/GeneratedActions.access.test.tsx src/components/learner/stage/StructuralReturn.test.tsx src/app/learner/(app)/stage/[tutorId]/__tests__/stage-entry.test.tsx` | **PASS** — 13/13 files, **155/155 tests** (including 16/16 B6.7 Test 4 + 7/7 D7 web + 2/2 learner-stage + 38/38 legacy-prepare + 21/21 GeneratedActions + 2/2 StructuralReturn + 6/6 stage-entry) |
| `@aivo/learner-ui` full suite | `pnpm --filter @aivo/learner-ui test` | **PASS** — 24/24 files, **1,853/1,853 tests** |
| Mobile B6.7 + D7 + TutorStage & workspace Jest suites | `npx jest --config jest.config.cjs src/__tests__/components/learnerPresentationAdapter.test.tsx src/__tests__/components/RegulationSupportsNative.test.tsx src/__tests__/components/RegulationSupportsDeliveryNative.test.tsx src/__tests__/components/LearnerExperienceV2Native.test.tsx src/__tests__/components/lessonShellHostWiring.test.tsx src/__tests__/components/lessonShellGeneratedWorkspace.test.tsx` (in `apps/mobile`) | **PASS** — 6/6 suites, **72/72 tests** (including Test 5 B6.7 + 4/4 D7 mobile + 37/37 lessonShellGeneratedWorkspace) |
| Mobile node unit & contract suite | `npm test` (in `apps/mobile`) | **PASS** — **1,656/1,656 tests**, 0 failed, 0 skipped |
| Web TypeScript typecheck | `NODE_OPTIONS="--max-old-space-size=8192" pnpm --filter @aivo/web typecheck` | **PASS** — 0 errors |
| Mobile TypeScript typecheck | `npm run typecheck` (in `apps/mobile`) | **PASS** — 0 errors |
| Strict i18n audit & untranslated check | `pnpm run i18n:audit:strict && pnpm run i18n:untranslated:strict` | **PASS** — 0 findings (`P0=0 P1=0 P2=0 P3=0`), 0 missing, 0 empty, 0 EN-identical across 10 locales (29,320 keys) |
| Mobile i18n consumption check | `pnpm run mobile:i18n-consumption` | **PASS** — 119/119 screens localized, 0 regressions |
| Mobile/web parity check | `pnpm run check:mobile-web-parity` | **PASS** — 5 role groups checked |
| Feature-flag audit | `pnpm run feature-flag:audit` | **PASS** — 7,892 source files scanned, 0 findings (`P0=0 P1=0 P2=0 P3=0`) |
| OTA native-safety gate | `node scripts/ci/check-ota-native-safety.mjs --base origin/claude/611-switch-on --head HEAD` | **PASS** — 0 native-affecting changes (JS/asset-only under fingerprint policy) |

## What Was Not Run

- **Combined Devin + Antigravity live service integration:** Devin's branch (`devin/611-switch-on`) has not yet been merged into `claude/611-switch-on`. Both B6.7 and D7 client halves are verified against the exact shared contracts (`RenderProfile.firstThen`/`visualTimer`, `first_then`/`visual_timer`, `support_undeliverable`, `GET /api/learner/stage-config`, `GET /api/users/me/flags`, `learner_experience_v2`, `supported_activity_contract: "v2"`, `generated-activity/v2`, `slotToV2Beat`, and Muse `keyed_no_mastery`) with zero overlapping file edits so the lead can merge both branches cleanly and verify them end-to-end.
- **Full monorepo test matrix:** Did not run unrelated backend service suites (`services/*`), full `apps/web` Vitest suite across non-lesson-shell directories, or full `apps/mobile` 300+ file Jest suite outside the targeted B6.7 + D7 + TutorStage + node contract suites.
- **Live browser / Maestro E2E, staging deploy, GitHub Actions, or store build:** Not run per handoff rules.
