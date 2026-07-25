# 01 — Current-State Inventory (verified @ tree 38659c1b1b53)

## Platform Admin app (`apps/platform-admin`)

**Routes** (all under `/platform`, gated by `requireConsole` + `NAV_PERMISSION`): overview `/platform`, system-health, jobs, tenants (+TenantDrawer), provision (ProvisionWizard), pilots, learners (+LearnerProfileDrawer), billing, pad-waitlist, subscriptions, coupons, seats, collaboration-limits, security, ai-governance, compliance, audit, feature-flags, impersonation, support, content, curriculum-mappings, emails, access, settings, denied. Auth routes: /login (+mfa), api/auth/{login,logout,mfa,mfa/resend,sso/start,sso/callback,step-up}, api/bff/[svc]/[...path], api/platform/learners/[id]/profile, health/ready.

**Shell**: `PlatformShell` (red `bg-internal` banner "AIVO INTERNAL CONTROL PLANE… Every action is audited" + SOC2/FERPA/COPPA tag) → `PlatformSidebar` (264px fixed, grouped nav, role badge w/ team color, sign-out) + `PlatformTopbar` (breadcrumb, search + ⌘K `CommandPalette`, `NotificationsMenu`, env chip Production/Staging/Sandbox + region, step-up minutes chip).

**Auth stack** (`src/lib/auth/`): claims, console (requireConsole), cookie-crypto, identity, mint, rbac (PlatformActor + can), session, sso, step-up (`evaluateHighRisk`), audit (`buildHighRiskAuditEvent`/`emitPlatformAudit`). `lib/rbac/roles.ts`: 7 roles × navKey access (read/manage), `CAP_AREAS`, `NAV_PERMISSION` → `@aivo/security` Permission per console. Tests exist for claims/cookie-crypto/rbac/sso/step-up/routes/host/pilot-stepup.

**UI kit** (`components/ui`): ConfirmDialog, DataTable (client-side tabs/sort/filter/paginate, selection + bulk "Export" button with **no wired outcome**, kebab actions w/ `manage` filter, `?tab=` deep link), Drawer, Kpi, StatStrip, charts.tsx (custom SVG via lib/charts/geometry). `components/auth`: OtpInput, StepUpDialog, useStepUp. Primitives: index.tsx (Button etc.).

**Visual**: `globals.css` 3 tokens (aivo-primary/-dark/surface) + Fredoka headings; Tailwind config carries `plane-*` scale, `bg-internal`, `shadow-purple` (tailwind.config.ts 4KB).

**Defects logged**: D1 DataTable is browser-only over full arrays (pageSize 6) — violates brief I/M; D2 bulk **Export button inert** — violates D/I; D3 audit banner overclaims vs best-effort emission (no pending/confirmed UI) — violates K; D4 sidebar has no rail/drawer/200% behavior — violates H; D5 charts lack accessible name/desc/table — violates J; D6 7 role families (no Engineering, no Customer Care split) — violates role-family requirement; D7 sortable headers lack `aria-sort`/keyboard sort; D8 no freshness/source labeling on KPIs (overview page.tsx 19KB renders metrics bare) — violates B; D9 no config-versioning experience (SettingsClient 12KB direct forms) — violates C; D10 palette/actions good, but permission *changed-while-open* / expired-grant states unhandled — violates A.

## Customer admin (`apps/web/src/app/admin`)

**Routes** — district: overview, schools (+[id], +import), learners (+[id], +provision), staff (+[id]), teachers/import, admins, activity, analytics, classrooms, curriculum, devices, families, iep, interventions, invitations, provisioning (+batches/[id]), settings (24KB), usage; compliance/{residency, transition}; safety; school: classes (+[id]), import, learners/provision, notifications, reports, sped, staff; shared: /admin (role-switched overview), /admin/settings.

**Components** (`components/admin`, 26 files): AdminAccountMenu, AdminSettingsClient, CsvBulkImport, DistrictCurriculumConsole, DistrictDeviceConsole (36KB), DistrictInvitations, DistrictOverview, DistrictPager, DistrictProvisioning (+Batch), DistrictSchoolAdmins, IepLifecycleOps, ImpersonationBanner, LearnerImport, ResidencyConsole, SafetyReviewQueue, SchoolClasses, SchoolClassroomDetail, SchoolNotifications, SchoolOverview (20KB), SchoolReports, SchoolSpedWorkspace (31KB), SchoolStaff, SearchPicker, TransitionComplianceConsole, impersonation.ts.

**Shell**: `RoleAppShell` + `Sidebar` (`hidden lg:flex` — **no nav <1024px**), nav from `nav-config.tsx` admin group (role-filtered district_admin / school_admin+sped_lead rows). `ImpersonationBanner` renders inside admin layout.

**Defects logged**: D11 no SSO console; D12 no SCIM console; D13 no exports console/workflow; D14 no district notifications/branding/integrations consoles (settings page may embed some — verify at build); D15 school lacks settings/audit; D16 SPED lead shares school console (SchoolSpedWorkspace) with no dedicated workspace shell/switcher; D17 `admin/school/layout.tsx` grants **platform_admin ordinary access** ("platform_admin may inspect any school") — violates boundary rule; district layout same (`platform_admin` allowed); D18 responsive nav gap (shared with unified package W4); D19 "district" terminology hard-applied to all org kinds; D20 large tables (learners 4.4KB page w/ client lists) not server-cursor driven.

## Services (backing capabilities, verified to exist)

`services/admin-svc` (95 files — district/school console APIs), `identity-svc` (125 — auth, MFA, SSO), `audit-svc` (31 — event ingest), `billing-svc`, `integration-svc` (92 — SIS/SSO/SCIM adapters), `data-governance-svc` (46 — residency, exports), `comms-svc`, `reports-svc`, plus `packages/security` (Permission, StepUpScope, highRiskOperation), `packages/enterprise-core`, `packages/db`. API/mutation inventory per console is enumerated in each console spec (05–08) with the BFF path it rides (`/api/bff/[svc]/…` platform; `/api/*` web).

## Boundary diagram (platform vs customer)

```
admin.aivolearning.com                    app.aivolearning.com
┌────────────────────────────┐            ┌─────────────────────────────┐
│ apps/platform-admin        │            │ apps/web /admin/*           │
│ CF Access → host allowlist │            │ requireRole(district|school │
│ → route isolation → CSP    │   NEVER    │  |sped_lead) — platform     │
│ own session/cookies/tokens │ ◄──merge── │  roles rejected at layout   │
│ 9 operator role families   │            │ org roles only              │
│ audited impersonation ─────┼──────────► │ ImpersonationBanner (acting │
│  (support workflow only)   │            │  on behalf, visually loud)  │
└────────────────────────────┘            └─────────────────────────────┘
Separate: hosts · sessions · token audiences · cookies · pipelines
(.github/workflows), k8s identities (infra/k8s/web/platform-admin),
nav registries (platform-admin-nav.ts vs nav-config.tsx), role families.
```
Change required: delete `platform_admin` from customer admin layouts (D17); operator inspection happens exclusively through the impersonation workflow with the banner active.
