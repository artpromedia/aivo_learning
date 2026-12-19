# Codex: D7 client half, web

Read `../RULES.md` first; it applies in full. The owner approved D7 on 17 Dec ("Approve D7 lines";
`DECISIONS.md`, D7). Devin built the server half; the lead reviewed it
(`../../learner-switch-on/review-devin-d7.md`) and it is on the base branch.

```
git fetch origin && git switch -c codex/611-d7-web origin/claude/611-switch-on
```
Push only to `codex/611-d7-web`. No pull request, no Actions. Report to the lead.

## What the server does now
- A learner gets V2 only if the tenant has `learnerExperienceV2`, the kill switch is off, the lesson
  is not homework, and the client declares **both** `learner_experience_v2: true` and
  `supported_activity_contract: "v2"` (`packages/lesson-shell/src/support-wire.ts`,
  `clientSupportsLearnerExperienceV2`). Today no client declares them, so every session is V1.
- The session pins `experienceVersion` and `activityContractVersion`; every step projection reads
  the pin (`isSessionExperienceV2`).
- V2 plans use `packages/lesson-shell/src/generated-activity-v2.ts`: eight slots map to six beats
  (`slotToV2Beat`: start, watch, together, my_turn, extra, show), at most two selection slots, and
  Muse's `s7` is unscored with `masteryDelta` 0.
- Templates the V2 planner can serve: every entry of `ACTIVITY_TEMPLATES_V2` with
  `plannerEnabled: true` (15 new `@1` and 5 `@2`), plus the V1 templates it still plans.

## Build (web only; Devin does native)
1. **A renderer for every template the V2 planner can serve.** Many reuse what exists (a
   `selection`, `placement`, `typed_step` or `artifact` part kind the shell already renders). New
   interactions where the carrier needs one: place on a line, highlight in a passage, find on a map,
   echo a rhythm, run the steps, fix the bug, test and improve, share out, split into parts. Source:
   `design_handoff_aivo_studio_v15/Integration/Template-crosswalk.csv`,
   `Prototype/gate1/templates.csv` and the gate2/gate3 lessons. Keyboard, switch scanning and
   screen readers work on each, as on today's widgets (`components/learner/access/*`).
2. **The six beats** in the lesson chrome for a V2 session, from the server's slot-to-beat map,
   not a client copy of it. "Extra" must not read as optional to a child: name it as the next step
   (copy from the design files; new keys under `learner.lesson.beats.*` in all ten locales).
3. **Declare both keys on web only when 1 and 2 are complete**, in the web branch of
   `apps/web/src/lib/lesson-shell/clientCapabilities.ts`. Leave the React Native branch alone; Devin
   owns it. Antigravity is changing the Subjects page in parallel; stay out of
   `components/learner/subjects/*`, `StagesClient.tsx` and the stage route.
4. **Tests first, failing on today's code:**
   - a test that lists every template the V2 planner can serve (read from the package, not a copy)
     and fails if web has no renderer for one;
   - a test that web declares both keys and that removing a renderer makes the first test fail;
   - render tests for each new widget: keyed answer, keyboard, switch scan, screen-reader names;
   - a V2 session test: six beats shown, Muse `s7` shows no score;
   - a V1 session still renders exactly as today with the declaration on.

## Not yours
- The fallback when an older server rejects the two keys (`capabilitiesWithoutRejected` and the
  droppable lists): the lead builds it on the base branch first. Do not edit
  `apps/web/src/lib/api/lesson-shell.ts` or `profile-visibility.ts`.
- Server code, `packages/lesson-shell/src/*` (ask the lead if a contract is missing), flags and
  overlays.

## Checks before you push
From `apps/web`: `pnpm exec tsc --noEmit -p .`; vitest on `src/components/learner`,
`src/lib/lesson-shell` and `src/i18n`. From the root: `node scripts/i18n-audit.mjs`,
`node scripts/check-language-surface-copy.mjs`, `node scripts/ci/check-design-ratchets.mjs`.

## Report
`design-sweep/round2/report-codex.md`: commits, each template and its renderer, every run with
counts, anything a template needs from the server that it does not send.
