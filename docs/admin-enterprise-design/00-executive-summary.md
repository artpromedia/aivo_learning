# 00 — Executive Summary: AIVO Admin Enterprise Remediation

**Inspected**: `artpromedia/AIVO-LEARNING-ENTERPRISE-READY` @ `main`, 2026-07-24T23:39Z, resolved tree `38659c1b1b53` (head-commit sha not exposed by tooling — tree hash + timestamp recorded instead; re-pin at implementation start with `git rev-parse HEAD`).

**Scope**: design-and-handoff remediation of five admin surfaces — internal Platform Admin control plane (`apps/platform-admin`), District Admin, School Admin, SPED Lead (`apps/web/src/app/admin/**`), and sponsor-organization (nonprofit/foundation) administration. No production logic in this phase.

## What is already enterprise-grade (preserve, do not redesign)

- **Physical separation**: platform-admin is its own app/host/session/cookie/pipeline; middleware enforces host allowlist → route isolation → Cloudflare Access verification → strict CSP, all fail-closed with non-disclosing 404s (`middleware.ts`).
- **Server-side permission filtering**: nav + palette actions filtered by role BEFORE render (`PlatformShell.tsx`) — forbidden consoles never reach the browser.
- **Step-up**: `evaluateHighRisk` (permission + scope + 5-min expiry), passkey/TOTP `StepUpDialog`, live step-up chip in topbar.
- **Audit emission**: `HighRiskAuditEvent` with reason, ticketRef, before/after, request context; stdout + audit-svc.
- **Customer gates**: `/admin` layout excludes platform roles; district console behind deployment flag with an honest "not enabled" state; `ImpersonationBanner` exists.

## Gap → resolution map (detail in docs 01–16)

| Brief gap | Live evidence | Resolution |
|---|---|---|
| A Permission transparency | Read-only chrome partial; no expired/revoked/changed-while-open states | Permission state system (12) + PermissionBoundary/ReadOnlyNotice contracts (14) |
| B Demo-like data patterns | KPIs lack source/freshness labeling; audit "best-effort" but banner claims "Every action is audited" | Freshness/DataQuality badges (05, 14); audit pending/confirmed states (10) |
| C Platform configuration | `SettingsClient.tsx` only; no versioned config change flow | Config-management console design (05 §C) |
| D Sensitive exports | DataTable bulk bar renders an **inert Export button**; no export jobs | ExportWizard + job lifecycle + per-dataset policy matrix (10) |
| E SSO admin | No customer SSO console exists (district settings has none) | Full SSO console design (09) |
| F SCIM admin | No SCIM console exists | Full SCIM console design (09) |
| G Compliance posture | District `iep` page only; no methodology; no platform/district/school separation | Three-tier compliance models + MethodologyDrawer (06/07 + 14) |
| H Responsive admin nav | `Sidebar.tsx` `hidden lg:flex` (customer); platform sidebar fixed 264px, no rail/drawer | Responsive nav spec (11) + shells board |
| I Data tables | `DataTable.tsx` client-side filter/sort/paginate over full arrays | AdminDataGrid contract: server-side cursor ops, saved views, card mode (14 §DataTable) |
| J Accessible charts | `charts.tsx` custom SVG, no tabular equivalent/labels | AccessibleChart + ChartCard contract (14) |
| K Receipts | Mutations return toasts; no operation receipt | OperationReceipt contract + audit pending/confirmed (10) |
| L Mutation lifecycle | Ad-hoc per client | 14-state shared lifecycle (12) |
| M Scale | Client arrays; `pageSize=6` in-memory | Server-side contract everywhere (14); scale fixtures (16) |
| Role families | 7 platform roles (`roles.ts`) — brief requires 9 | Add `engineering`, `care` families + full access matrix (03) |
| Boundary leak | `admin/school/layout.tsx` grants `platform_admin` **ordinary** access | Remove; operators use audited impersonation only (03, 15 packet A2) |
| Sponsor orgs | Everything labeled "district" | Terminology model `orgKind: district │ nonprofit │ foundation` (02) |

## Migration sequence (packets A1–A10, detail in 15)

A1 tokens + two-context design system → A2 boundary hardening (school-layout fix, role families) → A3 AdminDataGrid → A4 permission-state system → A5 receipts + audit confirmation → A6 export workflow → A7 SSO console → A8 SCIM console → A9 compliance models → A10 responsive shells + journeys/tests.

## Companion design boards

`AdminEnterprise.dc.html` (project root; copy in `designs/`): sweep-1 — 1a platform shell w/ env + step-up + impersonation chrome, 1b customer/sponsor responsive shells, 1c permission-state strip, 1d export wizard, 1e SSO enforcement gates, 1f SCIM one-time token, 1g operation receipt + audit-delayed, 1h compliance methodology. Sweep-2 (gap-closure boards) — 2a AdminDataGrid contract (server cursor, saved views, bulk bar w/ defined actions, hidden-columns explanation, card mode, states), 2b platform configuration change (diff, justification+ref, schedule, version history + rollback), 2c high-risk destructive confirm (typed-name, impact/recovery copy, lifecycle strip), 2d impersonation start + customer banner, 2e accessible ChartCard (table toggle, pattern-coded series, unavailable variant).

## Design coverage map (sweep verified)

A→1c/1a · B→1a KPIs + 2e · C→2b · D→1d · E→1e · F→1f · G→1h · H→1a/1b + doc 11 · I→2a · J→2e · K→1g · L→2c strip + 12 · M→2a footer · flows #1→2c, #9/#10→2d, #11/#12→2b, #15–17→1f, #18/#19→1e, #20→1d; remaining flows reuse these patterns per 06–08 specs.
