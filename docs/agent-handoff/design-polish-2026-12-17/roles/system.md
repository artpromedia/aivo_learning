# System review: building blocks across every app

How many separate versions of each building block exist across `apps/web`, `apps/platform-admin`, `apps/mobile`, `apps/help-center`, `apps/shop` and `packages/*`, at `5acd13a7`. Counts exclude tests. The lead re-checked the font weights, the `font-extrabold` count and the existing ratchet. "Warm" is the default theme (`resolveWorkspaceTheme()` returns warm unless `AIVO_WORKSPACE_THEME=classic`); in warm, radius sm 6 px, md 8, lg to 3xl 12, action 16, input 14, card 20, pill 999.

## Two token facts behind most of the drift

1. **The primary button's colour depends on its wrapper.** At root `--action-bg` is violet `#6331C8`; inside `.theme-workspace` or `.theme-warm` it is ink `#28233F` (`packages/design-tokens/tokens.json`). Every adult shell adds `theme-workspace`, so `bg-action` is ink there and violet on sign-in, onboarding and learner screens. `.theme-cool` lacks the ink override, so its buttons are violet. On top of that, web hard-codes violet in `bg-primary` ×319, `bg-gradient-primary` ×47 and `bg-violet-*` ×113.
2. **Only two Inter weights ship:** 400 and 700 on web (`packages/design-tokens/src/fonts/faces.css`) and on the phone (`Inter_400Regular`, `Inter_700Bold`). Web uses `font-extrabold` 2,570 times and `font-semibold` 1,674 times; both render as 700, which flattens every heading hierarchy.

## Inventory

| Block | Versions today | Recommended single version |
| --- | --- | --- |
| App shells and nav | `RoleAppShell`, `ParentShell`, `FamilyWorkspace`, `EducatorShell` (+ `FacilitatorShell`), `LearnerAppShell`, `AdminConsoleShell`, v2 `OrgShell`, v3 `ConsoleFrame`, platform `PlatformShell` / `PlaneFrame` / `WorkforceConsole`, phone `navchrome` + `MobileScreen`; seven pre-sign-in frames (`AuthShell`, `InnerAuthShell`, `AuthScreenShell`, `AccessFrame`, `SetupFrame`, `LaunchFrame`, `CaseFrame`); twelve account menus; nine bells; eight current-page styles | One `AppFrame` in two densities: "workspace" (top bar, from `EducatorShell`/`FamilyWorkspace`) for learners, families and educators; "console" (sidebar, from v3 `ConsoleFrame`) for organisation and platform admins. Shared header, account menu, learner switcher, bell and one current-page style. |
| Page header | `AdminPageHeader` 54 files (20 px), `StaffPageHeader` 22, `TeacherPageHeader` 19, `CarePageHeader` 20, `FamilyPageHeader` 16, two section headers, platform `PageHeader` 79, help-centre page kit 11; 327 web `<h1>` in 15 sizes; the primitives `Eyebrow` has 0 importers while 484 hand-made eyebrows use 18 tracking values | `PageHeader` (eyebrow, title, lede, actions, breadcrumbs) from `StaffPageHeader` + `AdminPageHeader` breadcrumbs. |
| Buttons | `primitives/Button` (~130), `STAFF_*` (20), `TEACHER_*` (10), `ADMIN_*` (11, violet), `AdminButton` (1, gradient), `careButtonClass`, platform `Button` (40 px), help-centre `Button`, shop `.button`, phone `MobileButton` 70, `KitNativeButton` 17, `GradientButton` 12, `BandActionButton` 11, `OutlineButton` 6 and five local `Button`s, learner `StageAction`, `PRIMARY_CTA_STYLE` and others; raw `<button>` 2,360 in 583 web files, 270 platform, 23 help, 17 shop; 1,177 phone pressables | `Button`, `IconButton`, `ButtonLink` from `primitives/Button` once fixed; `MobileButton` as the native twin. |
| Cards | 336 card, panel, section or tile components; `primitives/Card` (61, 20 px), `STAFF_CARD` 20 px, `STAFF_PANEL`/`ADMIN_PANEL` 12 px, `TEACHER_CARD` 8 px, platform `Card` 12 px, help `Card` 8 px, `MobileCard` 20 px | `Card` with `Section` and `Panel` variants. |
| Figures and charts | `@aivo/admin-ui` (`KpiCard`, `TrendChart`, `Sparkline`, `Donut`, `RankedBars`, `StackedBar`) with 9 web and 3 platform importers; duplicated pairs in web and platform (`AdminCharts` / `ui/charts`, primary KPI card, stat strip); local tiles in teacher, staff, reports, IEP, phone; about 20 bespoke progress bars | `@aivo/admin-ui`. |
| Tables | `<table>` in 99 web, 34 platform, 5 help files; `AdminDataGrid` twice (web 351 lines, 39 importers; platform 775 lines, 20); teacher table classes, `RosterTable`, `MasteryTable`, `QueueTable`, workforce `Table`; `aria-sort` in 4 files | The platform `AdminDataGrid`, moved into `@aivo/admin-ui` with a pager, sticky first column and sorting. |
| Forms | `primitives/Input` + `Label` (36–40 importers) against 545 raw inputs, 220 selects, 166 textareas, 104 checkboxes, 57 date inputs on web; no Select, Textarea, Checkbox, Switch or Date primitive; six local toggles; input radius 6, 14 or 16 px; `aria-invalid` in 18 files | A `Field` kit (label, hint, error) around Input, Select, Textarea, Checkbox, Radio, Switch, DateInput; `MobileField` as the twin. |
| Dialogs | `Modal` (52), `ConfirmDialog` (12), `DestructiveDialog` (3), `AdminConfirmDialog`, `StepUpDialog` twice, platform `ConfirmDialog`, `IntelConfirmDialog`, `Drawer`, about 12 bespoke sheets, 29 phone modals; `@aivo/overlay-kit` already shared (45 importers) | `Modal`, one `ConfirmDialog` with a destructive variant, `Drawer`, `Popover`/`Menu`, all on overlay-kit. |
| Notices and toasts | 143 banner, notice, alert or toast definitions; `StaffNotice` 32 uses; `primitives/Toast` 83 importers; no toast in platform-admin or the phone | `Notice` (info, success, warning, danger) from `StaffNotice`, and `Toast`. |
| Loading, empty, error, denied | `components/states` (244 importers) beside 13 parallel kits; route-level `loading.tsx` / `error.tsx` on 4 of 408 web pages | `components/states`, plus route-level loading and error files per area. |
| Badges and chips | 190 definitions; `primitives/Badge` 19 importers; 5,519 Tailwind palette utilities on web and 2,101 in platform-admin against 191 status-token utilities | `Badge` with tones mapped to `status.*` tokens. |
| Tabs, segments, steppers | `primitives/Tabs` 5 importers; `role=tablist` in 23 files; `aria-pressed` segments in 142; seven steppers | `Tabs`, a new `SegmentedControl`, one `Stepper`. |
| Avatars and learner identity | `Avatar` (7), `AdminAccountAvatar`, a platform gradient square, two shell initials; `accountInitials` in 4 files; `TutorAvatar` twice; four web learner switchers plus two on the phone | `Avatar`, `LearnerIdentity`, one `LearnerSwitcher`. |
| Icons | lucide-react across web, platform and help; phone `icons.tsx` (43 paths); inline `<svg>` in 76 web files; emoji in 24 web and 27 phone files | lucide behind an `Icon` size wrapper; phone `icons.tsx`. |
| Type | Web still loads Fredoka, Nunito, JetBrains and Atkinson (`app/layout.tsx`); the learner stage asks for DM Sans and Manrope variables web never defines; gate3 loads Manrope and DM Sans; help and shop download them and render Inter; the phone loads Fredoka, Quicksand, Manrope, DM Sans, Nunito; 222 distinct web font sizes; 2,608 numeric phone font sizes | Inter at 400, 600 and 700 (ship 600, or ban `semibold`/`extrabold`), one type scale, Fredoka/Nunito only behind the learner rounded setting. |
| Colour | Hex: web 1,572 TSX + 466 TS + 460 CSS, platform 67, phone 140, shop 33; most frequent off-token: status hex copied from tokens (`#ECFDF5`, `#047857`, `#B45309`), the logo violet `#7C3AED` in 34 UI files, `#6836AA` / `#143F35` / `#FFFAF1` in marketing, gate3 and the adult workspace | Tokens only; the ratchet also counts Tailwind palette classes. |
| Radii, shadows, spacing | `rounded-lg` 1,428, `md` 860, `full` 649, `sm` 631, `pill` 578, `input` 545, `xl` 399, bare `rounded` 334, `card` 305, `action` 18; 80 radii in CSS modules; 32 arbitrary shadows; spacing tokens used 0 times; content widths 1080, 1180, 1200, 1224, 78rem, 1460 | Four radii (control 12, card 20, sheet 24, pill for chips only), two shadows, the spacing scale, two content widths. |
| Motion | Reduced motion handled globally (`globals.css:241`); hover lifts on `AdminButton` and a violet glow in platform-admin | One hover (tone), one press (darken), no lift. |
| Theme | `.theme-workspace`, `.theme-warm`, `.theme-cool`, the learner stage's light, dark and high-contrast; `approved-frontend.css` underlines `nav [aria-current]` in workspaces | One theme; contrast and low-stimulation modes as settings. |

## Component gallery

`/design-system` is hidden in production and wrapped in the legacy `AppShell`. It shows primitives, states and admin-ui, but not the kits production uses (teacher, staff, care, family, admin-console classes, `AdminDataGrid`, the three new shells, platform primitives), and it shows `Eyebrow`, which nothing imports. The phone gallery holds only `AdaptiveApprovals`.

## The ten largest sources of inconsistency, by screens touched

1. Buttons: 8+ systems, heights 36 to 49 px, 5 radii, 2 primary colours, 2,360 raw web buttons.
2. Primary colour: ink in adult shells, violet elsewhere, plus 479 hard violet fills.
3. Shells and nav: 9 web shells, platform-admin's 3, the phone's; 8 current-page styles; 12 account menus; switches give one role different chrome.
4. Status colours outside the tokens: 5,519 web and 2,101 platform palette utilities, not counted by the ratchet.
5. Radius: the same element at 4, 6, 8, 12, 14, 16, 20 and 999 px.
6. Type: missing weights, 15 h1 sizes, 222 font sizes, legacy fonts loaded in every app.
7. Role page kits that duplicate the primitives: about 150 page files.
8. State panels: 13+ kits; route-level loading and error on 4 of 408 pages.
9. Forms: about 930 raw controls against about 40 primitive users.
10. Badges, and admin widgets duplicated between web and platform-admin.
