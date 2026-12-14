# Completion prompt for Codex (2026-12-14)

Hand this whole file to Codex.

---

Codex, your nine commits `d83a9549` to `a36f44f5` are checked. Findings 2, 3, 4 and 8 are closed and your half of finding 5 is done. **Finding 9 is closed too** (`ff22b44f`, checked 2026-12-14: the registry gate passes and the gallery test passes 16 of 16). The rule from it stands: a commit that adds or removes a route carries the output of `pnpm journeys:inventory:write`. **Finding 10, the sponsor page, is closed** (`d729409e`), and so are finding 13 (`df907896`) and findings 14 and 16 from the D15 review (`add7929c`, `828a6bb1`). **What blocks the pull request now and is yours, in this order:** (1) finding 20, from the D15 review: `ParentIepReview.test.tsx` uses a matcher the web app's vitest does not have, so the web typecheck fails and 4 of 17 tests fail (`lead-status.md`, "D15", "Phase 0 review"). Your `d748e129` for it is on the branch and waits for the lead's check. (2) CX2-6, the lesson skill picker: Devin's list is on the branch, the service now refuses a typed skill reference, and the two typed boxes on the staff screen can no longer save one (below). **The `mobile:parity:strict` failure is fixed: that gate and `journeys:inventory` pass on `fe3428a6` and on `be7b2912`** (your `ae77ccd7`; 2026-12-14), and your account of the cause stands. Run `node scripts/run-all-audits.mjs` before each push: on `be7b2912` it passes 63 of 67, and none of the four failures is yours (three are in Devin's new iep-svc files, one is a missing message key from Devin's `bb1b4d4f`). Accepted on the lead's checks: CX2-1, CX2-2 and CX2-3 as delivered, D13-R1 (every generated control is at its floor in all 1,472 measured cells; the three ledger entries are removed), the learner Home colour correction, the font loaders (F22), and the D12 samples for items 1, 2 and 10, which are with the owner for review. The runs are in `evidence/wave2-integration-2026-12-13.md`, last section.

This prompt is what is left for you to finish the wave. Pull `integration/platform-redteam-2026-12-13` first and read your row in `lead-status.md`: it holds where this file and it differ.

## Rules, unchanged

Integration branch only, fast-forward against the tip you fetched. No pull request, workflow, staging or deployment. No flag, manifest, workflow, baseline or package configuration: those are the lead's. No new runtime dependency and no migration. Your lane, plus the extensions the lead has written down for one item at a time. If a fix needs a file outside it, stop and put the exact change under "Requests for the lead". One commit per work item, Conventional Commits, `Lane: codex`. Never loosen or delete a check to pass.

## The work, in order

1. **D14 Phase B, step 4: the shared parts in `packages/admin-ui`. Done and accepted,** with the five fixes and the same-pass list (`ae58d7e1`, `8ba0c5b9`, `f0d3a7ff`; `evidence/d14-phase-b-2026-12-14.md`, sections 4 and 6.2). What follows is the step as it was asked, kept for the record. KPI card (variant A), the charts with their tables, the attention strip and the states, built to the types in `packages/admin-contracts/src/dashboard.ts`. Devin's types (`ac14fcca`) are accepted, so this step is open: start now. Read "D14", "Phase B is open" in `lead-status.md` first. One note from the acceptance, for the words you write in step 6: the sponsor case of too few active or too few inactive learners in a larger group arrives as `small_group`, and the words drawn for it must not say the group itself is under five. Conditions 1 to 6 and 9 to 11 there apply. Components and their CSS are yours; `package.json`, the configs and `src/package-contract.test.ts` are the lead's; interaction hooks are Antigravity's, in files of their own. Every word arrives as a prop, already translated. Tests go beside each part.
2. **Step 5: the shells. Delivered and accepted as the base for step 6** (`2056a3fd`, `828a6bb1`): with the switch off today's pages do not move, and with it on all four frames draw. One defect is fixed before a home is drawn in a frame: the frame's generated ids differ between the server and the browser, which React reports as a hydration mismatch on every page. Four small things are fixed before the switch is on for anyone, at the latest with the sponsor home (`lead-status.md`, "D14", "Step 5, the console frames"; the evidence file, section 6.3). The step as it was asked: District and school rebuilt, and the sponsor console's own shell and navigation, as new files behind `adminDashboardsV3Enabled()`. The platform home is drawn in the shell operators have today, behind `platformHomeV3Enabled()`. With both switches off, nothing an administrator sees changes: the lead compares today's homes before and after each merge.
3. **Step 6, with Devin: the homes, then the first use of each page pattern.** The plan reviews queue page lands in the same commit series as the home rows without learner names. Say in the first commit of this step whether that page is the existing special education deadlines tab rebuilt or a new page that replaces it; two pages for one list are sent back. F05 closes when the evidence page moves to the platform console; say in your report which step carries it.
4. **While a step waits on Devin or on the lead:** the parts of CX2-3 still open (move touched files to tokens and extend `check-raw-colours.mjs`; nothing is removed from its list), and CX3-1 preparation in the D11 direction, as reusable components behind the server eligibility decision.
5. **Handwritten-math samples (HW-CX1)** on `integration/handwritten-math-2026-12-13`, from its own handoff.

**New on 2026-12-14, by the owner's decision: CX2-6, the lesson skill picker on the staff IEP goal screen (P0).** The whole item is in `handoff-codex.md`. It replaces the two typed boxes for a goal's skill reference with a choice from the real lesson skills, for goals and objectives, with existing tokens and no new look. **Devin's list is on the branch and checked (`e6163bdd`, `be7b2912`; 2026-12-14; `evidence/wave2-dv2-2-dv2-11-2026-12-14.md`): start CX2-6 now, ahead of the next item you have not started.** All 4,691 rows of the list are the pair a lesson emits. Build on two client functions in `apps/web/src/lib/api/iepCanonical.ts` and their types: `listPlanServingSkills(planId, { subject, gradeBand, q, limit, offset, refs })`, which returns a page of rows (`skillGraphId`, `skillId`, `title`, `subject`, `gradeBand`, `standardCodes`), the totals, the subjects and grade bands to filter by, and the given references resolved; and `resolvePlanServingSkillRefs(planId, refs)`, which returns each reference with `valid` and its title. A page holds at most 100 rows. The service behind them changes under Devin's finding 51; those names and types do not. The service now refuses a new or changed reference that names no lesson skill with 400 and the code `invalid_skill_refs`, and accepts a stored one sent back unchanged. So the typed boxes on the branch can no longer save a reference, and **CX2-6 blocks the pull request until the picker replaces them**. Show a stored reference that `valid` marks false as an old one, by its ids, replaceable and never silently dropped. The D15 order in `lead-status.md` is otherwise unchanged.

**D15 (one product)** has its own prompt, `one-product/prompt-codex.md`, and its place in your order is in `lead-status.md`, "D15", "Where D15 goes in each agent's order". This file does not repeat it.

## Not yours to start

- The subject-led learner Home in product code. It is CX3-1 and waits for the owner's review of `d12/index.html`. The colour correction you delivered is the whole change to today's Home.
- The 92 stored screenshots under `e2e/tests/ui/*-snapshots/`. No workflow compares them today; do not regenerate them.
- Any role, guard or admission change for the sponsor console. It is with the owner.

## Before every push

Run what your workspace can and say in the report what it could not. The lead's checks found each of these on an earlier push:

```bash
node scripts/ci/check-official-logo.mjs
```

```bash
node packages/design-tokens/scripts/check-raw-colours.mjs
```

```bash
pnpm prod:gaps && pnpm check:admin-e2e-wiring
```

```bash
pnpm turbo lint
```

```bash
node scripts/run-all-audits.mjs
```

Also the test files beside everything you changed and every caller of a control you changed, `pnpm --filter @aivo/admin-ui test`, and for any change inside a generated lesson workspace, tell the lead so the render matrix is measured again.

## Report

Add a dated section to `report-codex-admin-dashboards.md` (D14) or `report-codex-wave2.md` (the rest): each commit, exact pass and fail counts before and after, what was not run, and requests for the lead. Push and stop at the end of each numbered step so the lead can integrate in order.
