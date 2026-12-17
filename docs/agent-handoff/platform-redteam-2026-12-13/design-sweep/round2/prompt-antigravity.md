# Antigravity: make the Subjects page ready to switch on

Read `../RULES.md` first; it applies in full. The owner, 17 Dec: "nothing should be off we are
transitioning completely". `AIVO_FEATURE_LEARNER_SUBJECTS_V1` goes on in staging and production in
the same push to #611 as this work. It cannot go on as built: the lead found the gaps below.

```
git fetch origin && git switch -c antigravity/611-subjects-on origin/claude/611-switch-on
```
Push only to `antigravity/611-subjects-on`. No pull request, no Actions. Report to the lead.

Your files: `components/learner/subjects/*`, `StagesClient.tsx`, `app/learner/(app)/stages/*`,
`app/learner/(app)/stage/*` (only to read the skill), `LearnerNav.tsx`, `LearnerAppShell.tsx`,
mobile `components/learner-stage/SubjectsBrowserNative.tsx` and `screens/Tutors.tsx`, the e2e and
Maestro flows named below. Codex is building the D7 web client in `components/learner/lesson-shell/*`
in parallel: stay out of it.

## The gaps (each needs a test that fails on today's code)
1. **The chosen skill is dropped.** `SubjectsBrowser` sends the learner to
   `/learner/stage/<slug>?skillId=<id>`, and nothing reads `skillId`, so the learner gets whatever
   lesson comes next. Prepare already accepts `objectiveGraphSkillId`
   (`services/learning-svc/src/routes/lesson-shell.ts`, around line 3364; client type in
   `apps/web/src/lib/api/lesson-shell.ts`). Pass the skill through on web and native. First check
   that the catalogue's ids (`actfl.communities.12` and the like, from
   `packages/skill-graphs/data/catalogue.generated.json`) are ids `walkGraphFor(subject)` resolves; if
   some are not, map them with `packages/skill-graphs/data/skill-id-crosswalk.json`. If neither
   works for a subject, stop and tell the lead: that would be a contract change. A test proves the
   chosen skill reaches prepare; another proves an unknown id falls back to the normal next lesson
   with no error shown.
2. **Every grade's skills are shown to every learner** (524 skills in 16 subjects, with no grade
   filter). Show the learner's grade band, and the neighbouring band where the catalogue says so, and
   only subjects the learner can open (the entitlement and availability reads `StagesClient` already
   uses). A test with a grade 3 learner finds no grade 9–12 skill.
3. **Skill names and summaries are English only**, read straight from the generated JSON. Look for
   existing translated skill variants first (`scripts/i18n/content-translate.mjs` treats skills as
   content with `machine_draft` variants; check where they are stored). Use them where they exist;
   draft the rest with that tool's dry-run path or by hand, in all ten locales, and list in your
   report which locales are machine drafts. Subject and topic-area names use the existing
   `subjectNames` and `learner.subjects.*` keys. A test switches the locale and finds no English
   skill name.
4. **Nothing the current page does may be lost.** Keep "Continue with…", "Made for you" (with the
   recCount rule the lead just fixed: zero means none), the paused-lessons state, entitlement and
   readiness states, interests, and homework help. Move them from `StagesClient`; do not copy them.
   The `StagesClient` tests keep passing with the switch off, and the same behaviours are tested
   with it on.
5. **Journeys.** Update every e2e spec and Maestro flow that walks `/learner/stages` or the mobile
   Learn tab so it passes with the switch on (it must also still pass off, while the switch exists):
   `e2e/tests/ui/learner-redesign-a11y.ui.spec.ts`, `learner-signin-journey.ui.spec.ts`,
   `aivo-redesign-w1-a11y.ui.spec.ts`, `focus-strict-lock.ui.spec.ts`,
   `tutor-entitlement-states.ui.spec.ts`, `aivo-redesign-w1-visual.ui.spec.ts`, and the Maestro
   flows that use `tutors-*` ids (`learner-lesson-complete.yaml`, `learner-lesson-lock.yaml`,
   `entry-check-rhythm.yaml`, `lesson-explainer-*.yaml`, `learner-focus-switch-guard.yaml`,
   `learner-lesson-complete-recovery.yaml`, `helpers/assert-lesson-tutor-unlocked.yaml`,
   `screen-certification/learner-tutor-path.yaml`). A visual spec with baselines: list it, do not
   regenerate baselines; the lead does.

## Not yours
The switch lines (web overlays and `apps/mobile/eas.json`, where native reads
`EXPO_PUBLIC_AIVO_FEATURE_LEARNER_SUBJECTS_V1` at build time): the lead adds them. Server code: stop
and tell the lead.

## Checks before you push
From `apps/web`: `pnpm exec tsc --noEmit -p .`; vitest on `src/components/learner`, `src/app/learner`
and `src/i18n`, with the switch on and off. From `apps/mobile`: tsc and the jest suites you touched.
From the root: `node scripts/i18n-audit.mjs`, `node scripts/check-language-surface-copy.mjs`,
`node scripts/ci/check-design-ratchets.mjs`. Run the e2e specs you changed if you can start the app;
say if you could not.

## Report
`design-sweep/round2/report-antigravity.md`: commits, each gap and its test, every run with counts,
the machine-draft locales, what you could not run.
