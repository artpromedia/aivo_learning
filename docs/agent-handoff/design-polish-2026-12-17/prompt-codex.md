# Codex: design system and web screens

From the lead. Read `SHARED-BRIEF.md` and `README.md` first; every rule there holds. Push to `integration/design-polish-2026-12-17` only. Report in `report-codex.md`.

## Your lane (paths you may change)

- `design/samples/2026-12-polish/**` (new)
- `apps/web/src/components/primitives/**`
- `apps/web/src/components/public-site/**`, `components/marketing/**`, `components/gate3/**`
- `apps/web/src/components/auth/**` for look and layout (Antigravity owns focus and keyboard behaviour there)
- `apps/web/src/components/{staff-iep,family-iep,family,parent,adult-workspace,admin,shell,states,onboarding,facilitator,teacher,iep-canonical}/**` for button, selection and colour changes only
- `apps/web/src/app/design-system/**`
- `apps/web/src/app/globals.css`, `app/account-access.css`, `packages/design-tokens/tokens.json` (regenerate `src/generated/*` with its script; never hand-edit the output)

Not yours: feature flags, workflows, visual baselines (lead); the phone app (Antigravity); services and fixtures (Devin).

## C1. Samples for Gate P (first, before any change to the look)

Build static samples in `design/samples/2026-12-polish/`, in the style of `design/samples/2026-12-clean/`:

1. **One adult button family:** primary, secondary, tertiary (true ghost, no border), danger and link-style, each at rest, hover, pressed, keyboard focus, disabled and loading; three sizes that really differ in height (for example 40, 48 and 56 px, with the 48 px floor kept for touch through padding or hit area, as you judge); icon-only; full-width. Show it on ink (P1 option a) and violet (option b), and in the two shapes of P2.
2. **One selection language:** segmented control, choice chips (single and multi), tabs, toggle, and a "current page" nav item. Recommendation on file: violet means selected or current, and nothing else.
3. **The sign-in card, the public home (hero, header, proof band, how it works, footer) and the cookie banner** redrawn with 1 and 2, at 390 and 1440 px, in English and Arabic.
4. **Three hero and proof options** for P4. Use only claims the registry holds; mark any slot that needs a sourced figure from Devin (D2).

Hover may shift tone and shadow but must not move layout; pressed darkens or insets; disabled lowers contrast and drops the shadow without a dashed border; loading keeps the width, shows a spinner that turns (and stops under `prefers-reduced-motion`), and sets `aria-busy`. Every state passes 4.5:1 for text and 3:1 for the control edge against its background, and works under `forced-colors`.

Send the lead one page that links every sample and lists the four Gate P questions. The lead takes it to the owner. Stop C2 to C6 until the lead records the answer in `LEAD.md`.

## C0. Fixes that do not wait for Gate P

- **DP-02 spinner and links:** make the loading icon turn (`Button.tsx:67`), stop the dashed border appearing because of loading, and make `loading` on a link button set `aria-busy` and block a second activation.
- **DP-07:** the school sign-in button must not look dead. Either enable it and ask for the email after the click, or keep it disabled with visible text saying an email is needed, linked by `aria-describedby`. Keep one route for school staff and remove the duplicate link if the two go to the same place; if they do not, say where each goes in your report. Devin's D1 tells you whether the school can be found without an email.
- **DP-08:** on phones put the sign-in fields and button before the role list, or collapse the role list to the last-used role with a "Not a parent?" control. Keep it keyboard and screen-reader clear; Antigravity checks it (A2).
- **DP-12:** cookie banner text at 14 px at least, buttons on today's tokens.
- **DP-14:** fix `SessionExpired` (`components/states/Banners.tsx:84-99`) for a light card; remove the developer note from the gallery header; relabel the gallery's type card to what the product uses.

## C2. Rebuild the web primitive (after Gate P)

Rebuild `primitives/Button` and `Primitives.module.css` to the approved spec. Keep the props the 135 current callers use. Make `secondary`, `tertiary` and `danger` distinct; retire `outline` and `dark` as aliases with a deprecation comment. Add a `SegmentedControl`, `ChoiceChip` and `Tabs` treatment to the primitives for the selection language. Put the colours, radii, heights and motion durations in `packages/design-tokens/tokens.json`, not in the CSS.

`AdminButton` keeps its action contract (a handler, submit or form action is required; navigation is always a link) and draws through the primitive. `STAFF_*_BUTTON` constants become thin wrappers over the primitive's class output, or are replaced, so a staff button cannot change colour with its wrapper.

## C3. Migrate the web screens (after C2)

One commit per area, each with before and after captures at 390, 834 and 1440 px, switch on and off:

1. Sign-in and the access frame (DP-06): violet only for the selected role or segment; links in ink.
2. Public site: header with a sign-up action beside "Log in", and on phones one primary action in the header, not a full-width "Log in" bar (DP-10); the approved hero (DP-09); grouped footer (DP-11); cookie banner (DP-12); the icon-button pair (DP-04).
3. Family workspace and parent screens.
4. Educator, staff IEP and family IEP.
5. Customer admin (`admin/v3`) and its frames.
6. States kit and the gallery, which then shows only the approved system (DP-14).

In each area, replace raw `<button>` elements that draw an action with the primitive and replace hex literals with tokens (DP-13). Antigravity raises the controls under 44 px (DP-05) before Gate P; rebase onto those commits rather than redoing them. Leave learner-stage buttons on their own `--stage-*` tokens; check those tokens resolve to the D1 accent.

## C4. Report

For every item: what changed, commits, evidence, and the count of raw `<button>` and hex literals in each area before and after (Devin's script, D4, prints them).
