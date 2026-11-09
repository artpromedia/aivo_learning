# Unified cross-platform experience — implementation receipt

The `design_handoff_unified` package splits the work into ten waves, each meant
to ship independently. This records what has landed, where it lives, and what
the next wave inherits.

## Landed

### W1 — one token source · `packages/design-tokens`

`tokens.json` compiles to `src/generated/tokens.css` (imported once in
`apps/web/src/app/layout.tsx`) and `src/generated/tokens.ts` (re-exported by
`apps/mobile/src/theme.ts`). Both generated files are committed, because
`apps/mobile` sits outside the pnpm workspace and aliases this package's source
directly through `babel.config.js`.

Neither `globals.css` nor `theme.ts` contains a colour literal any more.
`theme.ts` keeps its exact public API — `C`, `RADIUS`, `SPACE`, `shadow()`,
`tagStyle()`, `avatarBg()` — so no screen needed touching.

Two values were deliberately reconciled rather than preserved, and the token
test records both: mobile `bg` moves from `#F8F7FD` to the web's
`--canvas-cool` `#F4F1FA`, and the two different "primary light" values become
named steps on one brand ramp (`brand.400` is the web tint, `brand.500` the
mobile one).

Adding a colour: edit `tokens.json`, run
`pnpm --filter @aivo/design-tokens build`, commit the generated files.

### W2 — typography

Fredoka display / Nunito adult body / Quicksand learner body, on both
platforms. Rubik is gone from the web entirely. Families are referenced only
through `--font-display`, `--font-body-adult` and `--font-body-learner`, so a
future swap is a token change. Per-script fallbacks for zh/ja/ko/ar/hi are part
of the token emission rather than a hand-kept block.

### W3 — one navigation registry · `packages/nav-registry`

`NAV_REGISTRY` is the single typed list of destinations per role. The web
`nav-config.tsx` and the native `nav.ts` are thin adapters over it, and
`apps/mobile/src/__tests__/nav-registry-parity.test.ts` asserts registry ⊆
`routeParity.ts` on every run.

What the three hand-synced lists had lost, and now have back:

| Gap | Fix |
|---|---|
| Parent Notifications / Team / Privacy absent from the native nav (screens existed, deep-link only) | registry rows, priority 1 |
| Therapist Reports absent from the native nav | registry row |
| Caregiver Notifications absent from the native nav | registry row |
| Therapist `calendar` nav item with no web route | demoted to a documented native-only secondary destination — the screen is real, it just is not primary |
| Two live therapist routes for one job | `/therapist/caseload` is canonical and now carries the named roster table; `/therapist/clients` redirects |
| Web had no top-level parent Progress | `/parent/progress` added (frontend-only, active-learner scoped) |

The admin group stays declared in `nav-config.tsx`: those consoles split by
role rather than by section and have no mobile counterpart.

### W4 — responsive web navigation

`ResponsiveNavigation` picks `DesktopSidebar` (≥1024px, collapsible to a 72px
icon rail), `TabletRail` (768–1023px, 88px icon + label) or `MobileBottomNav`
(<768px, four labeled tabs + More), with `MoreMenu` behind the More control.
The breakpoint switch is pure CSS, so the server-rendered markup is already
correct before hydration.

Before this the web app had **no navigation at all below 1024px** — the sidebar
was `hidden … lg:flex` and nothing replaced it. Every role including the
learner is now navigable from 320px. Tab labels are always visible, targets are
44px, and the native rail's 9px labels move to the 11sp floor.

### W5 — authenticated identity

`ROLE_AVATAR` is deleted. Every signed-in user was seeing the design's sample
cast ("SH", "MA", "GL", "DR") as their own initials. Shell identity now reads
the authenticated user through `@aivo/identity-display`, whose initials
generator handles CJK, single-name and grapheme-cluster cases.

Every `id.slice(0, 8)…` label is gone from both apps — the audit named six
sites, the sweep found fifteen. Where a name read is refused or still in
flight, the UI says "name unavailable" in the user's language.

### W7 (selector half) — active learner

Persisted per user on both platforms (web storage, native secure store).
Resolution order: `?learnerId=` deep link > stored choice > first authorized,
every candidate re-checked against the server's list. A stored learner the
server no longer authorizes falls back to the first authorized one **and** says
so through the `access.revoked` panel.

### W8 — state taxonomy · `packages/state-contract`

The 22 state ids with their kind, whether recovery is mandatory, how the change
is announced, and the analytics name. Web gained the eight missing states as
real components (`SyncStates.tsx`, `AccessStates.tsx`); native `StateKit`
gained skeletons, the offline banner with queued-write count, stale,
sync.pending, rate.limited, access.revoked, conflict, restricted and
invite.expired — with every string keyed instead of hardcoded English.

### CI

`pnpm ci:design-system` (wired into `.github/workflows/ci.yml`) fails the build
on a hand-written colour in either token consumer, stale generated tokens, a
static persona table, an identifier used as a name, or a nav label under 11px.

## Not yet done

- **W6 — native navigation model.** `AppContext` still carries a single
  `screen` string: no per-tab stacks, no Android back semantics, no unsaved-
  change interception, no nav-state restoration. The chrome is registry-driven
  and identity-correct, so adopting react-navigation is now a routing change
  rather than a routing *and* chrome change. `setScreen` is the shim point.
- **W7 (IEP half).** `LivingIEP.tsx`, `IepLiving.tsx` and
  `CaregiverIepAdvisory.tsx` remain three implementations. The shared section
  model, the parent's full read-only mobile IEP, and the caregiver variant are
  untouched.
- **W9 — localization / RTL / switch access.** New chrome uses logical
  properties (`ms-*`, `border-e`, `text-start`) so it mirrors correctly, but
  the app-wide RTL sweep, the restart-explanation sheet, TTS locale mapping and
  the external-switch pathway are not done. New copy is English-only in
  `messages/en.json`; `pnpm i18n:mt` fills the other nine catalogs, which fall
  back to English until it runs.
- **W10 — dashboards + the full E2E/fixture matrix.**
