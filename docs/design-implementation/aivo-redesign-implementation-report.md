# Aivo Redesign — Implementation Report

Living report for the pixel-perfect implementation of the W1–W6 design handoff
(`design_handoff_aivo_redesign/`). Updated at the end of every phase.

## A. Baseline

- **Starting SHA**: `00e047dd37adc0c45109534601114d8ea3538c0e`
- **Branch**: `claude/implement-prompts-fb1u9u` (session-designated; supersedes the prompt's suggested `feat/aivo-redesign-pixel-perfect` name)
- **Environment**: Linux sandbox, Node ≥22, pnpm 10.26.1, Playwright Chromium at `/opt/pw-browsers/chromium` (`E2E_CHROMIUM_PATH`)
- Handoff bundle committed at repo root in `4e1dc36` (`docs(design): add Aivo W1-W6 redesign handoff bundle`)

## Token / prototype reconciliation decisions (production token wins)

| Prototype literal | Production token | Decision |
|---|---|---|
| Purple wash `#F3EEFE` | `--brand-wash #F3EEFE` (design-tokens) / brand `primarySoft #EDE9FE` | design-tokens `--brand-wash` matches the prototype and is used on web; no new token |
| Learner body font "Nunito" | `--font-body-learner` = **Quicksand** (design-tokens); adult body = Nunito | Production token wins: learner body stays Quicksand; recorded as an intentional visual difference vs prototypes (affects text rendering in visual diffs — thresholded per-region, not silently absorbed) |
| Motion "300ms ease-out" | brand `motion.duration.slow 260ms` / design-tokens motion vars | Use existing motion tokens closest to spec (260ms standard-ease lift); no new 300ms literal |
| Teal/homework `#0D9488` | `--role-teacher` / `--role-learner #0D9488`, `HOMEWORK_SHELL.color` | matches; consume tokens |
| Focus ring "3px, 2px offset" | `--focus-ring-width 2px / offset 2px / color {aivo.primary}` global | Production token wins (2px ratified); recorded difference |
| State tints (success/warning/danger/info) | `status.*` in design-tokens + brand feedback tokens | Reuse existing; add only names proven missing during Phase 1 |
| Tutor identity hexes | `@aivo/brand` tutors.ts | Exact match with handoff — no change |

## Phase log

### Phase 0 — Baseline, inventory, and test harness

- W6 read in full (§§9–13 then 1–8). W1–W5 prototypes exhaustively extracted to
  working specs (screens, states, verbatim copy, palettes, rail state keys).
- Repo inventoried: route tree (239 pages), `@aivo/nav-registry` (65 rows),
  mobile route-parity contract (124 rows), two token systems
  (`design-tokens` live, `brand` SEMANTIC), lesson-shell runtime (6 stages,
  16 step kinds, agent ladder, surface protocol), three parallel homework
  stacks, canonical IEP plane (iep-contracts v1.0.0 + iep-svc), e2e harness
  (5 Playwright configs, `E2E_VISUAL=1` golden pattern, seeded tenant-demo).
- Control artifacts created: screen manifest (103 rows), component map,
  route migration map, backend dependency ledger, this report.
- Visual harness added under `e2e/visual-references/aivo-redesign/`
  (prototype reference capture) + `e2e/tests/ui/aivo-redesign-w1-visual.ui.spec.ts`
  (implementation capture, `E2E_VISUAL=1`-gated like the existing admin goldens).
- Key findings driving later phases:
  - 7-rung homework ladder + per-item homework states are design-only today.
  - No OCR review/confirm screen exists (upload jumps PROCESSING→READY/FAILED).
  - `/staff/*` role homes and `/family/:child` W5 home states are new IA over
    existing canonical data.
  - `packages/brand/src/tutors.ts` EXISTS (handoff's caution about a missing
    file was wrong); billing-entitlements owns TutorKeys; no duplicate registry
    will be created.

### Phase 0 baseline gates (starting SHA)

Recorded before any production change: see §G below.

## B. Implementation by phase

### Phase 2 — W1 learner home and tutor discovery (web + shared)

**Routes**: `/learner` (redesigned home), `/learner/stages` (redesigned
discovery), new `/learner/stages/[tutorId]` (preview + locked), W6 §9 aliases
`/learner/home`, `/learner/tutors[?all=1]`, `/learner/tutors/:id` (tested
redirects). New learner-self read `/api/learner/lesson-runs/:id`.

**Components**: `LearnerHomeV2` (mission card w/ exact-run deep link, saved
chip, homework card, made-for-you, journey strip, AAC strip, bespoke
Pre-Symbolic home), `StagesClient` (five prototype sections + truthful
registry-down recovery + weekly usage), `TutorPreviewClient` (preview +
real ask-my-grown-up machine), `LearnerNav` (registry-driven side/bottom +
pinned Calm; none for Pre-Symbolic/Non-Verbal), `LearnerAppShell`
recomposition.

**Shared contracts**: `learnerHomePresentation` / `lessonShellPresentation`
(five profiles × four age bands → composition + register vars; consumed
verbatim by web and native), `SUPPORT_PROFILE_BY_LEVEL`,
`ageBandFromGradeBand`. Nav registry: rewards → phone tab 4, calm → pinned
regulation control.

**Backend changes** (all narrowing/additive, F-15 learner-self):
`authorizeLearnerRead` gate; learner-self branches on
`/api/billing/learners/:id/plan`, `/usage`, `/api/parent/learners/:id`
(fixes the pre-existing defect where a learner could never resolve their own
tutor list — discovery permanently errored in the self-contained topology);
new `/api/learner/lesson-runs/:id` projecting REAL web-local lesson-shell
sessions into LessonRun (home resume works locally; F-10 pattern).

**Data truthfulness decisions** (ledger rows): stage meter + step/eta meta
render only when the wire carries them (today omitted); recommendation
"why" lines are tutor identity promises, never invented learner claims;
"unavailable tutor" renders only on a real wire signal (today never);
"sent" renders only on server confirmation.

**i18n**: 124 new keys × 10 locales (ES verbatim from handoff §10; other 8
drafted, flagged for translator ratification). i18n audit: 0 findings.

**Intentional differences vs prototype** (recorded): slim app header kept
(adult-release exit path H3 + Safe Space are production invariants); learner
body font Quicksand (production token); stage meter absent pending wire
data; `ink-faint` ratified darker for AA; chooseTutor mission state (no runs
at all) follows the mission-card grammar (state not present in prototype).

**Mobile**: mirrored by the Phase 2 mobile workstream (parity row for
stages/[tutorId], recomposed home/stages screens, pinned Calm in the tab
bar) — see its commit.

## C. Screen/state parity

*(counts vs. the 103-row manifest; updated per phase)*

## D. Visual evidence

*(snapshot counts, diff ratios, artifact paths; updated per phase)*

## E. Accessibility

*(axe/keyboard/AAC/switch results per phase)*

## F. Data and trust

*(no-fabrication, answer-guard, agent-prohibition, consent/signature checks)*

## G. Tests

| Command | Result | Classification |
|---|---|---|
| `pnpm install --frozen-lockfile` | PASS | baseline |
| `pnpm route:audit` | PASS (exit 0) | baseline @ 00e047dd |
| `pnpm check:mobile-web-parity` | PASS (exit 0) | baseline @ 00e047dd |
| `pnpm ci:design-system` | PASS (exit 0) | baseline @ 00e047dd |
| `pnpm route-intent:contract` | PASS (exit 0) | baseline @ 00e047dd |
| `pnpm ux:parity` | PASS (exit 0) | baseline @ 00e047dd |
| `pnpm no-fabricated-read-fallbacks` | PASS (exit 0) | baseline @ 00e047dd |
| `pnpm prod:no-demo` | PASS (exit 0) | baseline @ 00e047dd |
| `pnpm iep:canonical` | PASS (exit 0) | baseline @ 00e047dd |
| reference capture (`capture-references.mjs shots.w1.json`) | PASS — 15/15 W1 prototype states | Phase 0 harness |
| implementation capture (`aivo-redesign-w1-visual`, pre-redesign baseline) | home: 6/6 goldens at all W1 viewports; discovery: fails in the e2e env (tutors read errors → ErrorState; also no h1/main landmark) | Phase 0 harness — discovery data path + landmark fixed in Phase 2 |
| *(phase gates appended as run)* | | |

## H. Remaining external blockers

1. Atlas licensed East Africa map layer — truthful unavailable state ships (see ledger).
2. Vigor recorded standing/seated movement media — truthful unavailable state ships (see ledger).

## I. Changed files

*(grouped summary maintained at the end of the work)*
