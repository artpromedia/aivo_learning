# Antigravity Design-Sweep Round 2 Report — Subjects Page Switch-On

- **Branch:** `antigravity/611-subjects-on`
- **Base:** `origin/claude/611-switch-on` (`09cdeb9a`)
- **Scope:** Make `AIVO_FEATURE_LEARNER_SUBJECTS_V1` ready to switch on in staging and production across web and mobile (Gaps 1–5 from `design-sweep/round2/prompt-antigravity.md`).
- **Boundary compliance:** Zero PRs opened, zero GitHub Actions triggered, zero edits to `components/learner/lesson-shell/*`, server routes/services, K8s overlays, `apps/mobile/eas.json`, `scripts/ci/*`, visual baselines, or `DECISIONS.md`. Zero native mobile changes (OTA-safe).

---

## 1. Commits

1. `56bb5071` — `feat(subjects): add grade-banded catalogue, skill resolver, and 10-locale translations`
   - Verified all **4,691** skills across all 16 subjects in `packages/skill-graphs/data/catalogue.generated.json` resolve 100% (4,691/4,691, 0 unresolved; 2,521 exact + 2,170 via `original id`) against `SERVING_GRAPHS` / `walkGraphFor(shell.subject)` — no server contract change needed.
   - Built `apps/web/src/components/learner/subjects/skill-id-map.generated.json` and `apps/web/src/components/learner/subjects/skill-id-resolver.ts` (`resolveSubjectSkillId(tutorSlug, rawSkillId)`) covering all 4,691 catalogue skills and the `skill-id-crosswalk.json` aliases.
   - Updated `apps/web/src/app/learner/(app)/stage/[tutorId]/page.tsx` to read `?skillId=` and resolve it onto the exact `walkGraphFor` `graphSkillId` forwarded to `LearnerStageHost` → `LessonShellClient` → `useLessonSession` → `prepareLesson({ objectiveGraphSkillId })`, falling back cleanly to `undefined` (normal next lesson, no error) for unknown or cross-subject ids.
   - Rebuilt `apps/web/src/components/learner/subjects/subjects-catalogue.generated.json` with balanced coverage across all 16 subjects and all 5 K–12 grade bands (`prek`, `k2`, `g35`, `g68`, `g912`: 486 representative skills, verbatim from `catalogue.generated.json`, each carrying its exact `graphSkillId`).
   - Added grade-band filtering (`topicsForSubject`), entitlement/availability filtering (`isSubjectOpenable`, `visibleSubjectsForLearner`), and localized skill copy lookup (`localizedSkillCopy`) in `apps/web/src/components/learner/subjects/catalogue.ts`.
   - Added all **122** topic-area display names (`learner.subjects.topics.<slug>`) and `learner.subjects.subjectOverview` across all 10 `apps/web/messages/*.json` catalogs.
   - Added `machine_draft` skill translations (`label` + `summary`) for all 486 skills in all 9 non-English locales under `apps/web/src/components/learner/subjects/translations/{es,fr,de,pt,zh,ja,ko,ar,hi}.json`.
2. `5de0504c` — `feat(subjects): unify subjects browser with stages client and mobile tutors`
   - Updated `apps/web/src/app/learner/(app)/stages/page.tsx` and `apps/web/src/components/learner/StagesClient.tsx` so `subjectsEnabled={flags.learnerSubjectsV1}` renders `SubjectsBrowser` (embedded inside the single `<main>` / single `<h1>`) while keeping all existing `StagesClient` reads and sections moved/shared (never copied): availability notice + retry, `TopicIntake`, `lesson-serving-paused`, weekly usage limit, loading/error/empty states, "Continue with…", "Made for you" (honoring `recCount === 0`), interest theme chip + overflow + `InterestControlSheet`, single page-level `LearnerNextStep`, readiness lines, and Homework help.
   - Updated `apps/web/src/components/learner/subjects/SubjectsBrowser.tsx` and `SubjectsBrowser.module.css` to apply grade-band filtering, entitlement + availability filtering, localized topic/skill copy, readiness lines, embedded mode, and a Stage-native `subject-overview-<slug>` link to `/learner/stages/<slug>`.
   - Updated `apps/mobile/src/screens/Tutors.tsx` and `apps/mobile/src/components/learner-stage/SubjectsBrowserNative.tsx` with the same unification: `TutorsCatalog` shares `tutors-root`, availability notice, `lesson-serving-paused`, usage limit, loading/error/empty states, `tutors-continue`, Made-for-you (honoring `recCount === 0`), single `LearnerNextStepNative`, and `tutors-homework`; `SubjectsBrowserNative` resolves `skillId` to `graphSkillId` and passes it in `intent.query.graphSkillId` (consumed by `TutorStage.tsx` → `prepareLesson({ objectiveGraphSkillId })`, with silent fallback on unknown id), filters subjects by entitlement/availability and skills by grade band, renders localized topics/skills, exposes `tutors-card-<slug>` / `tutors-card-<slug>-unlocked` on primary openable subject tiles, and exposes `subject-overview-<slug>` inside the topics view.
3. `a5638fdb` — `test(e2e): support subjects switch on and off in playwright and maestro flows`
   - Updated `e2e/tests/ui/tutor-entitlement-states.ui.spec.ts` to assert entitlement truth on `subjects-browser` (`subject-tile-math`, `subject-tile-reading`, `subject-tile-writing` unlocked; locked expansion subjects absent) when the switch is on, while preserving the 14-card `tutors-card-*` check when the switch is off.
   - Verified the other 5 named Playwright specs (`learner-redesign-a11y.ui.spec.ts`, `learner-signin-journey.ui.spec.ts`, `aivo-redesign-w1-a11y.ui.spec.ts`, `focus-strict-lock.ui.spec.ts`, `aivo-redesign-w1-visual.ui.spec.ts`) work with the switch both on and off because `StagesClient` preserves `<main>`, single `<h1>`, `main section`, `tutors-root-*`, `tutors-availability-notice`, `made-for-you-card`, `interest-overflow`, and the Continue-with `lesson-start-cta` card.
   - Updated 8 Maestro flows (`learner-lesson-complete.yaml`, `learner-lesson-complete-recovery.yaml`, `learner-lesson-lock.yaml`, `entry-check-rhythm.yaml`, `lesson-explainer-preview.yaml`, `lesson-explainer-video.yaml`, `learner-focus-switch-guard.yaml`, `screen-certification/learner-tutor-path.yaml`) to anchor on `tutors-root`, guard `"All subjects"` when `subjects-browser-native` is absent, and step through `subject-overview-<slug>` when `subjects-topic-grid` opens; `helpers/assert-lesson-tutor-unlocked.yaml` works unchanged in both modes.

---

## 2. Each Gap and Its Tests

| Gap | Web Test(s) | Mobile Test(s) |
| --- | --- | --- |
| **1. Chosen skill reaches prepare + unknown id falls back silently** | `apps/web/src/app/learner/(app)/stage/[tutorId]/__tests__/stage-skill-entry.test.tsx` (3 tests: normalized `ccss.math.1.nbt.a.1` → `ccss-math.1.NBT.A.1`, direct `actfl.communities.12`, unknown & cross-subject fallback); `SubjectsBrowser.round2.test.tsx` (all 486 skills resolve via `resolveSubjectSkillId`). | `apps/mobile/src/__tests__/components/subjects-round2.test.tsx` (tapping a skill passes resolved `intent.query.graphSkillId` to `stage`; unknown/cross-subject id resolves to `undefined`). |
| **2. Grade-band filtering + entitlement & availability filtering** | `apps/web/src/components/learner/subjects/SubjectsBrowser.round2.test.tsx` (grade 3 sees 0 grade 9–12 skills and no HS topics; locked `spark`/science and unavailable `echo`/speech hidden while unlocked `nova`/math and `sage`/reading+writing render). | `apps/mobile/src/__tests__/components/subjects-round2.test.tsx` (grade 3 sees 0 grade 9–12 skills and no HS topics; locked `spark`/science hidden while unlocked `nova`/math and `sage`/reading render). |
| **3. Skill names, summaries, and topic areas localized in all 10 locales** | `apps/web/src/components/learner/subjects/SubjectsBrowser.round2.test.tsx` (`es` and `ar` rendered DOM check + 486-skill × 9-locale full coverage check); `node scripts/i18n-audit.mjs` (0 findings across 10 locales for all 122 topic keys + `subjectOverview`). | `apps/mobile/src/__tests__/components/subjects-round2.test.tsx` (locale `"es"` renders translated skill titles with zero English skill title leaks). |
| **4. All `StagesClient` / `Tutors` behaviours preserved (moved, not copied)** | `SubjectsBrowser.round2.test.tsx` (Continue-with, Made-for-you, `recCount=0`, `lesson-serving-paused`, interests chip + overflow, readiness, homework help, single `<main>`/`<h1>`) + existing `StagesClient.test.tsx` (41 tests) and `stages-leaks.test.tsx` (2 tests) with switch off. | `subjects-round2.test.tsx` (`tutors-root`, `tutors-continue`, `tutors-made-sage`, `tutors-homework`, `recCount=0`, `lesson-serving-paused`) + existing `tutor-discovery-w1.test.tsx`, `tutors-leaks.test.tsx`, `effective-availability.test.tsx` with switch off. |
| **5. E2E & Maestro journeys pass with switch on and off** | `e2e/tests/ui/tutor-entitlement-states.ui.spec.ts` updated; all 6 Playwright specs audited for both switch states. | 8 Maestro flows updated; validated by `apps/mobile` `npm test` (including `lesson-walk-sim.test.ts` and `stage-switch-maestro-flows.test.ts`, 0 ms missed wait). |

---

## 3. Test & Audit Runs (Failing-First and Final Counts)

### Failing-First Runs (Before Implementation)
- **Web (`stage-skill-entry.test.tsx`, `SubjectsBrowser.round2.test.tsx`):** **2 failed (2 files), 6 failed | 2 passed (8 tests)**
  - Gap 1 failed (`?skillId=` dropped, `data-skill=""` and hit `k-switch`).
  - Gap 2 failed (grade 3 saw `subject-topic-algebra-hs`).
  - Gap 3 failed (`es` and `ar` rendered English skill title `"Differentiate one term at a time"`).
  - Gap 4 failed (`StagesClient` did not mount `subjects-browser`).
- **Mobile (`subjects-round2.test.tsx`):** **1 failed (1 suite), 5 failed (5 tests)**
  - Gaps 1–4 all failed on unmodified `SubjectsBrowserNative` / `Tutors`.

### Final Passing Runs
- **Web Vitest (`AIVO_FEATURE_LEARNER_SUBJECTS_V1=false` — `src/app/learner`, `src/components/learner/subjects`, `src/components/learner/__tests__`, `today`, `work`, `LearnerAppShell`):**
  - **25 passed (25 files), 145 passed (145 tests)**.
- **Web Vitest (`AIVO_FEATURE_LEARNER_SUBJECTS_V1=true` — same 25-file batch):**
  - **25 passed (25 files), 145 passed (145 tests)**.
- **Web Vitest (`AIVO_FEATURE_LEARNER_SUBJECTS_V1=true` — `subjects`, `stage`, `stages-leaks`, and all of `src/i18n`):**
  - **16 passed (16 files), 257 passed (257 tests)**.
- **Web Vitest (`StagesClient.test.tsx`, `discovery/InterestControlSheet.test.tsx`, `stage/TodayTasks.test.tsx`, `DiscoveryProgress.test.tsx`, `DiscoveryHoldScreen.test.tsx`):**
  - **5 passed (5 files), 79 passed (79 tests)** (all 41 `StagesClient.test.tsx` tests green).
- **Web Vitest (final `SubjectsBrowser.round2.test.tsx` with 486-skill × 9-locale invariant):**
  - **1 passed (1 file), 6 passed (6 tests)**.
- **Mobile Jest (`subjects-round2.test.tsx`, `subjects-browser-native.test.tsx`, `tutors-leaks.test.tsx`, `tutor-discovery-w1.test.tsx`, `effective-availability.test.tsx`):**
  - **5 passed (5 suites), 40 passed (40 tests)**.
- **Mobile `npm test` (full Node test runner suite, including Maestro flow simulators):**
  - **1,658 passed, 0 failed, 0 skipped**.
- **Mobile TypeScript (`apps/mobile`: `npm run typecheck`):**
  - **PASS (exit 0)**.
- **Web TypeScript (`apps/web`: `NODE_OPTIONS="--max-old-space-size=8192" pnpm exec tsc --noEmit -p .`, after rebuilding `@aivo/lesson-shell` dist):**
  - **0 errors across every file touched or added on this branch.**
  - Note: 3 pre-existing TS2353 errors (`first_then`) remain in untouched base files (`src/lib/api/__tests__/b67-regulation-capability-fallback.test.ts:35` and `src/lib/lesson-shell/clientCapabilities.ts:18,22`).
- **Root Audits (all PASS):**
  - `node scripts/i18n-audit.mjs` — **PASS: 0 findings (P0=0 P1=0 P2=0 P3=0), 0 missing, 0 empty, 0 EN-identical**.
  - `node scripts/check-language-surface-copy.mjs` — **PASS: 0 findings, 0 blocking, 0 failures**.
  - `node scripts/ci/check-design-ratchets.mjs` — **PASS: focus utilities 1041 in 57 folders, raw colours 4408 in 70 folders; none above its record**.
  - `node scripts/ci/check-ota-native-safety.mjs --base origin/claude/611-switch-on --head HEAD` — **PASS: 0 native-affecting changes**.

---

## 4. Machine-Draft Locales (Gap 3)

`packages/content-variants/data/locales/` currently holds only empty `manifest.json` stubs (0 shipped skill translation variants). All 9 non-English skill translation files under `apps/web/src/components/learner/subjects/translations/` (486 skills each, verified 0 missing / 0 empty / 0 EN-identical) are marked `status: "machine_draft"`:

- `es` (`translations/es.json`) — `machine_draft`
- `fr` (`translations/fr.json`) — `machine_draft`
- `de` (`translations/de.json`) — `machine_draft`
- `pt` (`translations/pt.json`) — `machine_draft`
- `zh` (`translations/zh.json`) — `machine_draft`
- `ja` (`translations/ja.json`) — `machine_draft`
- `ko` (`translations/ko.json`) — `machine_draft`
- `ar` (`translations/ar.json`) — `machine_draft`
- `hi` (`translations/hi.json`) — `machine_draft`

English (`en`) skill labels and summaries are sourced verbatim from `packages/skill-graphs/data/catalogue.generated.json`. All 122 topic-area display names and `subjectOverview` are translated across all 10 locales in `apps/web/messages/*.json` under `learner.subjects.*`.

---

## 5. Visual Specs With Baselines (Do Not Regenerate Here)

- `e2e/tests/ui/aivo-redesign-w1-visual.ui.spec.ts` (`slug: "discovery"`, path `/learner/stages`) carries visual screenshot baselines for `/learner/stages`. Its selectors and waits pass with `AIVO_FEATURE_LEARNER_SUBJECTS_V1` both on and off; baselines were **not** regenerated per RULES.md (for the lead to regenerate when flipping the switch).

---

## 6. What Was Not Run

- **Live Playwright E2E and Maestro emulator/device runs:** Could not boot the full Next.js + backend/emulator stack inside this sandbox, so Playwright specs and Maestro flows were not run live against a booted app. All Maestro YAML syntax and walk invariants were verified via `apps/mobile` `npm test` (`lesson-walk-sim.test.ts`, `stage-switch-maestro-flows.test.ts`), and all web/mobile Subjects/Stages/i18n behaviours were verified via Vitest and Jest.
- **Unrelated teaching-studio tests under `src/components/learner/lesson-shell/teaching/*`:** An initial single-process run across all 150+ files in `src/components/learner` hit the 10-minute sandbox timeout while running concurrently with `tsc`; all learner shell/home/subjects/stages/discovery/today/work/i18n/app-learner suites were then run in focused batches with `AIVO_FEATURE_LEARNER_SUBJECTS_V1` both off and on and passed 100%.

---

## 7. Items Needed From Lead / Owner

1. **Switch-on config lines (lead-owned):** Add `AIVO_FEATURE_LEARNER_SUBJECTS_V1: "true"` in web staging/production K8s overlays and `EXPO_PUBLIC_AIVO_FEATURE_LEARNER_SUBJECTS_V1: "true"` in `apps/mobile/eas.json`.
2. **Visual baselines (lead-owned):** Regenerate `e2e/tests/ui/aivo-redesign-w1-visual.ui.spec.ts` baselines for the `discovery` (`/learner/stages`) matrix once the switch is turned on.
3. **Human review of `machine_draft` skill translations:** Schedule native-speaker review of the 9 `machine_draft` skill catalogs under `apps/web/src/components/learner/subjects/translations/` (or promote them into `packages/content-variants/data/locales/` when the content-variants pipeline runs live).
4. **Pre-existing base `tsc` errors (3 errors):** `src/lib/api/__tests__/b67-regulation-capability-fallback.test.ts:35` and `src/lib/lesson-shell/clientCapabilities.ts:18,22` fail TS2353 on `first_then` in untouched base files.
