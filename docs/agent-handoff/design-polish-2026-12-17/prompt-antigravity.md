# Antigravity: phone app, interaction and access QA

From the lead. Read `SHARED-BRIEF.md` and `README.md` first; every rule there holds. Push to `integration/design-polish-2026-12-17` only. Report in `report-antigravity.md`.

## Your lane (paths you may change)

- `apps/mobile/**` (components, screens, theme, tests, Maestro flows run locally only)
- Focus, keyboard, touch and state behaviour in `apps/web/src/components/**` (Codex owns structure and CSS in the same files; touch CSS only for target size and focus visibility)
- Minimum-size fixes for DP-05 in the files `README.md` lists
- New browser checks: `e2e/tests/ui/design-polish-*.ui.spec.ts` (the `.ui.` is required: the browser project runs only `*.ui.spec.ts`)

Not yours: the look of buttons and selection states (Codex, after Gate P), flags, workflows and visual baselines (lead), services and fixtures (Devin).

## A1. Controls under the floor (now, no gate)

Raise every adult control under 44 px to at least 44 px of hit area (DP-05), starting with `STAFF_QUIET_BUTTON` (`staff-iep/ui/StaffPage.tsx:22`) and the `min-h-[40px]`, `min-h-10` and 36 px controls in `iep-canonical`, `admin`, `learner/lesson-shell`, `home`, `staff-iep` and `family-iep/engage`. Learner controls stay at least 64 px (D11). Where a visual change is needed, enlarge the hit area without changing the drawn size, so it does not wait for Gate P.

## A2. Interaction checks written now, against today's behaviour

Add `e2e/tests/ui/design-polish-buttons.ui.spec.ts` and `design-polish-public.ui.spec.ts` that load the local app and check:

1. Every visible action on the public home, families page, sign-in and `/design-system` primitives card has a visible keyboard focus ring with at least 3:1 contrast, is reachable by Tab in reading order, and has a hit area of at least 44 × 44 px (64 for learner screens).
2. A loading button sets `aria-busy="true"`, keeps its width, and ignores a second click (this fails today; mark the expected-failure in your report, not with `test.fail`, and leave it red until Codex's C0 lands).
3. The public menu opens and closes with Enter, Space and Escape, returns focus to the trigger, and closes when focus leaves it.
4. On sign-in at 390 × 844, the sign-in button is reachable without passing the whole role list once Codex's C0 for DP-08 lands.

Write the checks to read the switch state the page renders with; run them with the public-site and access switches on and off locally.

## A3. Narrow width, zoom and right-to-left (now)

Capture the public home, families page, sign-in and the gallery's buttons card at 320 px, at 1280 px with 200% zoom, and in Arabic at 390 px. Report every label or heading that breaks mid-word, overflows, or clips (DP-15, `overflow-wrap: anywhere` in `PublicSite.module.css:9` and `AccessFrame.module.css:14`). Propose the CSS fix in your report; Codex applies it.

## A4. One button on the phone (after Gate P)

Today five components are each called `Button` (`preparation/Parts.tsx:199`, `components/lessonShellWholeLearnerShared.tsx:62`, `components/learning-experience/ui.tsx:29`, `components/mobile-learner-auth-b/lx.tsx:34`, `components/stage/band/p7NativeUi.tsx:48`), beside nine specialised ones.

1. Build one adult `Button` and one learner `Button` in a shared mobile component file, to the approved spec: the same variants, sizes and states as the web, a pressed state on `Pressable`, a disabled state without a dashed edge, a loading state with `accessibilityState={{ busy: true }}`, and the platform's own haptic only where the app already uses haptics.
2. Move the five `Button`s and the specialised ones onto it, one screen group per commit, with before and after captures on an iPhone 15 and a Pixel 8 size, and on a tablet.
3. Replace the hex literals in the screens you touch with the theme's tokens.

## A5. Selection and focus after Codex's C2

When Codex lands the selection language, check every segmented control, chip, tab and toggle on web and phone for `aria-pressed`, `aria-selected` or `aria-checked` as fits, arrow-key behaviour for tabs and segments, and a selected state that does not rely on colour alone.

## A6. Report

For each item: commits, the checks added and whether they pass, captures, and anything Codex must change.
