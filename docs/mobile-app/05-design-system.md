# Design system

## One token source

`packages/design-tokens/tokens.json` compiles to CSS custom properties for the
web and typed objects for React Native. `apps/mobile/src/theme.ts` is the RN
surface: StyleSheet-shaped helpers, the responsive hook, and re-exports. It
contains no colour literals of its own.

Add a colour there, run `pnpm --filter @aivo/design-tokens build`, and it lands
on both platforms.

## Typefaces — and the trap in the names

On **native** the token names invert the web's:

| Token | Face | Audience |
| --- | --- | --- |
| `FONT.heading` / `FONT.headingMd` | Fredoka | both (display) |
| `FONT.body` / `bodyBold` / `bodyMd` | **Quicksand** | **learner** |
| `FONT.adult*` | **Nunito** | **parent, teacher, therapist, caregiver** |

Nine adult surfaces — billing, care team, caregiver home, invitation
acceptance, password change, the assessment form, the Main Brain watch — were
setting body copy in `FONT.body`, i.e. the children's rounded face, mixed in
with Nunito everywhere else in the same app. Reading `FONT.body` as "the body
font" is exactly how that happens.

`npm run audit:design` enforces it, using the signal the codebase already
carries: **a style line that uses the slate palette is an adult surface**, so
it must not use the learner face. This rule is blocking and currently clean.

## Raw colour literals — reported, not enforced

There are **410 raw hex literals across 60 files**. `npm run audit:design`
prints the count; `--strict` lists every site.

This is reported rather than blocking on purpose. Converting each one needs a
named semantic token and a visual check on the screen that uses it — a real
migration, not a find-and-replace. Failing the build on undone work would only
teach people to skip the check. Making it blocking is the last step of that
migration, not a way to start it.

Exempt by design: `theme.ts` and `tierTheme.ts` (they re-export generated
tokens), pure white/black compositing values, and `transparent`.

## Themes

- **Learner** — calm, playful, cool-toned; larger controls; lower cognitive
  density; tutor personality; per-tier re-theming (Soft Meadow / Study
  Treehouse / Focus Studio) via `tierTheme.ts`.
- **Adult** — one professional slate system for all four adult roles, with
  role accents from the canonical token set. Not four unrelated visual systems.

## Shared components

`components/ui.tsx` (Avatar, Button, Card, Tag, GradientButton, …),
`components/chrome.tsx`, `components/navchrome.tsx` (BottomTabs, NavSheet,
NavRail, badges), `components/StateKit.tsx` (the 22-state taxonomy from
`@aivo/state-contract`, drawn for a phone), `components/NavChromeBits.tsx`
(BackButton, NavGuardDialog, `useUnsavedChanges`), `components/LearnerPicker.tsx`
(`useGuardianLearners`, `LearnerSwitcher`, `ScopeGate`).

Semantic variants, not role-specific duplicates.
