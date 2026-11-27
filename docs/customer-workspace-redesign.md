---
status: archived
owner: release-engineering
last_verified: 2026-11-27
---

> **Archived on 2026-11-27.** Historical record, kept for reference. It is not current guidance and may contradict the code. Current documentation is indexed in `docs/README.md`.

# Customer workspace redesign — Parent, Teacher, Caregiver, School Admin, District Admin

Status: phase 1 (visual system + shell + homes + admin dashboard primitives).
Scope: the customer app `apps/web` (and, via `native.workspace`, `apps/mobile`).
The internal control plane `apps/platform-admin` is a separate product with
its own `admin.workspace` tokens and is out of scope here.

## 1. What stays (behavioral contracts)

The redesign is a restyle of the real composition, not a new IA:

| Contract | Where | Kept as-is |
|---|---|---|
| Role home priority ladder: header → L1 one next action → L2 priority inbox → L3 story → L4 utility, optional rail | `components/home/RoleHomeShell.tsx` | ordering, analytics events, one primary action |
| Deliberate learner / grant selection before learner-scoped reads | `HomeContextHeader` `ContextSwitcher` (`mustChoose`) | unchanged |
| Truthful states: partial ≠ all-clear, restricted = one quiet row, unavailable ≠ 0 | `HomeBits` (`PartialDataState`, `AccessRestrictedState`, `CompactEmptyState`) | unchanged semantics, amber/lock treatments kept |
| One registry for web desktop/tablet/phone + native nav | `packages/nav-registry` → `ResponsiveNavigation` | destinations, order, tabs, learner-scoped disabling |
| Shared customer-admin shell, server-built scoped view model, role-filtered sources | `AdminDashboardShell`, `lib/admin-dashboard/*` | unchanged; only presentation |
| Admin nav partition (sidebar ≥1280, rail 768–1279, 4 tabs + More <768) | `AdminResponsiveNav`, `adminNavGroups`, `adminPhoneLayout` | unchanged |
| Chart ↔ table parity, shape + dash per series, gaps not zeros | `admin/charts/AdminCharts.tsx` | unchanged; series colours only |

## 2. Visual system

Tokens (`packages/design-tokens/tokens.json`):

- `root.workspace` — `canvas #FFFFFF`, `panel #F6F5FB`, `panel-strong #EEECF6`,
  `border #E8E6F1`, `pill-active #1B1A22` / `pill-active-fg #FFFFFF`,
  `pill-hover #F0EFF6`, `series-primary = brand.600`, `series-secondary #DB2777`,
  radii `panel 28px`, `card 22px`, `row 16px`.
- `.theme-workspace` — the scope class applied by `RoleAppShell` and
  `ParentShell` (replacing `.theme-warm`): white canvas, lilac `surface`, cool
  ink scale (`fg-3 #5E5A6E` ≥ 5.6:1 on every workspace surface), cool borders,
  flat card shadow. High-contrast and sensory-focus preferences re-apply on top
  (`:root[data-contrast="high"] .theme-workspace`,
  `:root[data-sensory="focus"] .theme-workspace`).
- `native.workspace` — the same values for React Native.

The warm variant (`root.workspace-warm`, selected by
`data-workspace-theme="warm"`) uses `fg-3 #56645C` for muted text on web and
native. This holds 5.21:1 on its `panel #E7EDDF` and 4.68:1 on
`panel-strong #D8E3CB`; the former `#64736B` failed normal-text AA on both.
Token tests require all four warm foregrounds to meet 4.5:1 on every text
surface. The classic workspace palette and semantic status colours are unchanged.

The runtime warm selection applies to all web surfaces, including marketing,
onboarding, settings, learner screens, and the internal platform-admin portal.
Set `AIVO_WORKSPACE_THEME=classic` on web or platform-admin to roll back to the
classic palette. Mobile uses the public workspace-theme endpoint and persists
the selected palette; a server-side change takes effect on the next app launch.

Tailwind (`apps/web/tailwind.config.ts`): `ws-canvas`, `ws-panel`,
`ws-panel-strong`, `ws-border`, `ws-pill`, `ws-pill-fg`, `ws-pill-hover`,
`series-primary`, `series-secondary`; radii `rounded-panel`, `rounded-ws-card`,
`rounded-ws-row`. These are `var()` colours: no opacity modifiers.

Colour roles: purple = primary action and first data series; magenta = second
series only; charcoal = current navigation location; status meaning always
from the semantic status colours (emerald / amber / red / sky / violet setup)
plus a glyph or word — never from purple/magenta alone.

Component mapping:

| Surface | Treatment |
|---|---|
| Active nav entry (sidebar, More sheet) | charcoal pill, white label |
| Active rail / bottom tab | charcoal pill behind the icon, ink label |
| L1 `PrimaryActionCard` | lilac panel, 28px radius, white icon tile, purple CTA |
| L2 `PriorityInbox` | lilac panel containing white 16px rows, pill row actions |
| Story / rail cards | white 22px cards on the canvas, border, no shadow |
| Admin KPI cards | lilac panels, 34px tabular figure, white scope/period chips |
| Admin queue + activity | lilac panels; insight/chart panels stay white |
| Admin period control | segmented pills, charcoal = selected period |
| Chart series | `series-primary` solid + circle, `series-secondary` dashed + square |

## 3. Route and permission inventory

Web routes come from `packages/nav-registry/src/registry.ts` (family roles) and
`apps/web/src/components/shell/nav-config.tsx` (customer admin). Every route is
server-gated by its layout (`requireRole`) and by the owning service.

**Parent** (`/parent/*`, `requireRole(["parent"])`): home · progress* · IEP*
(`/parent/learners/[learnerId]/iep`) · messages · learners · sessions* ·
calendar* · reports* · notifications · team* · focus* · privacy · resources ·
settings. Phone tabs: home, progress, IEP, messages. `*` = learner-scoped:
disabled with a reason until a learner is selected.

**Teacher** (`/teacher/*`): home · students · IEP · messages · classroom sync ·
assignments · gradebook · quizzes · syllabus · calendar · reports · settings.
No class switcher and no "today's teaching" schedule are rendered — no
multi-class or schedule read exists (`TeacherHomeV2` header).

**Caregiver** (`/caregiver/*`): home* · progress* · assignments* · messages ·
learners · goals* · brain* · sessions* · calendar* · reports* · notifications ·
access · resources · settings. Access is grant-bounded
(`docs/caregiver-therapist/04-permissions-and-policy.md`); no billing,
delegation, legal-consent or ownership destinations exist for this role.

**School Admin** (`/admin`, `/admin/school/*`, school-scoped by session):
overview · SPED workspace · SPED reviews · caseload · interventions · classes ·
learners · staff · reports · notifications · learner import · classroom sync ·
devices · settings.

**District / sponsor Admin** (`/admin`, `/admin/district/*`,
`/admin/compliance/*`, org-scoped by session): overview · schools · learners ·
staff · school admins · families · invitations · provisioning · activity ·
analytics · evidence · IEP compliance · compliance packs · transition ·
residency · trust & safety · interventions · classrooms · curriculum · baseline
policies · devices · usage · exports · SSO · SCIM · integrations · migration ·
district settings · settings. Sponsor organizations keep their terminology via
`org.term.*` label substitution.

## 4. Phases

1. **This change** — tokens, `.theme-workspace`, shell chrome and nav states,
   home primitives (all three family homes), customer-admin dashboard
   primitives and chart series.
2. Wide-screen workflow pills for the customer-admin groups (`adminNavGroups`)
   with contextual second-level navigation; requires the admin visual goldens
   (`E2E_VISUAL=1`) to be regenerated.
3. Native homes (`apps/mobile/src/components/home/HomeKit.tsx`) on
   `native.workspace`.
4. Route-group templates (lists, detail, forms, dialogs, receipts) across the
   remaining `/parent`, `/teacher`, `/caregiver` and `/admin` pages.
