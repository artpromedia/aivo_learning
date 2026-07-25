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

Each contract ships in the packet with: full props table, permission props (`access`, `stepUpScope`), localization keys, error behavior, web implementation target file, and the existing component it replaces (deprecation list in 15).
