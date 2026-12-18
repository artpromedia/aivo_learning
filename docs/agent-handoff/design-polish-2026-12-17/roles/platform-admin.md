# Role review: platform admins, help centre and shop

Read at `5acd13a7`. Paths are relative to `apps/platform-admin/src` unless marked. Staging turns on `AIVO_PLATFORM_HOME_V3` and `AIVO_PLATFORM_CONTROL_PLANE_V2` (`infra/k8s/web/platform-admin/overlays/staging/kustomization.yaml:34-35`); production has neither, so production operators see the old shell and home. The lead re-read OPS-01, OPS-03 and OPS-05 and confirms them. Not read: `ProvisionWizard`, the config and integrations forms in depth, any running staging screen, and the help centre's article pages beyond the header, footer and `ui.tsx`.

## Journey map

The staging shell is `ControlPlaneShell` → `PlaneFrame` (`app/platform/layout.tsx:46-48`); production uses `PlatformShell` (`:57-66`). A workforce session gets `WorkforceConsole` instead (`:28-33`).

| Step | Route | Top component (staging) | Nav group, new / old |
| --- | --- | --- | --- |
| Sign in, MFA | `/login`, `/login/mfa` | `AuthScreenFrame` + `SignInForm` / `MfaForm`, no shell (`app/login/page.tsx:20-25`) | none |
| Step-up | in place | `StepUpDialog` via `useStepUp` (`components/auth/useStepUp.tsx:90-110`) | none |
| Home | `/platform` | `PlatformHome` (V3); `CommandHome` and the old inline home remain (`app/platform/page.tsx:48-53`) | Command / Command centre |
| Tenants | `/platform/tenants` | `PageHeader` + `StatStrip` + `TenantsClient` (`AdminDataGrid`) + `TenantDrawer` + `ConfirmDialog`; `?records=1` shows `Records` instead (`tenants/page.tsx:20-25`) | Customers / Customers |
| Users and access | `/platform/access` | `AccessClient`, or `Records` with `?records=1` (`access/page.tsx:20-26`) | Platform / Administration |
| Learners | `/platform/learners` | V2 shows a locked `LearnerBoundary` panel (`learners/page.tsx:19`) | Customers / Learning |
| Billing | `/platform/billing` and seven sub-pages | old layouts in the V2 shell | Revenue / Customers |
| Security, audit | `/security`, `/audit`, `/compliance`, `/privacy/*`, `/exports` | old layouts | Trust / Trust |
| Health, devops | `/system-health`, `/status`, `/jobs`, `/feature-flags`, `/config`, `/generation-health` | old layouts | Command, Platform, Learning / Command centre, Operations |
| Support | `/support`, `/impersonation`, `ActiveSupportBand` | mixed | Customers + Trust / Administration + Trust |
| Intel (16 pages) | `/platform/intel/*` | `IntelligencePipeline` / `PipelineHeader` (`intel/page.tsx:37-38`) | Models / Intelligence |

## What the console is built from

- **Shells: three** (`PlatformShell`, `PlaneFrame`, `WorkforceConsole`) plus the sign-in frame, and two nav structures (`components/nav/platform-admin-nav.ts:40-158`, `components/nav/control-plane-nav.ts:10-18`) that put Billing, Access and Support in different groups.
- **Not shared with the customer consoles.** The web consoles use `ConsoleFrame` (`apps/web/src/components/admin/v3/shell/console.module.css`). Platform-admin takes only `KpiRow`, `StatusPill`, `RecordHeader`, `Field`, `ComposeLog` and `Timeline` from `packages/admin-ui`; apps/web keeps its own `AdminButton`, `AdminConfirmDialog`, `AdminDataGrid`, `AdminPageHeader`, `AdminSectionState`, `AdminStatStrip` (`apps/web/src/components/admin/ui/`).
- **Buttons:** one `Button`/`ButtonLink` (198 uses) beside 270 raw `<button>` elements, and separate button CSS in `PlaneFrame`, records, Command, Pipeline and workforce.
- **Tables:** `AdminDataGrid` (20 users), the workforce `Table` (`components/workforce/shared.tsx:83`), records `.table`, `ChartDataTable`, the `CommandChart` table, and 40 raw `<table>` in 34 files.
- **States:** more than ten kits (`SectionState`, `FreshnessBadge`/`SourceLine`, `PermissionStates`, `DeniedState`, `RouteErrorBoundary`, `platform-admin-a/*`, `platform-admin-b/*`, two `ReadFailure`s, records `State`, `NotInstrumented`, workforce `Loading`/`Feedback`, `DataProvenance`). No shared toast.
- **Dialogs:** `ConfirmDialog` (33 users), `IntelConfirmDialog`, `TutorControlConfirm`, `StepUpDialog`, `PadRefundDialog`, `ExportWizard`, and about 13 one-off modals.
- **Charts:** four kinds (`ui/charts.tsx`, `dashboard/CommandChart.tsx`, `control-records/graphics.tsx`, intel `Pipeline`); admin-ui's `TrendChart` is unused.
- **Colour:** Tailwind reads the tokens (`tailwind.config.ts:2-16`), but 713 default-palette classes (emerald, amber, red, sky) sit in 98 files, plus raw hex in `TenantsClient.tsx:31`, `PilotsClient.tsx:27`, `SourcesClient.tsx:82`, `ui/charts.tsx:415` and `workforce/workforce.css`.
- **Help centre and shop** read the tokens but have their own header, footer and buttons, separate from `apps/web/src/components/public-site/PublicSite.tsx`.

## Findings

| ID | Sev | What the operator or visitor meets | Evidence | Fix |
| --- | --- | --- | --- | --- |
| OPS-01 | P0 | The staging console is black, grey and white, not D1. The V3 home inside it uses D1, so one screen has two inks and two radii, and violet shows in at least five places. The production console is closer to D1 than the new one. | `packages/design-tokens/tokens.json:564-576`; `app/control-plane.css:3-7,19-36`; `PlaneFrame.module.css:23,44`; `PlatformHome.module.css:6,30,51,72`; `packages/admin-ui/src/KpiCard.css:56-57` | Retire the `admin.control` palette; drive the shell from D1 tokens; violet only for the current item. |
| OPS-02 | P0 | Three shells, two nav structures, staging and production differ. | `app/platform/layout.tsx:27-66`; the two nav files above | One shell in `packages/admin-ui`, used by the customer consoles too; one nav structure. |
| OPS-03 | P0 | Step-up, which guards every suspend and impersonation, is not a dialog: no `role="dialog"`, no `aria-modal`, no focus trap, no Escape, and it opens over the confirmation dialog. | `components/auth/StepUpDialog.tsx` (none present; lead confirmed) | Use `DialogTrap` and a labelled dialog as `ConfirmDialog.tsx:124-133` does. |
| OPS-04 | P1 | In the tenant drawer, "Log in to account" is the first and only filled button (red with a purple glow); Suspend is an amber outline; all are 38 px raw buttons; read-only staff see impersonation greyed with no reason; suspending a tenant needs a 3-character reason while intel revokes need a typed keyword. | `TenantDrawer.tsx:59-100`; `ConfirmDialog.tsx:93`; `IntelConfirmDialog.tsx:14,52` | One danger-zone pattern on the shared button at 48 px; type the tenant name for tenant-wide actions; hide what the operator cannot do. |
| OPS-05 | P1 | When a tenant's plan is not recorded, the drawer says "Enterprise". | `app/platform/tenants/TenantDrawer.tsx:47,107` (lead confirmed) | Show "Not recorded". |
| OPS-06 | P1 | The V2 bell has no count and opens "The notification feed is not configured"; Learners opens a locked panel with no next step. | `PlaneFrame.tsx:230-232`; `notifications/page.tsx:21-27`; `learners/page.tsx:19` | Hide what is not configured, or say how to get access. |
| OPS-07 | P1 | While impersonating, the band shows raw IDs and an ISO time. | `components/shell/ActiveSupportBand.tsx:29-33` | Person, organisation, local end time and a countdown. |
| OPS-08 | P1 | A tenant shows no history; the audit page asks for a typed tenant ID. | `TenantDrawer.tsx`; `AuditClient.tsx:109` | An Activity section that opens the audit page filtered. |
| OPS-09 | P1 | About 20 pages show figures without source and time; V3 KPI cards have no change against the previous period. | `system-health/page.tsx:42-49`; `RecoveryClient.tsx:126`; `PlatformHome.tsx:26-53` | Require source and time on `StatStrip`; use admin-ui `KpiCard`. |
| OPS-10 | P1 | Status colours differ on one screen: `StatusPill` beside Tailwind emerald, amber and red. | `RoleWorkQueue.tsx:15-17`; `RecentActivity.tsx:49-50` | `StatusPill` and D1 status colours everywhere. |
| OPS-11 | P1 | The V2 shell uses font variables nothing defines, so its `font:` shorthands are dropped; 10.5 and 11 px text is below the 12 px floor. | `PlaneFrame.module.css:7-8,32,56-58,111`; `workforce.css:7,92` | `var(--font-body)` and `var(--font-mono)`, 12 px minimum. |
| OPS-12 | P1 | Row actions 26 px, grid search 32 px, drawer buttons 38 px, `Button` 40 px by default. | `AdminDataGrid.tsx:254,293,556`; `TenantDrawer.tsx:59-97`; `primitives/index.tsx:98` | 48 px, 44 px floor. |
| OPS-13 | P1 | Page titles range from 20 to 56 px; body text 13 or 16 px. | `primitives/index.tsx:203`; `PlatformHome.module.css:25`; `Pipeline.module.css:7-12`; `Command.module.css:10` | One `PageHeader`, one type scale. |
| OPS-14 | P1 | 60 of 81 pages have no V2 version and render old layouts recoloured grey; Tenants and Access each have two list views; three homes remain in code. | `tenants/page.tsx:20-25,48`; `app/platform/page.tsx:48-53` | One list per directory; delete the old homes after V3. |
| OPS-15 | P1 | The workforce console is a separate UI with English in code, its own hex palette, focus colour and table. | `components/workforce/console.tsx:15-90`; `workforce.css` | Move it into the shared shell, parts and catalogues. |
| OPS-16 | P2 | Two row-density controls. | `PlaneFrame.tsx:240-245`; `AdminDataGrid.tsx:290-297` | Keep one. |
| OPS-17 | P2 | Mac users see "Ctrl+K" in V2; the sign-in frame differs from the web sign-in; vendored fonts unused. | `messages/en.json:653`; `app/login/AuthScreenFrame.tsx:15-31` | Platform-aware shortcut label; the web sign-in frame; delete unused fonts. |
| HLP-01 | P1 | The help centre header is a full-width sticky bar with two nav rows and a violet "Start free" pill; the main site has a floating white header with an ink button. | `apps/help-center/src/components/Header.tsx:34,45` | Reuse the `PublicSite` header and footer. |
| HLP-02 | P1 | Help centre buttons are violet pills and its focus ring is violet 2 px; the main site uses ink and the blue 3 px ring. | `apps/help-center/src/components/ui.tsx:10-25`; `globals.css:28-32` | Ink rounded rectangles, blue focus. |
| HLP-03 | P1 | Cookie banner buttons are 32 px. | `apps/help-center/src/components/Analytics.tsx:56-57` | 44 px minimum. |
| HLP-04 | P1 | Header and footer say "AI Tutors" where the site says Subjects (D12); links go to `/pricing`, `/features`, `/tutors` (redirects not verified). | `messages/en.json` (`help.nav.aiTutors`); `Footer.tsx:21-23` | The main site's labels and paths. |
| HLP-05 | P2 | The help admin is another admin shell; unused fonts load. | `apps/help-center/src/app/admin/layout.tsx`; `app/layout.tsx:12-13` | Shared shell; drop the fonts. |
| SHP-01 | P1 | Shop buttons are violet pills with free-form corners. | `apps/shop/src/app/store.css:7-10,19-29` | Ink rounded rectangles. |
| SHP-02 | P1 | The shop is English only (`lang="en"`, no switcher, English in code). | `apps/shop/src/app/layout.tsx:33,39`; `components/shell.tsx:39,72-73` | Ten locales and the language picker. |
| SHP-03 | P1 | Violet 2 px focus ring; 33 px colour swatches. | `apps/shop/src/app/globals.css:19,174`; `store.css:95-97` | Blue focus; 44 px swatches. |
| SHP-04 | P2 | Own header and footer, unused fonts, 17.2 px body text. | `apps/shop/src/components/shell.tsx`; `store.css:17` | Reuse `PublicSite`. |
