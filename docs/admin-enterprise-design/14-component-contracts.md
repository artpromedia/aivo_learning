# 14 — Component Contracts

Format per component: purpose · key props · states (ids from 12) · a11y · responsive · reuse mapping (existing file to keep/extend ⟳, or ✳ create). Both apps implement from this one contract; platform density defaults differ (04).

## Shells & navigation
- **PlatformShell** ⟳ (`platform-admin/components/shell/PlatformShell.tsx`) — adds: impersonation/acting chip slot, break-glass band, drawer mode <1024/200%.
- **EnterpriseAdminShell** ✳ (wraps web `RoleAppShell` for admin group) — org chip + orgKind, school chip, SPED workspace label (exists), ImpersonationBanner slot (exists), responsive nav modes.
- **ResponsiveSidebar / CompactRail / MobileAdminNavigation** ✳ — registry-driven (02), badges, aria-current, skip link; kills `hidden lg:flex` for admin.
- **Topbar** ⟳ (`PlatformTopbar` + generalized customer topbar) — breadcrumb, search/⌘K (platform), bell, env chip (platform only), step-up chip, scope chips.
- **ScopeSwitcher / SchoolSwitcher** ✳ — persisted selection, revoked fallback, loading/empty; names never raw ids.
- **RoleBadge** ⟳ (sidebar operator card pattern) · **EnvironmentBadge** ⟳ (topbar env chip → extract) · **ImpersonationBanner** ⟳ (web exists; add timer + end action + platform twin) · **InternalUseBanner** ⟳ (PlatformShell band → extract; never in customer app) · **CommandPalette** ⟳ (exists; keep manage-filtering).

## Permission & security
- **PermissionBoundary** ✳ — renders children per access level; readOnly → strips mutating slots; noConsole → denied state; handles perm.changedWhileOpen via 403 subscription.
- **ReadOnlyNotice** ✳ — grantor, date, "What could Manage do?" disclosure.
- **StepUpDialog** ⟳ (exists platform — port to customer; contract: action label, scope, passkey→TOTP, error states, busy, cancel restores focus).
- **ConfirmDialog** ⟳ (exists) — adds: consequence copy slot, typed-name confirm variant, default focus Cancel, stays open on failure.
- **OperationReceipt** ✳ — fields per 10; audit status chip; DiffViewer slot; partial table slot.
- **SecretField** ✳ — write-only, replace-not-reveal. **OneTimeSecretDisplay** ✳ — blur-until-reveal, copy-confirm gate, never-again warning.
- **CertificateStatus** ✳ — subject/expiry/days-left glyph tiers. **SsoTestResult** ✳ — claims table + mapped outcome + per-claim diagnostics.

## Data display
- **DataTable → AdminDataGrid** ⟳ (rewrite `ui/DataTable.tsx` semantics): server-side cursor pagination/sort/filter (query-state in URL), saved views, column visibility + resize, dense/comfortable, sticky header, selection w/ labeled checkboxes + BulkActionBar (every action defined + confirmed; **Export routes to ExportWizard** — no inert buttons), keyboard nav + `aria-sort`, card representation <768, states: loading/empty/error/permission-limited/partial + freshness row, large-count friendly (never full-array client ops). 
- **DataCardList** ✳ (the <768 twin) · **FilterBuilder** ✳ (typed field/op/value chips, server-executed) · **SavedView** ✳ (named query-state, shareable URL).
- **ExportWizard / ExportJobCard** ✳ — per 10. **ImportJobStatus / JobProgress** ✳ — job states w/ progressbar semantics. **DiffViewer** ✳ — before/after config + roster preview modes.
- **ChartCard / AccessibleChart** ⟳ (`ui/charts.tsx` + geometry — wrap): name/desc/period/source/updated, table toggle, pattern+shape series, keyboard points, empty/partial/unavailable; download-data (authorized). **MetricCard/Kpi** ⟳ (`ui/Kpi.tsx`) — adds FreshnessBadge + source + link.
- **ComplianceScoreCard + MethodologyDrawer** ✳ — per 06 §G. **AuditTimeline / ActivityTimeline** ✳ — receipt rows, actor chips, acting-for. **StatusBadge/RiskBadge/FreshnessBadge/DataQualityBadge** ✳ — glyph+text, token colors.
- **ScimActivityTable** ✳ — AdminDataGrid preset w/ retry actions.

## States & feedback
- **ErrorState / EmptyState / PermissionDenied** ⟳ (web `states/*` — reuse in both apps) · **PartialDataState / AccessRevoked / SessionExpired / ConflictState** ✳ per 12 · **Drawer/Modal** ⟳ (platform Drawer + web Modal — align focus contract) · **Toast/Banner** ⟳ (never sole record of failure) · **FormField/Combobox/DateRangePicker** ⟳/✳ (web primitives base; DateRangePicker new, locale-aware).

## Customer-admin dashboard family (as built — `apps/web/src/components/admin/`)

The redesigned `/admin` dashboard shipped its own component family (server
components unless noted), replacing the deleted `DistrictOverview.tsx` /
`SchoolOverview.tsx` monoliths. All render from the pure view model in
`apps/web/src/lib/admin-dashboard/types.ts`:

- **AdminDashboardShell** — the ONE shared anatomy: toolbar → Needs Attention
  → ≤6 KPIs → decision panels → work queue + activity → inherited policies →
  collapsed signals; three role compositions, one shell.
- **AdminDashboardToolbar** — scope header (org/school name, orgKind chip,
  role chip, read-only chip), snapshot status, period links (only when
  `periodAware`), quick actions, refresh.
- **AdminAttentionCenter** — exception-first list; severity word + non-color
  glyph; all-clear collapses to one row; whole-row links.
- **AdminPrimaryKpiGrid / AdminPrimaryKpiCard** — ≤6 cards; `value: null`
  renders the state word (never 0); scope/period chips, methodology
  disclosure, provenance footer; threshold-driven warn/danger ring.
- **AdminInsightPanel** — accessible chart + textual insight + provenance +
  drill link; unreadable states render explanations, empty renders
  supportive copy.
- **AdminRoleWorkQueue** — top slice of real work with honest "showing N of
  M" + `aggregationPartial`; the dataset never moves to the browser.
- **AdminRecentActivity** — audited feed localizing from raw action codes;
  unreadable ≠ empty.
- **AdminSecondarySignals** — collapsed `<details>`; values only when
  countable, else state words.
- **AdminProvenance / AdminFreshnessBadge / AdminSnapshotStatus** — the
  read-state chrome: state chip, source name, `readAt`, `sourceAsOf` age
  (nothing rendered when the backend reported no data timestamp).
- **AdminMethodologyDrawer** — zero-JS compliance methodology record (06 §G);
  fulfills the **MethodologyDrawer** contract above for the district tier.
- **ManagedByOrganizationNotice** — inherited-policy lock state (renders only
  from a real policy source; today none exists, so it never renders).
- **ScopeSwitcher** — fulfills the ScopeSwitcher contract above; renders
  nothing with <2 real assignments (no fake dropdown) — absent today because
  the web session has no multi-school assignment model.
- **PermissionChangedState** — explained denied/no-context state with a safe
  destination (journey SPL-06 behavior).
- **AdminRefreshButton** (client) — the dashboard's one always-on client
  island; manual refresh only.
- **Charts: AdminTrendChart / AdminBarsChart / AdminDonutChart +
  ChartDataTable** (`admin/charts/AdminCharts.tsx`) — server SVG,
  title/desc/aria-labelledby, dash+marker series differentiation, gaps for
  null points (never zeros), "View as table" parity from the same data;
  fulfills the **ChartCard/AccessibleChart** contract for the customer
  dashboards.
- **Primitives: AdminButton / AdminButtonLink** (`admin/ui/AdminButton.tsx`,
  client) — discriminated action union (onClick | type:"submit" |
  formAction); inert buttons are compile errors; links require `href`.
  **AdminInteractiveCard / AdminStaticCard** (`admin/ui/AdminInteractiveCard.tsx`)
  — interactive = one whole-surface link with hover affordance; static =
  flat, never lifts, cannot carry a link.

Full behavioral contracts: `docs/customer-admin-dashboard.md`.

Each contract ships in the packet with: full props table, permission props (`access`, `stepUpScope`), localization keys, error behavior, web implementation target file, and the existing component it replaces (deprecation list in 15).
