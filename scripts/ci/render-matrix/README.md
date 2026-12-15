# Render matrix (D13, lead item L2-6)

Owner direction D13 says the design must work for every functioning level, every grade and any generated lesson. This check draws every generated activity template the way a learner would get it and measures the result, so a lesson that would trap or exclude a learner fails in CI and not in a classroom.

The lead maintains everything named on this page. The decision is in `docs/agent-handoff/platform-redteam-2026-12-13/DECISIONS.md` (D13, and D11 for the 64 px floor).

## What a cell is

One cell is one activity template, drawn by one web renderer, for one learner presentation, in one grade register, at one viewport.

| Dimension | Values | Comes from |
| --- | --- | --- |
| Activity template | The 11 templates of `generated-activity/v1`, on all 8 carriers | `packages/lesson-shell/fixtures/generated-activity-contract.json`, realized by `realizeGeneratedLesson` |
| Renderer | `studio` (the step carries a Learning Studio task) and `work` (the same step without one). Every fixture step carries a Studio task today, so `work` is what a learner gets only for a generated step that has none | `StepActivity` in the lesson shell |
| Presentation | Standard; two choices and no reading; switch scanning; eye gaze; AAC; CVI with low stimulation; extended pacing with confirm before submit | `matrix.json` |
| Register | Pre-K to 2 (72 px), grades 3 to 5 (64 px), 6 to 8 (48 px), 9 to 12 (44 px) | `packages/design-tokens/tokens.json` |
| Viewport | 390 × 844 and 1280 × 800 | `matrix.json` |

A presentation is drawn with the fixture lessons of the access classes it lists. The server plans `aac_first` lessons for learners who respond by AAC, switch, eye gaze or a partner, `reduced_choices` for two choices, and `standard` otherwise. Switch, eye-gaze and AAC presentations are also drawn with the standard lessons, because a learner's input method does not always change the plan (gap A5 in `evidence/d13-alignment.md`).

`node scripts/ci/render-matrix.mjs cells` prints the count.

## What is measured

| Rule | A cell fails when |
| --- | --- |
| `renders` | The expected renderer did not mount, the activity zone is blank, or it shows the fallback, "unsupported" or "changed" surface |
| `reachable-control` | No enabled control is visible. Under switch scanning (detail `switch`): the scanner never moves focus to a control of the activity. Under eye gaze (detail `eye-gaze`): resting the pointer on each control in turn starts no dwell on any of them |
| `target-size` | An enabled control is smaller, in width or height, than the larger of the register floor, the D11 floor (64 px) and the learner's own minimum. A radio or checkbox is measured by its label, because that is what the learner presses. Under eye gaze (detail `dwell-area`): the area that starts a dwell is under the floor and smaller than the control the learner sees |
| `no-horizontal-scroll` | The page or the activity is wider than its container |
| `axe` (detail: the axe rule) | axe reports a serious or critical violation of WCAG 2.0, 2.1 or 2.2 at level A or AA |

`reachable-control` is the rule as L2-6 states it: a step with no reachable control. It does not prove that every control can be reached. Each eye-gaze cell also records how many of its controls started a dwell (`dwellReachable`) and the smallest dwell area (`smallestDwellSidePx`) in the results file.

The learner's own minimum (`minTargetPx`) is `null` in every presentation today, because the apps are not told it yet (Devin's DV2-9). When they are, set it in `matrix.json` and the floor rises with it.

## The parts

| File | What it does |
| --- | --- |
| `matrix.json` | The dimensions and the rules |
| `open-cells.json` | The cells known to fail today: what is wrong, the work item that fixes it, its owner and an expiry date |
| `../render-matrix.mjs` | `validate` checks both files against the design tokens and the contract. `judge` compares one run's measurements with the open cells |
| `apps/web/src/app/design-system/render-matrix/` | A page, served outside production only, that mounts one activity inside the lesson shell's own access providers and layout. It holds no design of its own |
| `e2e/tests/ui/render-matrix.ui.spec.ts` | Walks every cell in Chromium, measures it, writes `render-matrix/results.json` in the Playwright output folder and calls `judge` |

In CI the structure check runs in `verify-static` (`ci.yml`) and the browser run is the `render-matrix` lane of `ui-journeys` (`e2e.yml`), which is part of the required `api-e2e` check.

## The open-cells ledger

The ledger never passes a failing cell and nothing is skipped. Every cell is measured on every run. The ledger only sorts the failures:

- A failure that no entry covers is **new**, and fails the run.
- A cell that was not measured fails the run. So does a measured cell the matrix does not define.
- An entry past its `expires` date fails the run. An entry lasts 30 days at most; renewing one is a decision, made with the item's owner.
- An entry that matched nothing is reported as stale, to be removed. When a fix lands, remove the entry in the same change, so the cells it covered are held from then on.

An entry names a rule, and for each of `surface`, `template`, `presentation`, `register` and `viewport` either `"*"`, one value or a list. Where a failure carries a detail, the entry must name the same `detail`; an entry with no detail covers only failures that carry none. So a new kind of failure of a listed rule is still new. Write an entry as narrowly as the failure: a cell that passes today and is not listed is held from today. Each entry needs a `cause` in plain words, an `item` (a work item id such as `AG2-8`, or a GitHub issue or pull request link), an `owner`, and `added` and `expires` dates.

Do not add an entry to make a red run green. Add one only for a failure that is understood, that has an owner and a work item, and that the owner of this file (the lead) has accepted as known. A failure nobody can explain stays red.

A tier with no runner (mobile, today) is listed as a `tier` entry, so its absence is dated and owned too.

## Running it

```bash
node scripts/ci/render-matrix.mjs validate
```

```bash
cd e2e && npx playwright test tests/ui/render-matrix.ui.spec.ts --project=ui-chromium
```

The second command starts the web app's dev server itself. To look at one cell by hand, open `/design-system/render-matrix?activity=<template>|<access class>&surface=studio&presentation=switch-scanning&register=prek2` on a local dev server.

## What it does not show

- **Mobile.** The native apps are not measured. The mobile lesson walk (`apps/mobile/src/__tests__/lesson-walk-sim.test.ts`) models flows. Its AG2-8 test loops over the seven presentations and the four registers, but they are labels there: the walk takes hand-written step lists, not the contract fixture, and measures no target. A mobile runner that writes one result for each cell is item D13-R3, and the `tier` entry in the ledger tracks it.
- **A real device.** Switch scanning is checked by where the scanner moves focus, and eye gaze by a pointer resting on a control. No switch, eye tracker or screen reader is used. The harness scans faster and dwells longer than any learner's setting (`harness` in `matrix.json`), so the run is short and the resting pointer presses nothing.
- **That every control can be reached.** A text box starts no dwell under eye gaze, for example. Whether the learner has another way to type is not checked.
- **A learner's own settings.** The presentations are fixed sets of the lesson shell's render flags. Per-learner values (target minimum, scan speed, dwell time) are not projected to the apps yet.
- **Content.** The fixture lessons are the contract's examples: fictional, English, grade 4 fractions and similar. Long passages, other languages and right-to-left text are in Codex's design matrix (CX1-4), not here.
- **The whole lesson screen.** Only the activity zone is measured: the header, the tutor prompt, the lesson path and the help controls are covered by other suites.
- **The deployed product.** The LS5 Studio matrix (`e2e/studio-matrix/`) walks lessons on staging; this one draws fixtures on a local server and calls no model.
