# [B23] Honest grade serving: goal card, grade guard, Harmony graphs, PRE_K, tutor-svc packs

## Gaps closed
From `09-coverage-reality.md` (all measured, evidence there): goal card contradicts the served lesson in 182/196 cells (P1); template selection ignores grade (P1); Harmony maps to no skill graph (P2); `normalizeGradeBand("PRE_K")` returns null (P2); tutor-svc exact grade-string pack matching and 11 orphan seed packs (P2).

## Prerequisites
None. This is the C1-C5 "step 0" of the coverage plan and the precondition for opening AI instruction honestly.

## Context
Read `docs/launch-redteam-2026-10-27/09-coverage-reality.md` fully first; it carries the file:line evidence and the measured behavior for everything below. Summary: production serves an authored template chosen with no regard to grade (`packages/lesson-shell/src/select.ts:72,125-136`), shows the planner's grade-level objective above it (`services/learning-svc/src/routes/lesson-shell.ts:2449`; `apps/web/src/components/learner/lesson-shell/GoalCard.tsx:32`; `apps/mobile/src/components/lessonShell.tsx:287`), Harmony's subject resolves to zero graphs (`packages/lesson-shell/src/registry.ts:120`; `services/learning-svc/src/services/skill-sequencer.ts:58-65`), the platform's own `PRE_K` value normalizes to null (`packages/scoring/src/delivery-level.ts:124-141`), and tutor-svc pack resolution is an exact string match leaving 11 floor-valid packs unreachable (`services/tutor-svc/src/routes/learningPlan.ts:187,194`).

## Files to read first
1. `docs/launch-redteam-2026-10-27/09-coverage-reality.md`
2. `packages/lesson-shell/src/select.ts`, `registry.ts`, `templates/index.ts`
3. `services/learning-svc/src/routes/lesson-shell.ts` (serve provenance, goal card, enforcement branches ~:2352-2455)
4. `packages/scoring/src/delivery-level.ts`
5. `services/learning-svc/src/services/skill-sequencer.ts`, `adaptive-lesson-planner.ts`
6. `apps/web/src/components/learner/lesson-shell/GoalCard.tsx`; `apps/web/messages/en.json` (`learner.lesson.*` keys); `apps/mobile/src/components/lessonShell.tsx`
7. `services/tutor-svc/src/routes/learningPlan.ts`, `src/modes/*Tutor.ts` (defaultContentPackRefs)

## Required changes
1. **C1 goal card.** When `servedRole` is `unbound` or `no_contract`, `lessonGoal.goal` is the served template's own objective/title, never the planner objective. Add `lessonGoal.kind: "objective" | "practice"` to the payload; web and mobile render a small "Practice" label for `practice` with learner copy key `learner.lesson.goal.practice` = "Practice: {title}" and a one-line subtitle `learner.lesson.goal.practiceNote` = "This practice builds skills for your grade." Add keys to all 10 locale files (translation-pending markers where needed) and mobile i18n. Keep the planner objective available to ADULT surfaces only (it already rides the contract in `quality_gate_result`).
2. **C2 grade guard.** In `selectLesson`, after objective matching fails, restrict the band heuristic to templates whose `difficultyBand` is within the learner's band group (use the platform's band-group vocabulary from `packages/scoring/src/delivery-level.ts`; a below-grade `deliveryLevel` widens the group downward to the delivery band — a grade-7 learner reading at 3 may get 3-5 content, labelled practice). If nothing is in group, return null so learning-svc serves the existing `empty_curriculum` state with a new typed reason `no_lesson_for_grade` and learner copy `learner.lesson.states.noLessonForGrade*`: "**{tutor} doesn't have a lesson for your grade yet.** New lessons are on the way. Try another tutor today." (title/body split per the existing states pattern, all locales). Above-grade learners keep their current widening upward. Do not change objective-first matching.
3. **C3 Harmony.** Map the registry subject "Feelings & SEL" to the SEL graphs (casel-sel-k2, casel-sel-3-12, sel-k12-depth, prek-sel-foundations) in `graphsForSubject`'s canonicalization, so Harmony's contract gets a planner target like every other tutor. Expect Harmony to then fail objective binding like the rest; that is correct.
4. **C5 PRE_K.** `normalizeGradeBand` accepts `PRE_K`/`PreK`/`PK` → the platform's PreK handling (normalizes to K for delivery as the wizard value does today), so a learner stored with the enum value gets a plan and a contract. Cover every call site that feeds it.
5. **C4 tutor-svc.** `resolvePlanContentPacks`: match packs by band group (a "K" or "K-2" pack covers PreK, K, 1, 2; "3" covers band 3-5, etc.), and add the 11 orphan seeded packs to the right tutors' `defaultContentPackRefs` (science-k2→spark, geography-k2→atlas, history-3-5→chrono, life-skills-6-plus→compass, creative-arts-k2→muse, sel-k2→harmony, music-k2→cadence, pe-health-k2→vigor, speech-early→echo, stem-engineering-3-5→forge, world-languages-novice-low→lingua). Agent path only; no production behavior change while the agent is off.
6. Re-run the coverage harness shape (Appendix B of 09) as a committed integration test where practical: at minimum, unit tests pinning each fix.

## Constraints
- Do not change contract enforcement mode or any flag default.
- Do not touch `services/learning-svc/src/lib/tenant.ts` (B03 owns it) or ai-svc.
- Learner copy: calm, no blame, one idea per sentence; add to ALL 10 locale files and mobile.
- No new dependencies; no migrations expected.

## Tests to write
- `packages/lesson-shell/src/__tests__/select-grade-guard.test.ts`: grade-12 learner with no in-group template → null; grade-1 learner never receives a grade-3 template; above-grade widening preserved; objective match still wins regardless of band.
- lesson-shell route tests: unbound serve shows the template's own goal with `kind: "practice"`; bound serve (seed the K stage-handoff binding case) shows the objective with `kind: "objective"`; out-of-group → `empty_curriculum`/`no_lesson_for_grade` with the new copy.
- `packages/scoring` tests for PRE_K; skill-sequencer test for Harmony graphs; tutor-svc tests for band-group pack resolution and each orphan pack reachable.
- Web GoalCard component test and a mobile lessonShell test for the practice label.

## Verification commands
```
pnpm --filter @aivo/lesson-shell test
pnpm --filter @aivo/scoring test
pnpm --filter @aivo/learning-svc test && pnpm --filter @aivo/learning-svc typecheck
pnpm --filter @aivo/tutor-svc test
pnpm --filter @aivo/web test -- GoalCard
cd apps/mobile && npm test
node scripts/i18n-audit.mjs
```

## Definition of done
- All verification commands pass.
- A grade-12 Nova learner either gets an in-group lesson labelled Practice with its own goal, or the honest "not for your grade yet" state; never a grade-3 lesson under a grade-12 goal.
- Summary written to `docs/launch-redteam-2026-10-27/changes/B23.md`.

## Report back
Per the shared brief, plus: the new measured S/P/O/E counts per the 09 methodology if you re-run it (optional), and the exact payload field addition for the frontend.
