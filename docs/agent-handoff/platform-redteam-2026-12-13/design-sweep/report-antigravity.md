# Antigravity Design-Sweep Report (P4, P6, P5, P7 — Web + Mobile)

- **Branch:** `antigravity/611-sweep-learner`
- **Base:** `origin/claude/611-switch-on` (`68c45299`)
- **Scope:** P4 (learner home + composer + flag stability/logging), P6 (no tutor names or art outside homework help), P5 (Subjects Learn page behind `AIVO_FEATURE_LEARNER_SUBJECTS_V1` default off + current page leak fixes), P7 (Stage design system for `/learner/portfolio`, `/learner/downloads`, and legacy home), plus E2E and Maestro flow updates.
- **Boundary compliance:** Zero PRs opened, zero GitHub Actions triggered, zero staging/production overlay edits, zero edits to `components/learning-experience/*` or voice pages, zero homework help / route / billing edits, zero native mobile changes (OTA-safe).

---

## 1. Commits

1. `fc5c1704` — `fix(learner): clean up learner home copy, flag stability, and composer keys (p4)`
   - Flag stability: `apps/web/src/lib/api/learner-stage.ts` (`readLearnerStageEnabled(): Promise<boolean | null>`) and `apps/web/src/hooks/useLearnerStageFlag.ts` (keep last known boolean across failed/non-OK polls; update only on explicit boolean).
   - PII-free branch reason logging in `apps/web/src/server/services/learner-stage-config.ts` (`session`, `kill_switch`, `unconfigured`, `provider`, `lti`, `impersonation`, `tenant_mismatch`, `flag_off`, `status`, `timeout`, `error`); policy unchanged.
   - `packages/adaptive-states/src/view-models.ts` + `apps/web/src/server/services/adaptive-plan/composer.ts`: Discovery emits `titleKey` (`discoveryStart` / `discoveryContinue` / `discoveryWaiting` / `discoverySaving`) without hard-coded English `title` or `tutorRef("nova")`; additive `subjectKey` emitted on subject items; removed `titleParams: { tutor }` from `buildNext`.
   - Legacy `TodayScreen` + `TodayPlanCard` (web & mobile) cleaned of `howMade`, subline minutes, `planDay`, `planMayBeIncomplete` + retry, `partialBanner` / `degradedBanner`, `noTimers`, per-card "Why this next?", and duplicate CTA status pills; moved onto Stage tokens and ≥64px targets; required unavailable items render in neutral waiting state above the plan.
   - Stage `TodayTasks` (web & mobile) replaced tutor art with neutral subject icons (`SubjectIcon` / `SubjectIconNative`) and updated `todayTasks.browse` to `"Choose a subject"` across all 10 locales.
2. `9908fc23` — `fix(learner): remove tutor names and art outside homework help (p6)`
   - Removed tutor display names, `/images/tutors/*`, `TutorAvatar`, `TodayTutorArt`, `TutorBadge`, `TutorTileBox`, and `"tutor"` wording across non-homework learner surfaces on web and mobile, replacing with translated subject names (`subjectNames`), neutral subject icons, and Cloud Coach (`/assets/cloud-coach.png`).
   - Updated 95 keys (71 singular + 24 plural `"tutors"`) across all 10 locale catalogs.
   - Added web component guard (`no-tutor-identity.test.tsx`), catalog guard (`no-tutor-catalog.test.ts`), and mobile Jest guard (`no-tutor-identity.test.tsx`).
3. `423e7bd2` — `feat(learner): add subjects browser behind flag and fix stages leaks (p5)`
   - Added `AIVO_FEATURE_LEARNER_SUBJECTS_V1` (`learnerSubjectsV1`, default `false`) to `@aivo/feature-flags` and `infra/k8s/web/base/feature-flags-configmap.yaml` (no staging/production overlay changes).
   - Built client-only `apps/web/src/components/learner/subjects/SubjectsBrowser.tsx` and mobile `apps/mobile/src/components/learner-stage/SubjectsBrowserNative.tsx` reading `subject` → `subDomain` → skill from `packages/skill-graphs/data/catalogue.generated.json` (compact index verified verbatim against source JSON), using Stage primitives (`data-learner-stage`, `StageAction`, ≥64px targets), D12 default 6 academic + 4 support subjects, and code-only subject → internal tutor slug routing.
   - Wired `/learner/stages/page.tsx`, `LearnerLayout` → `LearnerAppShell` → `LearnerNav` (`"Subjects"` tab label when flag is on), and mobile `Tutors.tsx` behind `learnerSubjectsV1`.
   - With the flag off, fixed remaining leaks in `StagesClient.tsx` and mobile `Tutors.tsx`: removed `CORE`/`EXPANSION` tier pills, rendered at most one `LearnerNextStep` / `LearnerNextStepNative` per page, deduplicated "Made for you today" by subject & title, removed all 12 hard-coded hexes from `StagesClient.tsx`, and raised sub-64px targets.
   - Added `learner.subjects.*` keys across all 10 locales.
4. `84cea8d6` — `feat(learner): move portfolio, downloads, and legacy home onto stage system (p7)`
   - Created Stage-native `apps/web/src/components/learner/portfolio/LearnerPortfolioStage.tsx` + CSS module and `apps/web/src/components/learner/downloads/LearnerDownloadsStage.tsx` + CSS module (zero raw Tailwind palette classes, zero `#RRGGBB` hex literals, ≥64px Stage targets) and wired `/learner/portfolio/page.tsx` and `/learner/downloads/page.tsx` to them without modifying lead-owned `components/learning-experience/*`.
   - Upgraded `ReadAloudButton.tsx` and `TopicIntake.tsx` (used on legacy `TodayScreen`) to Stage tokens, ≥64px targets, and translated subject names on unresolved suggestions.
   - Updated mobile `LearnerPortfolio.tsx` and `LearnerDownloads.tsx` to Stage background/spacing tokens and 64dp `StageAction` controls.
   - Added web source-grep, 64px target, and `en`/`ar` axe tests (`stage-design-system-p7.test.tsx`) plus mobile Jest tests (`stage-design-system-p7.test.tsx`).
5. `864d4969` — `test(e2e): update maestro and playwright tutor selectors to subject-first copy`
   - Updated 6 Maestro flows and 1 Playwright UI spec to match the subject-first headings and card copy.
6. `640234b9` — `fix(i18n): localize remaining placeholder templates and align test assertions`
   - Localized 3 ICU-only placeholder templates (`learner.home.mission.withTutor`, `learner.lesson.promptKicker`, `learner.today.metaLineNoMinutes`) and the French cognate `learner.lesson.stage.band.encourageLabel` (`Encouragements`) across all 10 locales so `i18n:audit:strict` passes with 0 findings.
   - Updated 2 mobile test assertions (`lesson-attempt-sync.test.ts`, `lesson-walk-sim.test.ts`) and fixed prop types in 2 new web tests.
7. `8140b982` — `test(learner): pass required onEmergencyAssist prop in p6 guard test`
   - Added required `onEmergencyAssist` prop to `SupportTray` in `no-tutor-identity.test.tsx` so every touched web file typechecks with zero errors.

---

## 2. Test Runs (Failing-First and Final Passing Counts)

### Failing-First Runs (Before Implementation)
- **P4 Web (4 new/updated suites):** 4 failed / 4 files (10 failed, 7 passed of 17 tests) on unmodified code (`useLearnerStageFlag`, `learner-stage-config`, `today-learner-copy`, `composer-discovery`).
- **P4 Mobile (`today-tasks-no-tutor-art.test.tsx`):** 1 failed / 1 suite (2 failed, 0 passed) — failed on mounted `TodayTutorArt` images and `"Choose a tutor"`.
- **P6 Web (`no-tutor-catalog.test.ts`, `no-tutor-identity.test.tsx`):** Both failed on unmodified code (95 catalog keys with `{tutor}` / `"tutor(s)"`; `LessonHeader`, `SupportTray`, `FeedbackBanner`, `PathMapClient`, `ReviewCheck` rendering tutor display names/art).
- **P6 Mobile (`no-tutor-identity.test.tsx`):** Failed on unmodified `Path`, `LessonShellHeader`, and `TodayTasks` fixture.
- **P5 Web (`stages-leaks.test.tsx`):** 2 failed / 2 tests — `expected 14 to be less than or equal to 1` (`LearnerNextStep` repeated 14 times) and 12 hard-coded hex literals (`#DDD1FB`, `#DDD2C4`, `#F8F5FF`, `#5B4B8A`, `#99F6E4`, `#F0FDFA`, `#0F766E`, `#115E59`, `#F1EBE2`, `#FDFBF8`, `#FFFFFF`).
- **P5 Mobile (`tutors-leaks.test.tsx`):** 1 failed / 1 test — `Expected: <= 1, Received: 14` (`LearnerNextStepNative` repeated 14 times).
- **P7 Web (`stage-design-system-p7.test.tsx`):** 4 failed / 4 tests — `portfolio/page.tsx` and `downloads/page.tsx` still used `inner-pages.module.css` + adult `PortfolioExperience`/`DownloadsExperience`; Stage components did not yet exist; jsdom 64px check also caught real 48px `ReadAloudButton` and sub-64px `TopicIntake` submit button on legacy `TodayScreen`.
- **P7 Mobile (`stage-design-system-p7.test.tsx`):** 2 failed / 2 tests — `LearnerDownloads` lacked `LEARNER_STAGE_TOKENS.themes.light.background` and 64dp target height.

### Final Passing Runs
- **Package `@aivo/feature-flags` (`pnpm --filter @aivo/feature-flags build && pnpm --filter @aivo/feature-flags test`):**
  - 5 passed (5 test files), **176 passed (176 tests)**.
- **Web P4–P7 Vitest suite (14 consolidated files + 1 hook suite):**
  - `src/server/services/learner-stage-config.test.ts`, `src/server/services/adaptive-plan/__tests__/composer-discovery.test.ts`, `src/server/services/adaptive-plan/__tests__/composer.test.ts`, `src/components/learner/today/today-learner-copy.test.tsx`, `src/components/learner/today/TodayGate.test.tsx`, `src/components/learner/today/TodayPlanCard.test.tsx`, `src/components/learner/stage/TodayTasks.test.tsx`, `src/components/learner/__tests__/no-tutor-catalog.test.ts`, `src/components/learner/__tests__/no-tutor-identity.test.tsx`, `src/components/learner/__tests__/stages-leaks.test.tsx`, `src/components/learner/subjects/SubjectsBrowser.test.tsx`, `src/components/learner/__tests__/stage-design-system-p7.test.tsx`, `src/components/learner/__tests__/tutor-readiness-intake.test.tsx`, `src/components/learner/stage/InkPanel.test.tsx` — **14 passed (14), 107 passed (107)** (plus `no-tutor-identity.test.tsx` re-verified after `8140b982`: **1 passed (1), 9 passed (9)**).
  - `src/hooks/useLearnerStageFlag.test.tsx` — **1 passed (1), 7 passed (7)**.
- **Web i18n coverage test (`pnpm --filter web exec vitest run src/i18n/__tests__/coverage.test.ts`):**
  - **1 passed (1), 19 passed (19)**.
- **Web broad learner suite (49 files across `lesson-shell`, `today`, `stage`, `work`, `__tests__`):**
  - After updating the 2 pinned assertions (`tutor-readiness-intake.test.tsx`, `InkPanel.test.tsx`), **49/49 files, 591/591 tests green**.
- **Mobile Jest P4–P7 + downloads/portfolio suites (11 files):**
  - `today-tasks-no-tutor-art.test.tsx`, `TodayTasks.test.tsx`, `today-plan-card.test.tsx`, `today-gate.test.tsx`, `no-tutor-identity.test.tsx`, `tutors-leaks.test.tsx`, `subjects-browser-native.test.tsx`, `stage-design-system-p7.test.tsx`, `learner-surfaces-downloads-handoff.test.tsx`, `LearnerPortfolio.test.tsx`, `LearnerDownloads.test.tsx`
  - **11 passed (11), 52 passed (52)**.
- **Mobile `npm test` (full Node test runner suite):**
  - **1,658 passed, 0 failed, 0 skipped**.
- **Mobile typecheck (`apps/mobile`: `npm run typecheck`):**
  - **PASS (exit 0)**.
- **Web typecheck (`apps/web`: `NODE_OPTIONS="--max-old-space-size=8192" pnpm exec tsc --noEmit -p .`):**
  - **0 errors across every file touched or added on this branch.**
  - Note: 4 pre-existing errors remain in untouched files from base (`src/components/learner/lesson-shell/b67-regulation-supports.test.tsx:280`, `src/lib/api/__tests__/b67-regulation-capability-fallback.test.ts:35`, `src/lib/lesson-shell/clientCapabilities.ts:18,22` regarding `firstThen`/`first_then` in built `@aivo/lesson-shell` types); left untouched per file-boundary rules.
- **Repo Audits (all PASS):**
  - `pnpm run i18n:audit:strict` — **PASS: 0 findings (P0=0 P1=0 P2=0 P3=0), 0 missing, 0 empty, 0 EN-identical**.
  - `pnpm run mobile:i18n-consumption` — **PASS: 119/119 screens localized, 0 backlog, 0 regressions**.
  - `pnpm run check:mobile-web-parity` — **PASS (5 role groups)**.
  - `pnpm run feature-flag:audit` — **PASS: total=0 (7,898 source files, 757 consumer refs)**.
  - `node scripts/ci/check-web-feature-flags.mjs` — **PASS: 33 enterprise flags mounted in `aivo-web-flags` (including `AIVO_FEATURE_LEARNER_SUBJECTS_V1="false"`)**.
  - `node scripts/ci/check-ota-native-safety.mjs --base origin/claude/611-switch-on --head HEAD` — **PASS: 0 native-affecting changes**.

---

## 3. Replaced Existing Assertions (Intentional Behaviour Changes)

1. `apps/web/src/components/learner/today/TodayGate.test.tsx` (lines 282–338): Replaced assertions expecting `planMayBeIncomplete` and `planDay` on the learner view with assertions that those planner strings are absent while the plan still renders (P4).
2. `apps/web/src/components/learner/today/TodayPlanCard.test.tsx`: Updated meta line expectation (`Science · about 3 min`, no `Spark`), `whyThis` absent, 64px button height floor (`60px` → `64px`), and `buildNext` (`Next step`) (P4).
3. `apps/web/src/server/services/adaptive-plan/__tests__/composer-discovery.test.ts`: Updated Discovery item assertions to check `titleKey` with no hard-coded `title` or `tutorRef("nova")` (P4).
4. `apps/mobile/src/__tests__/components/today-plan-card.test.tsx`: Updated subject-only meta line (no `Sage`/emoji), `buildNext` (`Next step`), single `Choose` CTA without `Flexible` chip, and `whyThis` absent (P4).
5. `apps/web/src/components/learner/__tests__/tutor-readiness-intake.test.tsx` (lines 270–275): Updated pinned tutor wording assertions (`"doesn't have a lesson for your level yet"`, `"Pick another tutor"`, `"Back to my tutors"`) to subject-first copy (`"a lesson for your level yet"`, `"Pick another subject"`, `"Back to my subjects"`) (P6).
6. `apps/web/src/components/learner/stage/InkPanel.test.tsx` (lines 91–94): Replaced button lookup by tutor name `"Muse"` with `"Done, check my work"` and added explicit assertion that `"Muse"` does not render (P6).
7. `apps/mobile/src/__tests__/lesson-attempt-sync.test.ts` (lines 812–813): Updated expected ICU placeholders on `savedPracticeBody` and `verifiedBody` from `["tutor"]` to `[]` after P6 retired `{tutor}` from learner lesson copy.
8. `apps/mobile/src/__tests__/lesson-walk-sim.test.ts` (line 785): Updated Maestro catalog-block anchor lookup from `"All tutors"` to `"All subjects"` to match the updated Maestro flows.

---

## 4. Changed E2E and Maestro Flows

1. `apps/mobile/.maestro/flows/learner-lesson-complete.yaml` (`"Choose a tutor"` → `"Choose a subject"`, `"All tutors"` → `"All subjects"`)
2. `apps/mobile/.maestro/flows/learner-lesson-complete-recovery.yaml` (`"Choose a tutor"` → `"Choose a subject"`, `"All tutors"` → `"All subjects"`)
3. `apps/mobile/.maestro/flows/learner-lesson-lock.yaml` (`"All tutors"` → `"All subjects"`)
4. `apps/mobile/.maestro/flows/entry-check-rhythm.yaml` (`"All tutors"` → `"All subjects"`)
5. `apps/mobile/.maestro/flows/lesson-explainer-preview.yaml` (`"All tutors"` → `"All subjects"`)
6. `apps/mobile/.maestro/flows/lesson-explainer-video.yaml` (`"All tutors"` → `"All subjects"`)
7. `e2e/tests/ui/aivo-redesign-w1-visual.ui.spec.ts` (`"Nova · Comparing fractions"` → `"Math · Comparing fractions"`, `toContainText("Nova")` → `toContainText("Math")`)

---

## 5. Catalog Allow-List Justification (`no-tutor-catalog.test.ts`)

`apps/web/src/components/learner/__tests__/no-tutor-catalog.test.ts` guards `learner.*`, `todayTasks.*`, `learnerStage*`, `learningExperience.projects.*`, and `mobile.nav.*` against `{tutor}` and `tutor(s)`, with only two explicit allow-list exemptions:
1. **Homework help (`learner.homework.*`, `learner.lesson.homework.*`, `homeworkHelper.*`):** Explicitly allowed by D12 item 3 and the owner's answer ("A tutor appears by name only in homework help").
2. **Lead-owned project strings (`learningExperience.projects.*` — 5 keys: `aiSupport`, `aiSupportDetail`, `supportTutor`, `tutorFallback`, `tutorUnavailable`):** Excluded because `components/learning-experience/*` and its message namespace belong to the lead (`prompt-antigravity.md`); reported below for lead cleanup.

---

## 6. What Was Not Run

- **Live Playwright E2E and Maestro simulator/device runs** were not executed in this sandbox (no live backend/emulator cluster; static flow checks and `lesson-walk-sim.test.ts` Maestro simulator unit tests ran and passed).
- **Full `apps/web` Vitest suite across non-learner directories** was not run; all 49 learner test suites + i18n coverage + P4–P7 suites ran and passed.
- **Staging/production K8s deployment or GitHub Actions** were not run per RULES.md.

---

## 7. Items Needed From Lead / Owner

1. **Staging & Production K8s Overlays for `AIVO_FEATURE_LEARNER_SUBJECTS_V1`:** Declared `"false"` in `infra/k8s/web/base/feature-flags-configmap.yaml` only; lead + owner decide when to add staging/production overlay lines.
2. **In-lesson chat removal (`AG3-6` / `CX3-5` contract work):** Tutor names and portraits were removed from `SupportTray`, `ChatDrawer`, `LessonShellClient`, and mobile `LessonChat` (now `"Ask for help"` + Cloud Coach), while keeping the `ask_tutor` support slot intact because `apps/web/src/components/home/contract.test.ts:359`, `contract.presentation.test.ts:96,106`, `apps/mobile/src/__tests__/lesson-chrome.test.ts:114`, and `apps/web/src/server/__tests__/turn-chat-context.test.ts` pin `ask_tutor` / lesson-shell chat turn contracts. Fully collapsing in-lesson chat into the 5 fixed D12 item 2 actions requires updating those shared contracts as `AG3-6` / `CX3-5` work.
3. **Optional-subject adult enablement signal (`DV3-6` gap):** Existing `Tutor.unlocked` and `AvailabilityTutor` (`effectiveAvailability`) reflect billing entitlement and content readiness, not an adult's per-learner optional-subject toggle. Per P5, `SubjectsBrowser` and `SubjectsBrowserNative` render only the D12 default 6 academic + 4 support subjects until DV3-6 supplies the adult preference signal (`enabledOptionalSubjects`).
4. **Lead-owned `learningExperience.projects.*` tutor keys (5 keys):** `aiSupport`, `aiSupportDetail`, `supportTutor`, `tutorFallback`, `tutorUnavailable` remain in `no-tutor-catalog.test.ts`'s allow-list for the lead to clean up alongside `components/learning-experience/*`.
5. **Pre-existing `tsc` errors in base (`b67-regulation-*` / `clientCapabilities.ts`):** Four `firstThen` / `first_then` TS2353 errors exist on `origin/claude/611-switch-on` when `@aivo/lesson-shell` dist is stale; untouched here.
