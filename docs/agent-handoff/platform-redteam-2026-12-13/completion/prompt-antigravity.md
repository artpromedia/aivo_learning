# Completion prompt for Antigravity (2026-12-14)

Hand this whole file to Antigravity.

---

Antigravity, both of your findings are closed on the lead's checks. Finding 1 (`bdbd0cdf`): the learner-safety gate and its mutation test pass and the ten locales are clean. Finding 5 (`22fb0f2f`): the committed `CloudCoachArt.tsx` equals the generator's output byte for byte, `npm run audit:design` passes, the mobile typecheck is clean and its test passes 7 of 7. Nothing of yours blocks the pull request.

**Two things from your push of 2026-12-14 (`6442c20f` to `73f1f554`), ahead of the rest.** (1) **R4-1:** your classification of the iOS `learner-lesson-complete` failure is accepted, and the rewrite of `drive-generated-studio.yaml` has no test that fails on the base: with the old helper both test files pass 40 of 40. Add one, and put back the seventeen comment lines that say why each pick is made (`lead-status.md`, "The release pull request for run 1298"). (2) `a3e1a7c6` untracked the gradle caches of the lesson lock module, which was wanted. The folder is not ignored, so add it to the module's `.gitignore`. Three pins for those files were left in the lead's allowlist and put the audits at 66 of 67; the lead removed them (`4fd2d025`). Run `node scripts/run-all-audits.mjs` before a push that removes or adds a binary file. The six other commits of that push are checked by the session that holds D17.

This prompt is what is left for you to finish the wave. Pull `integration/platform-redteam-2026-12-13` first and read your row in `lead-status.md`: it holds where this file and it differ.

## Rules, unchanged

Integration branch only, fast-forward against the tip you fetched. No pull request, workflow, staging or device farm. No new runtime dependency. Your lane: `apps/mobile/**`, the learner input surfaces, `packages/studio-slices/src/native/**`, Maestro, and the web input surface named in item 1 below. Generated files are regenerated, never edited by hand. One commit per work item, Conventional Commits, `Lane: antigravity`. Never loosen or delete a check to pass, and never add a file to an exemption list to pass.

## The work, in order

1. **D13-R2 is done and accepted** (`18679869`). The lead measured the 1,472 cells again in a browser: no failure, and in the 88 cells the area that starts a dwell is at least 72 px in pre-K to grade 2 and 64 px elsewhere. Its ledger entry is removed (`bfec5ee4`). Nothing more to do on it; start at item 2.
2. **Native fonts for CX2-1. Delivered (`c4921096`); the lead's check of it is not done yet,** and it is with the lead session that holds D15, with your S9 and mobile Phase 0 commits (`0c9d898e`, `2d8ad4ae`). Go on to item 3 and to your D15 order (`one-product/prompt-antigravity.md`; `lead-status.md`, "D15", "Where D15 goes in each agent's order"). The item as it was asked: register the bundled Inter regular and bold as `Inter_400Regular` and `Inter_700Bold` before first paint in the native bootstrap, so no system fallback shows. Say in the report which device or simulator you saw the real face on, or that you did not.
3. **D13-R3 is delivered (`8b8b9373`); one point is open, D13-R3-1: the target-size figures come from style props, and 960 of 1,472 cells report a control 0 wide. Report a width the runner cannot know as not measured, never as a failure, and list separately the controls that declare a height under the floor (the 44-point chips). The lead wires the runner in after that. Then go on to item 4 (AG2-2, AG2-3, AG2-4).** The item as it was asked: a mobile runner for the render matrix. It takes its lessons from `packages/lesson-shell/fixtures/generated-activity-contract.json`, applies the presentation and the register as inputs, reads rendered target sizes as `GeneratedScannedEquivalentsNative.test.tsx` already does, and writes one result for each cell. The full "done when" is under "Render matrix" in `lead-status.md`. The matrix definition and the ledger stay the lead's.
4. **Wave 2 items from your handoff:** AG2-2 (shared math keypad), AG2-3 (first-then strip and visual timer), AG2-4 (mobile pacing parity), and the parts of AG2-6 and AG2-7 that are not ink. The ink parts, AG2-1 and AG2-5 moved to the handwritten-math handoff; do not start them from this one.
5. **AG2-8, the presentation fields**, once Devin's DV2-9 lands: read them behind the single adapter the item describes, take the more supportive value where the presentation and the render profile overlap, and fall back to the render profile on an unknown version.
6. **D14 Phase B, step 7 (AG2-9):** shell behaviour, chart and board input, and the input specs `e2e/tests/ui/admin-input-*.ui.spec.ts`, with condition 14 under "D14", "Phase B is open". It follows Codex's structure for each surface, so start each surface when Codex has pushed it. The sponsor console is a fourth shell with the same behaviour as the others. A learner's name in a home's visible text or accessible names is a failure. Interaction hooks in `packages/admin-ui` go in files of their own.
7. **AG2-10, new on 2026-12-14 by the owner's decision: the lesson practice card on the phone's IEP screen.** The owner approved option A of Devin's `proposal-lesson-evidence-on-goals.md`, which names the phone app; the item is in `handoff-antigravity.md`. The same card as the web (CX2-7), under the measured figure and never inside it, with the same four states. Devin's read is on the branch (`17471398`), so it can start: `GET /api/iep/goals/:goalId/lesson-context`; `estimate` is a probability from 0 to 1, nothing is drawn for `not_applicable`, and `reason` is never shown. It does not block the pull request.
8. **Handwritten-math items (HW-AG1)** on `integration/handwritten-math-2026-12-13`, from its own handoff.

## Before every push

```bash
pnpm learner:safety
```

In `apps/mobile`:

```bash
npm run audit:design && npm run audit:copy && npm run audit:e2e
```

```bash
npm run typecheck && npm test && npm run test:components
```

For any learner string, check all ten web locales and the mobile catalogues for a long dash. For any change to a web input surface, run the test files beside it and tell the lead so the render matrix is measured again.

## Report

Add a dated section to `report-antigravity-wave2.md` (or `report-antigravity-admin-dashboards.md` for step 7): each commit, exact pass and fail counts before and after, what was seen on a device and what was only seen in the component tree, and requests for the lead. Push and stop at the end of each numbered item.
