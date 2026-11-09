# 15 — Developer Handoff & Claude Code Packets

## Exact existing-file mapping (change targets)

**Platform admin**: `lib/rbac/roles.ts` (add engineering/care; keep ROLE_ACCESS shape) · `components/nav/platform-admin-nav.ts` (+platform-config, +exports navKeys) · `components/shell/PlatformShell.tsx` (+impersonation/break-glass chrome, drawer mode) · `PlatformSidebar.tsx` (rail/drawer) · `PlatformTopbar.tsx` (chips at narrow widths) · `ui/DataTable.tsx` → `ui/AdminDataGrid.tsx` (contract 14; old file deprecated after consumers migrate) · `ui/Kpi.tsx`/`StatStrip.tsx` (+freshness/source) · `ui/charts.tsx` (+ChartCard wrapper) · `lib/auth/audit.ts` (+ack path → receipt persistence) · `app/platform/settings/SettingsClient.tsx` (split → platform-config console) · new `app/platform/config/**`, `app/platform/exports/**` · `src/copy.ts` (centralized copy, A1).

**Customer admin**: `app/admin/district/layout.tsx` + `app/admin/school/layout.tsx` (**remove platform_admin**) · `components/shell/nav-config.tsx` → admin registry module (02) · `components/shell/Sidebar.tsx`/`RoleAppShell.tsx` (responsive modes — shares unified W4 components) · new consoles: `app/admin/district/{sso,scim,exports,integrations,notifications,branding}/**`, `app/admin/school/{settings,audit,roster-status}/**`, SPED nav in `admin/layout.tsx` area logic · `components/admin/*` upgraded per 05–08 · `components/admin/ImpersonationBanner.tsx` (+timer/end action).

**Packages/services**: `packages/design-tokens` admin namespace (04) · `packages/state-contract` admin ids (12) · admin-svc (org SSO/SCIM/export/compliance APIs), identity-svc (customer step-up, SSO mgmt), integration-svc (SCIM tokens/activity), data-governance-svc (export jobs, retention), audit-svc (ack + receipt store) — every net-new endpoint enumerated inside its packet; none invented silently.

## New-file recommendations
Per-console client/page pairs mirroring the platform pattern (`page.tsx` server gate + `*Client.tsx`); `components/admin-grid/**` shared grid; `components/receipts/**`; `components/export/**`; `components/sso/**`, `components/scim/**`; `lib/step-up/**` (customer twin of platform lib).

## Deprecations
`ui/DataTable.tsx` (after A3 migration) · direct-form config editing in `SettingsClient.tsx` (after A5/C console) · `platform_admin` allowances in customer layouts (A2) · bare KPI renders without freshness (A4/A5 sweep) · any client-side full-list pagination in admin consoles (A3 sweep list included in packet).

## Migration sequence & packets

**A1 Tokens + copy centralization** — Inspect: both globals/tailwind configs. Change: design-tokens admin namespace; platform `copy.ts`. Tests: token snapshot; no-hex-drift grep. Accept: both apps consume generated tokens. Rollback: generated files revert.

**A2 Boundary hardening** — Inspect: customer admin layouts, session roles. Change: remove platform_admin; add engineering/care roles + ROLE_ACCESS; care excluded from impersonation. API: none. Audit: role-change events exist. Tests: layout gate units; Playwright SRE-05/SUP-05 forbidden journeys. Accept: no ordinary platform access in customer app; 9 role families live. Rollback: flag-gated allow-list.

**A3 AdminDataGrid** — Inspect: DataTable consumers (tenants, coupons, learners, support, audit + district/school lists). Change: grid per contract; server-cursor endpoints per list (admin-svc pagination — enumerate; where an endpoint lacks cursor support, packet lists it as backend requirement). States: loading/empty/error/permission-limited/partial. A11y: aria-sort, labeled selection, card mode. Tests: grid unit, keyboard sort, Playwright URL-state; visual: dense/comfortable/RTL/card. Accept: no admin console client-paginates a full dataset; zero inert bulk buttons. Rollback: per-console migration.

**A4 Permission-state system** — Change: PermissionBoundary/ReadOnlyNotice/AccessRevoked/PermissionChanged + narrowed-access chrome; wrong-environment panel. Tests: 403-mid-session Playwright (APERM-01); unit per state. Accept: every state in 12 §permission renders per spec.

**A5 Receipts + audit confirmation** — Change: OperationReceipt; audit ack path (audit-svc receipt store + `audit.pending→confirmed` transitions; stdout fallback keeps `delayed`); banner copy truthful; block-on-audit-failure rule. API: audit-svc ack endpoint (backend req). Tests: AAUD-01; receipt render matrix. Accept: no unconditioned "every action is audited" claim; every high-risk op returns a receipt.

**A6 Export workflow** — Change: ExportWizard/JobCard + platform Exports + district Reports&exports + policy matrix enforcement + customer step-up lib. API: data-governance-svc export jobs (list/create/cancel/download-sign; backend req where absent). Tests: PSA-06/DA-07/SA-06; policy-removed-fields unit; download-audit check. Accept: no synchronous PII dump anywhere; downloads short-lived + audited.

**A7 SSO console** — per 09; API: identity-svc org-SSO mgmt (metadata validate, test login, enforcement schedule — backend req list). Tests: DA-04 incl. lockout-prevention gates (cannot enforce w/o verified domain + green test + break-glass). Accept: enforcement impossible to reach without safeguards.

**A8 SCIM console** — per 09; API: integration-svc token lifecycle + activity (backend req list). Tests: DA-05 one-time display (assert plaintext never re-fetchable); rotate overlap; emergency revoke. Accept: token plaintext appears exactly once.

**A9 Compliance models** — per 06/07 §G; API: admin-svc compliance controls/evidence endpoints (partially exist via iep/transition/residency — packet maps them; net-new: evidence registry). Tests: DA-06 methodology drawer; score-never-platform assertion. Accept: no platform score rendered in customer app.

**A10 Responsive shells + journeys** — nav modes (11), SPED workspace nav, journeys 13 wired in Playwright + axe, visual matrix (16). Accept: ANAV-01 passes at 320–1440 + 200% both apps.

Each packet also carries (per brief): permissions touched, step-up scopes, audit events, DB implications, loading/empty/error/partial states, responsive + a11y behavior, localization keys, unit/integration/Playwright/visual tests, acceptance criteria, rollback.
