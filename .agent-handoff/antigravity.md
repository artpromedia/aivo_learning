# Workstream C Hand-off: Shared ChoiceShell for Child Assessment and Lessons

Branch: `antigravity/choice-shell` (branched from `main` at `3b5558ef92c0f6bcec7d3e60207d0722005aeb43`)

## Summary of changes

1. **New shared `ChoiceShell` (`apps/web/src/components/assessment/choice-shell/`)**
   - `ChoiceShell.tsx` (lines 1-493), `choice-shell.module.css` (lines 1-306), `index.ts` (lines 1-16):
     - Exports `ChoiceShell`, `ChoiceShellCard`, `ChoiceShellPrompt`, `shouldUseSingleColumn`, and `CHOICE_SHELL_LONG_LABEL_CHARS` (28).
     - **Semantics & keyboard (`mode="radio"`, default)**: `role="radiogroup"` named by the prompt (`aria-labelledby`), each option `role="radio"` with `aria-checked` (replacing `aria-pressed`), roving `tabIndex`, `ArrowDown`/`ArrowRight`/`ArrowUp`/`ArrowLeft` (RTL-aware) + `Home`/`End` to move focus without changing selection, `Space`/`Enter` to select, and number keys `1`-`4` to focus and select (ignored inside editable fields and while a `[role="dialog"]` is open).
     - **Tile anatomy & container queries**: `container-type: inline-size` on both `.card` and `.shell`; prompt scales with `clamp(1.25rem, 1rem + 1.8cqi, 2.1rem)` and `text-wrap: balance`; choice labels scale with `clamp(1.05rem, 0.85rem + 1.4cqi, 1.6rem)` with `min-inline-size: 0; overflow-wrap: anywhere; hyphens: auto`.
     - **In-flow speaker**: The speaker button (`44x44px` minimum hit target) sits in its own normal-flow column beside the radio button, never nested inside it and never positioned over text.
     - **Responsive column layout**: `repeat(auto-fit, minmax(min(100%, max(15rem, calc(50% - 0.5rem))), 1fr))` collapses to a single column whenever any label exceeds 28 characters, contains a line break, or the shell container is narrower than `34rem`.
     - **States & tokens**: idle, hover, `focus-visible` (2px ring with 2px offset), selected (3px `var(--action-bg)` border, `var(--brand-wash)` fill, filled letter badge A-D plus decorative check icon — never colour alone), busy/disabled, and held choice (`heldId` -> `data-held="true"`, `Saved` pill badge, and `aria-describedby` reconnect hint). Uses semantic `@aivo/design-tokens` CSS variables and logical CSS properties throughout (RTL-ready); zero raw Tailwind palette classes or hex literals. Selection transition is disabled under `reducedMotion` and `prefers-reduced-motion: reduce`.
     - **Future picture/icon choices**: Accepts optional `icon` and `image` (`{ src, alt }`) props per option without changing the `RenderChoice` server contract.
     - **Lesson-shell compatibility (`mode="action"`)**: Preserves `role="group"`, native `<button>` semantics, optional `OptionDecorator` hook wrapper for `useAACTarget` switch-scanning, and caller-supplied lesson feedback badges/states while bringing container queries, single-column long-label rules, and `min-inline-size: 0; overflow-wrap: anywhere` to lessons.

2. **Discovery item phase (`apps/web/src/app/onboarding/baseline-adaptive/AdaptiveBaselineRunner.tsx`)**
   - Line 23: imported `ChoiceShell`, `ChoiceShellCard`, `ChoiceShellPrompt`; removed now-unused `Volume2` import (line 44).
   - Lines 1995-2164: replaced the item card wrapper, prompt heading, and choice grid block with `ChoiceShellCard`, `ChoiceShellPrompt` (with calm decorative companion badge for learner/parent contexts — no XP, stars, or timers), and `ChoiceShell`.
   - Replaced raw `violet-*`/`amber-*`/`slate-*` classes inside the item card with semantic tokens and logical properties (`text-start`, `ms-1`).
   - Preserved all required invariants: `speak(option.label, item)`, `readAloudBlocked`, `readAloudSuppressed`, `data-testid="baseline-choice-<id>"` and `data-testid="baseline-choice-speak-<id>"`, `firstActionAt`/`selectionRevisionCount` telemetry refs, `commit()`/`skip()`/`cant-access-skip` flow, and held-choice visibility during `connectionLost`.

3. **Lesson choice grid (`apps/web/src/components/learner/lesson-shell/ChoiceGrid.tsx`)**
   - Lines 1-202: refactored `ChoiceGrid` to render through `ChoiceShell` (`mode="action"`, `showLetterBadges={false}`) with `OptionDecorator` registering `useAACTarget` in DOM order, preserving lesson feedback states (`showRight`, `showWrong`, `dimmed`, `acceptedPick`, `draftSelected`) and `min-h-[56px]`/`min-h-[64px]` sizing.

4. **Mobile Discovery choice block (`apps/mobile/src/screens/Baseline.tsx`)**
   - Lines 804-836 and 900-907: updated the item choice tiles with `accessibilityRole="radiogroup"` / `"radio"`, letter badges (A-D), `flex: 1, flexShrink: 1, minWidth: 0` on the label text, and a sibling in-flow `44x44` speaker button (`testID="baseline-choice-speak-<id>"`) when `canReadAloud && c.label`.

5. **i18n (`apps/web/messages/{en,es,fr,de,pt,ar,hi,ja,ko,zh}.json`)**
   - Added the `choiceShell` namespace (`groupLabel`, `speakChoice`, `selected`, `heldBadge`, `heldHint`, `keyboardHint`) across all 10 locales with ICU placeholder parity (`{letter}`, `{label}`).

## Minimal changes outside "You own"

Replacing `aria-pressed` toggles with WAI-ARIA `role="radio"` + `aria-checked` required updating two existing unit test assertions that pinned the old `aria-pressed` attribute:
- `apps/web/src/app/onboarding/baseline-adaptive/__tests__/lj-ws3-discovery-child.test.tsx:159-161`: updated speaker non-selection assertion from `button[aria-pressed]` to `[data-testid="baseline-choice-b"]` with `role="radio"` and `aria-checked="false"`.
- `apps/web/src/app/onboarding/baseline-adaptive/__tests__/school-proctor-runner.test.tsx:441-443`: updated held-choice assertion from `aria-pressed="true"` to `role="radio"`, `aria-checked="true"`, and `data-held="true"`.

## Tests added and verification results

### Unit tests (Vitest + Testing Library)
- Added `apps/web/src/components/assessment/choice-shell/__tests__/ChoiceShell.test.tsx` (7 tests): radiogroup named by prompt, `role="radio"` / `aria-checked` (no `aria-pressed`), preserved `baseline-choice-*` and `baseline-choice-speak-*` testids, speaker never nested inside radio and clicking speaker never selects, roving tabindex + arrows/Home/End/Space/Enter + number keys `1`-`4` (and ignoring inputs/dialogs), single-column trigger (> 28 chars or line break), held-choice badge/hint + busy disabled state, optional icon/image props.
- Ran `pnpm --filter @aivo/web exec vitest run` on:
  - `src/components/assessment/choice-shell/__tests__/ChoiceShell.test.tsx` — PASS
  - `src/app/onboarding/baseline-adaptive/__tests__/AdaptiveBaselineRunner.test.tsx` — PASS
  - `src/app/onboarding/baseline-adaptive/__tests__/AdaptiveBaselineRunner.consent.test.tsx` — PASS
  - `src/app/onboarding/baseline-adaptive/__tests__/lj-ws3-discovery-child.test.tsx` — PASS
  - `src/app/onboarding/baseline-adaptive/__tests__/school-proctor-runner.test.tsx` — PASS
  - `src/components/learner/lesson-shell/ChoiceGrid.aac.test.tsx` — PASS (8/8)
  - `src/components/learner/lesson-shell/RevealRender.test.tsx` — PASS (6/6)
  - `src/components/learner/lesson-shell/StageKillSwitchDraftContinuity.test.tsx` — PASS (3/3)
  - `src/components/marketing/tour/__tests__/ProductTour.test.tsx` — PASS (8/8)

### Playwright visual & overflow check
- Added `apps/web/src/components/assessment/choice-shell/visual-check.mjs` and ran `node apps/web/src/components/assessment/choice-shell/visual-check.mjs` against real `@aivo/design-tokens` CSS, `FlowSurface.module.css`, and `choice-shell.module.css` at `360`, `390` (`390x844`), `640`, `768`, `1024`, and `1280px` across all required fixtures (`"photosynthesis"`, `"1,000,000,000"`, `"3/4+1/8=7/8"`, `"x² + 2x + 1 = 0"`, 60-character sentence `"A turn that goes the opposite way from the hands of a clock."`, and Arabic RTL `"البناء الضوئي في النباتات الخضراء"`).
- **Before (base-commit layout)**: reproduced label-speaker collisions and tile escape at `640px` (`photosynthesis`, `1,000,000,000`, `3/4+1/8=7/8`, `x² + 2x + 1 = 0`) and `768px` (`photosynthesis`), plus `"Skip this one"` pushed below the 844px fold at `390x844`.
- **After (`ChoiceShell`)**: 0 document overflows, 0 tile overflows, 0 label-speaker intersections at every width and fixture, all tiles >= 64px tall, all speaker targets >= 44x44px, and both confirm (`That's my answer`) and skip (`Skip this one`) buttons visible in the first screen at `390x844`.

### Screenshots (`.agent-handoff/screenshots/`)
- Before:
  - `.agent-handoff/screenshots/before-core-360.png`
  - `.agent-handoff/screenshots/before-core-390.png`
  - `.agent-handoff/screenshots/before-core-640.png`
  - `.agent-handoff/screenshots/before-core-1280.png`
- After (core fixtures across all 6 widths):
  - `.agent-handoff/screenshots/after-core-360.png`
  - `.agent-handoff/screenshots/after-core-390.png`
  - `.agent-handoff/screenshots/after-core-640.png`
  - `.agent-handoff/screenshots/after-core-768.png`
  - `.agent-handoff/screenshots/after-core-1024.png`
  - `.agent-handoff/screenshots/after-core-1280.png`
- After (60-character single-column fixture):
  - `.agent-handoff/screenshots/after-longSentence-390.png`
  - `.agent-handoff/screenshots/after-longSentence-640.png`
  - `.agent-handoff/screenshots/after-longSentence-1280.png`
- After (Arabic RTL fixture):
  - `.agent-handoff/screenshots/after-arabicRtl-390.png`
  - `.agent-handoff/screenshots/after-arabicRtl-1280.png`

### Static, i18n, mobile & design-system checks
- `pnpm --filter @aivo/web i18n:check` — PASS (0 issues across 9 target locales)
- `node scripts/ci/check-design-system.mjs` — PASS
- `node --test apps/mobile/src/__tests__/baseline-access.test.ts apps/mobile/src/__tests__/contract.test.ts` — PASS (32/32)
- `node apps/mobile/scripts/audit-design-tokens.mjs` and `node apps/mobile/scripts/audit-hardcoded-copy.mjs` — PASS
- `NODE_OPTIONS="--max-old-space-size=8192" pnpm --filter @aivo/web typecheck` — PASS (0 errors)
- `NODE_OPTIONS="--max-old-space-size=6144" pnpm --filter @aivo/web lint` — PASS (0 errors, 0 warnings in touched files; admin-no-mock and api-no-fabricated-success passed)

## Checks not run / environment notes
- Full mobile `tsc --noEmit` / Jest RN component suite was not run because Expo mobile dependencies are not installed in the web-workspace frozen install; static mobile tests (`baseline-access.test.ts`, `contract.test.ts`), `audit-design-tokens.mjs`, and `audit-hardcoded-copy.mjs` all passed.

## Follow-ups & regeneration notes
- **Picture / icon choices for K-2 (follow-up)**: `RenderChoice` in `apps/web/src/lib/api/baseline-new.ts` (and the corresponding render projection in `services/assessment-svc`) was intentionally left unchanged per scope. `ChoiceShellOption` already accepts optional `icon` and `image` (`{ src, alt }`) props, so extending `RenderChoice` with optional `icon` / `image` fields in a follow-up will plug straight in without layout changes.
- **Regeneration needed by lead**: None. No OpenAPI contracts, policy digests, or `@aivo/design-tokens` source files were modified. When merging `apps/web/messages/*.json`, merge the additive top-level `choiceShell` object cleanly.
