# Completion prompt for Antigravity (2026-12-14)

Hand this whole file to Antigravity.

---

Antigravity, both of your findings are closed on the lead's checks. Finding 1 (`bdbd0cdf`): the learner-safety gate and its mutation test pass and the ten locales are clean. Finding 5 (`22fb0f2f`): the committed `CloudCoachArt.tsx` equals the generator's output byte for byte, `npm run audit:design` passes, the mobile typecheck is clean and its test passes 7 of 7. Nothing of yours blocks the pull request.

This prompt is what is left for you to finish the wave. Pull `integration/platform-redteam-2026-12-13` first and read your row in `lead-status.md`: it holds where this file and it differ.

## Rules, unchanged

Integration branch only, fast-forward against the tip you fetched. No pull request, workflow, staging or device farm. No new runtime dependency. Your lane: `apps/mobile/**`, the learner input surfaces, `packages/studio-slices/src/native/**`, Maestro, and the web input surface named in item 1 below. Generated files are regenerated, never edited by hand. One commit per work item, Conventional Commits, `Lane: antigravity`. Never loosen or delete a check to pass, and never add a file to an exemption list to pass.

## The work, in order

1. **D13-R2: the dwell area under eye gaze** (88 cells of the render matrix, the only failures left in it). On the web Studio renderer a choice starts a dwell only on its checkbox, because `GeneratedChoice` registers the `input` and the label around it is not part of the target (`packages/studio-slices/src/web/StudioWorkSurface.tsx`). Done when resting anywhere on the choice starts the dwell and the dwell area is at least the cell's floor (72 px in pre-K to grade 2, 64 px elsewhere), in the six templates with choices, with a test that fails on today's code. Do not edit `scripts/ci/render-matrix/open-cells.json`: tell the lead, who measures the 1,472 cells again and removes the entry.
2. **Native fonts for CX2-1.** Register the bundled Inter regular and bold as `Inter_400Regular` and `Inter_700Bold` before first paint in the native bootstrap, so no system fallback shows. Say in the report which device or simulator you saw the real face on, or that you did not.
3. **D13-R3: a mobile runner for the render matrix.** It takes its lessons from `packages/lesson-shell/fixtures/generated-activity-contract.json`, applies the presentation and the register as inputs, reads rendered target sizes as `GeneratedScannedEquivalentsNative.test.tsx` already does, and writes one result for each cell. The full "done when" is under "Render matrix" in `lead-status.md`. The matrix definition and the ledger stay the lead's.
4. **Wave 2 items from your handoff:** AG2-2 (shared math keypad), AG2-3 (first-then strip and visual timer), AG2-4 (mobile pacing parity), and the parts of AG2-6 and AG2-7 that are not ink. The ink parts, AG2-1 and AG2-5 moved to the handwritten-math handoff; do not start them from this one.
5. **AG2-8, the presentation fields**, once Devin's DV2-9 lands: read them behind the single adapter the item describes, take the more supportive value where the presentation and the render profile overlap, and fall back to the render profile on an unknown version.
6. **D14 Phase B, step 7 (AG2-9):** shell behaviour, chart and board input, and the input specs `e2e/tests/ui/admin-input-*.ui.spec.ts`, with condition 14 under "D14", "Phase B is open". It follows Codex's structure for each surface, so start each surface when Codex has pushed it. The sponsor console is a fourth shell with the same behaviour as the others. A learner's name in a home's visible text or accessible names is a failure. Interaction hooks in `packages/admin-ui` go in files of their own.
7. **Handwritten-math items (HW-AG1)** on `integration/handwritten-math-2026-12-13`, from its own handoff.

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
