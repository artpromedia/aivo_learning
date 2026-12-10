# Platform Admin read contract map

Gate P2 · Design only · Repository revision `05f14d466326d62e0383aab9560ea9437d6628f5`

The 84 page files produce 326 rows below. Each row binds a panel or group of panels to one source. Shared inputs appear once per consumer. The same owner can serve several pages, so these counts measure design coverage. They do not count unique services or deployed operations.

| Status | Rows | Meaning |
|---|---:|---|
| exists | 203 | The code supplies this read, local state, redirect or explicit test surface. New compositions can reuse the contract subject to existing access checks. |
| exists, needs change | 96 | The current reader, projection or guard requires a correction. Retired, refused or excluded sources stay withheld. A contract can remain valid at the owner while its UI adapter needs work. |
| to build | 27 | A proposed read depends on the linked item in the [Backend Build List](platform-admin-backend-build-list.md). Keep the panel unconfigured pending approval and proof. |

## How to read the map

- Match the [route map](platform-admin-route-map.md) path to `apps/platform-admin/src/app<path>/page.tsx`. The root is `app/page.tsx`. Brackets denote page parameters. Colon parameters denote validated owner identifiers. The endpoint column names the upstream owner or an explicit local boundary. It shows the method and the selectors that distinguish a projection. Optional cursors and filters follow the named contract.
- The contract column names the response, schema, reader or manifest ID. Where no shared type exists, the reader is the evidence. Authentication exchanges, previews, report snapshots and authorized downloads are included so the visible result has a source. The journey design covers mutations. Confirmation, step-up, diff, pending, result and receipt panels reuse the originating operation and its returned evidence. Never infer an audit result from a successful read.
- Resolve access before requesting, composing, counting or serializing. Use the [role matrix](platform-admin-role-matrix.md), narrower grants, scope and owner checks together. A shell entry grants no source permission. On denial, withhold data and links. Omit forbidden controls entirely. Each permitted read keeps its own state, source, coverage, read time and source time. Preserve nulls on failure. Only a verified empty result can support zero.
- Static labels, breadcrumbs, column controls, tabs, confirmation text and chart alternatives use the surrounding contract. Server projections supply all values, grouping, ordering and chart geometry. Reuse the table data for accessible chart views. Grids keep validated, non-sensitive URL state until B3. B1 never falls back to legacy search. B8 counts and B10a notices require the same source filters.
- Dashboard rows use `OverviewSourceResult<T>` and flow through `DashboardViewModel`. Changes include provenance, null-preserving adapters, permission-filtered links and server calculations. The 24h, 7d, 30d and 90d controls affect only sign-ups. Keep all other windows explicit. Separate currencies. Show database checks without an availability claim. B6 stays omitted.
- The shell and global tools under `/platform` apply to all eligible platform pages. Workforce sessions branch in the layout before the nine-family home. Their separate table records installed paths only. Tenant, learner and operator record rows stay under their existing console paths. A proposed record does not create a new routable page.

## Read boundaries that affect approval

| Surface | Decision and evidence |
|---|---|
| Tenant record | Keep region, tenant health and flag overrides `not_configured` under B2. The global flag inventory cannot answer a tenant question. B2 contracts return references for a separate limits lookup. B4 supports individually verified case context only. Withhold roster data. See `services/admin-svc/src/routes/platform.ts:1026`, `feature-flags.ts:89` and `collaboration-limits.ts:166` in the same directory. |
| Learner record | A retired alias returns 403. Show the actual restriction without calling it again. Require independent review authority and support reason for the revisions BFF. Keep learner-specific privacy and learning evidence unconfigured. A generic DSAR or aggregate is unsafe here. See `services/admin-svc/src/lib/legacy-staff-boundary.ts:9`, `services/reports-svc/src/workforce/reports.ts:322` and `app/api/platform/learners/[id]/profile-revisions/route.ts:36`. |
| Support and privacy | Bind B10g to a verified case, assignment and actor. Care receives no view-session markup or evidence. B10h requires an explicit mapping between request and case, plus a current privacy mandate. Keep scoped jobs separate from full fulfillment. B5 also needs a verified staff ID and mandate. A platform credential alone cannot access staff routes. |
| Intelligence | The shared B7 header inherits stage access on every Intelligence page. Detail states stay independent. Omit hosted fallback share and benchmark admission where no verified projection exists. Hold policy and adaptive readings until B10b and B10c. See the [Intelligence design](platform-admin-intelligence.md), `app/platform/intel/page.tsx:51`, `app/platform/intel/evals/registry-read.ts:13` and `lib/adaptive-intel/readers.ts:45`. |
| Owner paths | Source cards, manifests and release families currently omit the model-serving prefix. Test exactly one prefix after base resolution. See `lib/platform-api/intel.ts:523`, `app/platform/intel/datasets/release-families-read.ts:15`, `lib/platform-api/server.ts:131` and `services/model-serving-svc/src/model_serving_svc/main.py:69`. The Evals reader expects an unserved registry. B10i narrows it to three independent sections. |
| Generation health | Keep the direct gateway probe outside the proposed surface. The existing recent-serves request to `/internal/lesson-serves/recent` lacks a verified learning owner. Omit its feed. Use the registered sources only. See `lib/serve-mode/server.ts:32` and `lib/platform-api/service-registry.ts:7`. |
| Exports | The client opens a signed relative URL after authorization. Verify delivery through an approved download path before enabling the action. Never put tokens in telemetry, screenshots or audit payloads. See `app/platform/exports/ExportsClient.tsx:181` and `services/data-governance-svc/src/routes/export-jobs.ts:978`. |
| Workforce | The separate task UI mentions API033 `/support/cases`, API040 `/commercial/districts` and API044 `/finance/accounts` under `/api/staff/v1`. They have no installed gateway owner. Exclude these task feeds without borrowing data from the platform shell. See `components/workforce/tasks.tsx:352`, `packages/admin-contracts/src/staff-route-manifest.ts:64` and `lib/platform-api/staff-gateway.ts:4`. |

## Where to verify the wiring

Application references are relative to `apps/platform-admin/src/`. Service and package references are relative to the repository root. The review covers source code at the stated revision. Live credentials, deployed base URLs, service availability and response contents still require integration tests.

| Surface | Read entry points |
|---|---|
| Shell and access | `app/platform/layout.tsx`, `lib/auth/console.ts`, `lib/rbac/roles.ts`, `lib/platform-api/bff-allowlist.ts`, `lib/platform-api/staff-gateway.ts` |
| Nine homes | `lib/dashboard/registry.ts:41`, `lib/dashboard/build-dashboard.ts:22`, `lib/platform-api/server.ts:1296`, `lib/dashboard/thresholds.ts` |
| Staff branch | `components/workforce/console.tsx`, `home.tsx`, `access.tsx`, `governance.tsx`, `tasks.tsx`, `progress.tsx`, `refunds.tsx` and `reports.tsx` in that directory |
| Command and customers | `lib/platform-api/server.ts`, `status-page.ts`, `school-deployments.ts`, `leads.ts`, `learner-profile-revisions.ts` and `cross-service-reads.ts` in that directory |
| Revenue | `lib/platform-api/commercial/`, `lib/platform-api/pad-waitlist.ts`, `lib/platform-api/service-cost.ts` and `services/billing-svc/src/routes/admin-subscriptions.ts:142` |
| Learning | `lib/platform-api/learning-evidence.ts`, `content-lifecycle-server.ts`, `content-sufficiency.ts`, `domain-items.ts`, `corrections-server.ts`, `curriculum-ops.ts` and `continuity.ts` in that directory, plus `lib/generation-health/` |
| AI and models | `lib/platform-api/tutor-ops.ts`, `model-readiness.ts` and `intel.ts` in that directory, plus `lib/adaptive-intel/readers.ts` and the stage-specific loaders in `app/platform/intel/` |
| Trust | `lib/platform-api/compliance-evidence-server.ts`, `tutor-release-evidence-server.ts`, `privacy-execution.ts`, `d05-dependencies-server.ts` and `cross-service-reads.ts` in that directory |
| Platform and settings | `app/platform/config/config-api.ts`, `lib/platform-api/operator-access.ts`, `lib/platform-api/server.ts`, `lib/platform-api/cross-service-reads.ts` and the local client modules next to each page |

## Command

### Shared shell and toolbar

| Page | Panel | Contract or reader | Owner and endpoint | Status | Build |
|---|---|---|---|---|---|
| `/platform` | Shell · identity, expiry, environment, region and menu | `PlatformSessionView` | Verified session, deployment configuration and catalogue | exists | — |
| `/platform` | Shell · permitted rail, shortcuts, command palette | `SerializableNavGroup · PaletteAction` | Server RBAC and navigation registry | exists | — |
| `/platform` | Shell · explicit record lookup | `SearchResult` | admin-svc · `POST /api/staff/v1/search` | to build | B1 |
| `/platform` | Shell · operator preferences, pins and recent items | `Workspace` | admin-svc · `GET /api/staff/v1/me/workspace` | to build | B3 |
| `/platform` | Shell · saved views | `Views` | admin-svc · `GET /api/staff/v1/me/saved-views` | to build | B3 |
| `/platform` | Shell · scoped badges for rail, palette and bell | `BadgeResponse` | admin-svc · `GET /api/admin-svc/platform/workspace-badges` | to build | B8 |
| `/platform` | Shell · legacy notification menu, withhold unscoped feed | `PlatformNotificationFeed` | admin-svc · `GET /api/admin-svc/notifications` | exists, needs change | B10a |
| `/platform` | Shell · scoped notification menu | `Feed` | admin-svc · `GET /api/admin-svc/platform/notifications` | to build | B10a |
| `/platform` | Shell · support session band when permitted | `SupportSession` | identity-svc · `GET /api/impersonation/active` | exists, needs change | — |
| `/platform` | Shell · elevation challenge | `StepUpDialog` | Platform app · `POST /api/auth/step-up` | exists | — |
| `/platform` | Overview · toolbar, periods, read-only state and accessible chart tables | `DashboardViewModel` | Session, validated period and permitted reads below | exists | — |

### Super Admin home

| Page | Panel | Contract or reader | Owner and endpoint | Status | Build |
|---|---|---|---|---|---|
| `/platform` | Super Admin · Learners, organisations excluding families, AI spend estimate, lesson completion, users and active models | `PlatformMetrics` | admin-svc · `GET /api/admin-svc/platform/system-health` | exists, needs change | — |
| `/platform` | Super Admin · MRR by currency, accounts by status, past due and cancellations | `BillingRow[]` | admin-svc · `GET /api/admin-svc/billing/accounts` | exists, needs change | — |
| `/platform` | Super Admin · Pooled use, warnings and over-capacity attention | `SeatsRead` | admin-svc · `GET /api/admin-svc/seats` | exists, needs change | — |
| `/platform` | Super Admin · Expiring pilots and expired count | `PilotStatusRow[]` | billing-svc · `GET /api/billing/admin/pilots` | exists, needs change | — |
| `/platform` | Super Admin · Incident attention by severity | `SecurityIncidentRow[]` | admin-svc · `GET /api/admin-svc/security/incidents` | exists, needs change | — |
| `/platform` | Super Admin · Curriculum coverage | `CurriculumMappingRow[]` | admin-svc · `GET /api/admin-svc/curriculum/jurisdictions` | exists, needs change | — |
| `/platform` | Super Admin · Passing database checks and failures | `PlatformHealthRow[]` | admin-svc · `GET /api/admin-svc/platform/system-health` | exists, needs change | — |
| `/platform` | Super Admin · Recent activity | `AuditRow[]` | admin-svc · `GET /api/admin-svc/audit-log` | exists, needs change | — |
| `/platform` | Super Admin · AI cost by tenant and budget alerts, estimated 24 hours | `AiCostRow[]` | admin-svc · `GET /api/admin-svc/platform/ai-costs` | exists, needs change | — |
| `/platform` | Super Admin · Failed job attention and status signals | `JobRow[]` | admin-svc · `GET /api/admin-svc/jobs` | exists, needs change | — |
| `/platform` | Super Admin · Failed and pending email attention | `EmailOutboxSummary` | admin-svc · `GET /api/admin-svc/settings/emails?size=1` | exists, needs change | — |
| `/platform` | Super Admin · New users and learners by day, selected period | `UsageTrends` | admin-svc · `GET /api/admin-svc/platform/usage-trends?days=:days` | exists, needs change | — |

### DevOps home

| Page | Panel | Contract or reader | Owner and endpoint | Status | Build |
|---|---|---|---|---|---|
| `/platform` | DevOps · AI requests, mean latency and active models | `PlatformMetrics` | admin-svc · `GET /api/admin-svc/platform/system-health` | exists, needs change | — |
| `/platform` | DevOps · Running, failed and successful jobs, failure queue | `JobRow[]` | admin-svc · `GET /api/admin-svc/jobs` | exists, needs change | — |
| `/platform` | DevOps · Passing database checks and failures | `PlatformHealthRow[]` | admin-svc · `GET /api/admin-svc/platform/system-health` | exists, needs change | — |
| `/platform` | DevOps · Recent activity | `AuditRow[]` | admin-svc · `GET /api/admin-svc/audit-log` | exists, needs change | — |
| `/platform` | DevOps · AI cost by tenant and budget alerts, estimated 24 hours | `AiCostRow[]` | admin-svc · `GET /api/admin-svc/platform/ai-costs` | exists, needs change | — |
| `/platform` | DevOps · New users and learners by day, selected period | `UsageTrends` | admin-svc · `GET /api/admin-svc/platform/usage-trends?days=:days` | exists, needs change | — |

### Engineering home

| Page | Panel | Contract or reader | Owner and endpoint | Status | Build |
|---|---|---|---|---|---|
| `/platform` | Engineering · AI requests, mean latency and active models | `PlatformMetrics` | admin-svc · `GET /api/admin-svc/platform/system-health` | exists, needs change | — |
| `/platform` | Engineering · Running, failed and successful jobs, failure queue | `JobRow[]` | admin-svc · `GET /api/admin-svc/jobs` | exists, needs change | — |
| `/platform` | Engineering · Passing database checks and failures | `PlatformHealthRow[]` | admin-svc · `GET /api/admin-svc/platform/system-health` | exists, needs change | — |
| `/platform` | Engineering · Recent activity | `AuditRow[]` | admin-svc · `GET /api/admin-svc/audit-log` | exists, needs change | — |
| `/platform` | Engineering · AI cost by tenant and budget alerts, estimated 24 hours | `AiCostRow[]` | admin-svc · `GET /api/admin-svc/platform/ai-costs` | exists, needs change | — |
| `/platform` | Engineering · New users and learners by day, selected period | `UsageTrends` | admin-svc · `GET /api/admin-svc/platform/usage-trends?days=:days` | exists, needs change | — |

### Sales home

| Page | Panel | Contract or reader | Owner and endpoint | Status | Build |
|---|---|---|---|---|---|
| `/platform` | Sales · New users and learners by day, selected period | `UsageTrends` | admin-svc · `GET /api/admin-svc/platform/usage-trends?days=:days` | exists, needs change | — |
| `/platform` | Sales · Tier and status mix, active, trial, suspended and 30-day new organisations, trial queue | `TenantRow[]` | admin-svc · `GET /api/admin-svc/tenants` | exists, needs change | — |
| `/platform` | Sales · Trial seat use by tenant and over-capacity attention | `SeatsRead` | admin-svc · `GET /api/admin-svc/seats` | exists, needs change | — |

### Finance home

| Page | Panel | Contract or reader | Owner and endpoint | Status | Build |
|---|---|---|---|---|---|
| `/platform` | Finance · MRR by currency, account mix, past-due count and queue | `BillingRow[]` | admin-svc · `GET /api/admin-svc/billing/accounts` | exists, needs change | — |
| `/platform` | Finance · Seat utilisation and limits | `SeatsRead` | admin-svc · `GET /api/admin-svc/seats` | exists, needs change | — |
| `/platform` | Finance · Successful and failed redemptions, trend and warnings over 30 days | `CouponAnalytics` | billing-svc · `GET /api/billing/admin/coupons/analytics` | exists, needs change | — |
| `/platform` | Finance · Deposit count and value held by currency | `PadWaitlistView` | admin-svc · `GET /api/admin-svc/pad-waitlist` | exists, needs change | — |

### Support home

| Page | Panel | Contract or reader | Owner and endpoint | Status | Build |
|---|---|---|---|---|---|
| `/platform` | Support · Active, urgent, escalated and unassigned cases, status mix, assignment by priority and urgent unassigned queue, latest 50 | `SupportTicketRow[]` | admin-svc · `GET /api/admin-svc/support/tickets` | exists, needs change | — |
| `/platform` | Support · Suspended tenant attention for authorized cases | `TenantRow[]` | admin-svc · `GET /api/admin-svc/tenants` | exists, needs change | — |
| `/platform` | Support · Own active sessions within authorized history | `ImpersonationRow[]` | identity-svc · `GET /api/impersonation/history` | exists, needs change | — |
| `/platform` | Support · Learner review restricted. Retired, do not call | `LearnerRow[]` | admin-svc · `GET /api/admin-svc/learners` | exists, needs change | — |

### Customer Care home

| Page | Panel | Contract or reader | Owner and endpoint | Status | Build |
|---|---|---|---|---|---|
| `/platform` | Customer Care · Active, urgent, escalated and unassigned cases, status mix, assignment by priority and urgent unassigned queue, latest 50 | `SupportTicketRow[]` | admin-svc · `GET /api/admin-svc/support/tickets` | exists, needs change | — |
| `/platform` | Customer Care · Suspended tenant attention for authorized cases | `TenantRow[]` | admin-svc · `GET /api/admin-svc/tenants` | exists, needs change | — |
| `/platform` | Customer Care · Learner review restricted. Retired, do not call | `LearnerRow[]` | admin-svc · `GET /api/admin-svc/learners` | exists, needs change | — |

### Marketing home

| Page | Panel | Contract or reader | Owner and endpoint | Status | Build |
|---|---|---|---|---|---|
| `/platform` | Marketing · Delivery rate on settled sends, failed sends and outcome mix | `EmailOutboxSummary` | admin-svc · `GET /api/admin-svc/settings/emails?size=1` | exists, needs change | — |
| `/platform` | Marketing · Pack pipeline by status, reviews, drafts, published and review queue | `ContentItemRow[]` | admin-svc · `GET /api/admin/content-cms/packs` | exists, needs change | — |
| `/platform` | Marketing · Jurisdiction count | `CurriculumMappingRow[]` | admin-svc · `GET /api/admin-svc/curriculum/jurisdictions` | exists, needs change | — |

### Security home

| Page | Panel | Contract or reader | Owner and endpoint | Status | Build |
|---|---|---|---|---|---|
| `/platform` | Security · Open and resolved, severity mix, critical and high attention, incident queue | `SecurityIncidentRow[]` | admin-svc · `GET /api/admin-svc/security/incidents` | exists, needs change | — |
| `/platform` | Security · Active sessions within permitted history | `ImpersonationRow[]` | identity-svc · `GET /api/impersonation/history` | exists, needs change | — |
| `/platform` | Security · Failed actions in latest page and recent activity | `AuditRow[]` | admin-svc · `GET /api/admin-svc/audit-log` | exists, needs change | — |
| `/platform` | Security · AI budget flags and estimated 24-hour spend by tenant | `AiCostRow[]` | admin-svc · `GET /api/admin-svc/platform/ai-costs` | exists, needs change | — |
| `/platform` | Security · Learner review restricted. Retired, do not call | `LearnerRow[]` | admin-svc · `GET /api/admin-svc/learners` | exists, needs change | — |

### Separate workforce console

| Page | Panel | Contract or reader | Owner and endpoint | Status | Build |
|---|---|---|---|---|---|
| `/platform` | Workforce · Identity, session and assignments | `API001` | identity-svc · `GET /api/staff/v1/me` | exists | — |
| `/platform` | Workforce · Staff directory | `API011` | identity-svc · `GET /api/staff/v1/staff` | exists | — |
| `/platform` | Workforce · Assignment history | `API016` | identity-svc · `GET /api/staff/v1/staff/:staffId/assignments` | exists | — |
| `/platform` | Workforce · Access requests | `API014` | identity-svc · `GET /api/staff/v1/access/requests` | exists | — |
| `/platform` | Workforce · Approvals | `API021` | identity-svc · `GET /api/staff/v1/approvals` | exists | — |
| `/platform` | Workforce · Access reviews | `API029` | identity-svc · `GET /api/staff/v1/reviews` | exists | — |
| `/platform` | Workforce · Managed sessions | `API085` | identity-svc · `GET /api/staff/v1/auth/sessions?limit=25` | exists | — |
| `/platform` | Workforce · Audit search | `API026` | audit-svc · `GET /api/staff/v1/audit/events` | exists | — |
| `/platform` | Workforce · Event detail | `API027` | audit-svc · `GET /api/staff/v1/audit/events/:eventId` | exists | — |
| `/platform` | Workforce · Spend | `API096` | billing-svc · `GET /api/staff/v1/finance/spend` | exists | — |
| `/platform` | Workforce · Refund detail | `API046` | billing-svc · `GET /api/staff/v1/finance/refunds/:refundId` | exists | — |
| `/platform` | Workforce · Refund by approval | `API097` | billing-svc · `GET /api/staff/v1/finance/refunds/by-approval/:approvalId` | exists | — |
| `/platform` | Workforce · Privacy cases | `API069` | data-governance-svc · `GET /api/staff/v1/privacy/cases` | exists | — |
| `/platform` | Workforce · Adult audiences | `API060` | data-governance-svc · `GET /api/staff/v1/adult-audiences` | exists | — |
| `/platform` | Workforce · AI operations | `API065` | admin-svc · `GET /api/staff/v1/operations/ai` | exists | — |
| `/platform` | Workforce · Connectors | `API094` | admin-svc · `GET /api/staff/v1/operations/connectors` | exists | — |
| `/platform` | Workforce · Progress | `API048` | reports-svc · `GET /api/staff/v1/progress` | exists | — |
| `/platform` | Workforce · Released reports | `API051` | reports-svc · `GET /api/staff/v1/reports/released-catalog?workspace=:role` | exists | — |
| `/platform` | Workforce · Released snapshot generation | `API052` | reports-svc · `POST /api/staff/v1/reports/:reportId/snapshots` | exists | — |
| `/platform` | Workforce · Approved report download | `API056` | reports-svc · `POST /api/staff/v1/exports/:jobId/download` | exists | — |
| `/platform` | Workforce · Run detail | `API053` | reports-svc · `GET /api/staff/v1/report-runs/:runId` | exists | — |
| `/platform` | Workforce · Schedules | `API057` | reports-svc · `GET /api/staff/v1/report-schedules` | exists | — |
| `/platform` | Workforce · Configuration | `RegistryRead` | admin-svc · `GET /api/admin-svc/platform-config` | exists | — |
| `/platform` | Workforce · Validate configuration | `validateDraft` | admin-svc · `POST /api/admin-svc/platform-config/:domain/validate` | exists | — |

### Command consoles

| Page | Panel | Contract or reader | Owner and endpoint | Status | Build |
|---|---|---|---|---|---|
| `/platform/system-health` | Database checks, latency and source failures | `PlatformHealthRow[]` | admin-svc · `GET /api/admin-svc/platform/system-health` | exists, needs change | — |
| `/platform/status` | Component states | `StatusComponentRow[]` | status-page-svc · `GET /api/statuspage/components` | exists | — |
| `/platform/status` | Incident and update timeline | `StatusIncidentRow[]` | status-page-svc · `GET /api/statuspage/incidents` | exists | — |
| `/platform/status` | Maintenance windows | `StatusMaintenanceRow[]` | status-page-svc · `GET /api/statuspage/maintenances` | exists | — |
| `/platform/status` | Public projection preview | `previewSchema` | status-page-svc · `GET /api/statuspage/preview` | exists | — |
| `/platform/jobs` | Registry, last run, schedule, queue and status strip | `JobRow[]` | admin-svc · `GET /api/admin-svc/jobs` | exists, needs change | — |
| `/platform/notifications` | Existing inbox, filters and counts. Withhold unscoped data | `PlatformNotificationPage` | admin-svc · `GET /api/admin-svc/notifications` | exists, needs change | B10a |
| `/platform/notifications` | Authorized incident and audit notices | `Feed` | admin-svc · `GET /api/admin-svc/platform/notifications?filter=:filter&tone=:tone&limit=:limit` | to build | B10a |

## Customers

| Page | Panel | Contract or reader | Owner and endpoint | Status | Build |
|---|---|---|---|---|---|
| `/platform/tenants` | Directory, filters, summary and row drawer | `TenantRow[]` | admin-svc · `GET /api/admin-svc/tenants` | exists, needs change | — |
| `/platform/tenants` | Record · identity, type, licensing tier and status | `tenantSection.overview` | admin-svc · `GET /api/admin-svc/platform/tenants/:tenantId/summary?section=overview` | to build | B2 |
| `/platform/tenants` | Record · Seats and licences | `tenantSection.seats` | admin-svc · `GET /api/admin-svc/platform/tenants/:tenantId/summary?section=seats` | to build | B2 |
| `/platform/tenants` | Record · Billing and plan in header | `tenantSection.billing` | admin-svc · `GET /api/admin-svc/platform/tenants/:tenantId/summary?section=billing` | to build | B2 |
| `/platform/tenants` | Record · Pilots, require verified pilot identity | `PilotStatusRow` | billing-svc · `GET /api/billing/admin/pilots/:tenantId` | exists, needs change | B2 |
| `/platform/tenants` | Record · Deployments | `Deployment[]` | admin-svc · `GET /api/admin-svc/platform/deployments?tenantId=:tenantId` | exists | B2 |
| `/platform/tenants` | Record · Overview deployment readiness and milestones | `DeploymentDetail` | admin-svc · `GET /api/admin-svc/platform/deployments/:id` | exists | B2 |
| `/platform/tenants` | Record · Learners, no bulk identifiable roster | `caseContext only on a separate authorized case` | No tenant roster read. Suppress learner identifiers | exists, needs change | B4 |
| `/platform/tenants` | Record · Support cases | `SupportTicketRow[]` | admin-svc · `GET /api/admin-svc/support/tickets?tenantId=:tenantId` | exists | B2 |
| `/platform/tenants` | Record · Integrations and coverage | `tenantSchema` | integration-svc · `GET /api/platform/integrations/tenants/:tenantId` | exists | B2 |
| `/platform/tenants` | Record · Flags and limits, contract references only | `tenantSection.contracts` | admin-svc · `GET /api/admin-svc/platform/tenants/:tenantId/summary?section=contracts` | to build | B2 |
| `/platform/tenants` | Record · Limits per verified contract | `ContractCollaborationLimits` | admin-svc · `GET /api/admin-svc/enterprise-contracts/:contractId/collaboration-limits` | exists | B2 |
| `/platform/tenants` | Record · Audit events | `AuditRow[]` | admin-svc · `GET /api/admin-svc/audit-log?tenantId=:tenantId` | exists | B2 |
| `/platform/tenants/deployments` | Deployment list, tenant and status filters | `Deployment[]` | admin-svc · `GET /api/admin-svc/platform/deployments` | exists | — |
| `/platform/tenants/deployments/[deploymentId]` | Milestones, tasks, reviews and readiness | `DeploymentDetail` | admin-svc · `GET /api/admin-svc/platform/deployments/:id` | exists | — |
| `/platform/tenants/deployments/[deploymentId]` | Review entitlement preview | `EntitlementPreview` | admin-svc · `POST /api/admin-svc/platform/deployments/:id/reviews/preview` | exists | — |
| `/platform/provision` | District, seat and first administrator inputs | `ProvisionWizard` | Local form and confirmation. Initial render has no directory read | exists | — |
| `/platform/provision` | Post-provision readiness, only with a verified district ID | `Projection` | admin-svc · `GET /api/admin-svc/deployments/:districtId/readiness` | exists, needs change | — |
| `/platform/pilots` | Pilot grid, status and expiry | `PilotStatusRow[]` | billing-svc · `GET /api/billing/admin/pilots` | exists, needs change | — |
| `/platform/pilots` | Pilot account drawer with support reason where required | `PilotStatusRow` | billing-svc · `GET /api/billing/admin/pilots/:tenantId` | exists, needs change | — |
| `/platform/pilots` | Conversion and end state | `PilotState` | billing-svc · `GET /api/billing/admin/tenants/:tenantId/pilot-lifecycle` | to build | B10d |
| `/platform/leads` | Inbox, filters and selected lead | `LeadListPage` | admin-svc · `GET /api/admin-svc/leads` | exists | — |
| `/platform/leads` | Handoff exceptions | `LeadHandoffSummary` | admin-svc · `GET /api/admin-svc/leads/handoff/summary` | exists | — |
| `/platform/leads/[leadId]/deal` | Deal, quotes, order and fulfillment steps | `Deal[]` | admin-svc · `GET /api/admin-svc/leads/:leadId/deals` | exists | — |
| `/platform/leads/[leadId]/deal` | Price options | `PriceOption[]` | admin-svc · `GET /api/admin-svc/sales/price-options` | exists | — |
| `/platform/leads/district-launch` | Signed contracts and order queue | `OrdersQueueItem[]` | admin-svc · `GET /api/admin-svc/orders?status=:status&limit=25` | exists | — |
| `/platform/leads/district-launch/[dealId]/[orderId]` | Signed deal, matched order, invitation and district ID | `ScopedDeal` | admin-svc · `GET /api/admin-svc/deals/:dealId` | exists | — |
| `/platform/leads/district-launch/[dealId]/[orderId]/readiness` | Order and district binding | `ScopedDeal` | admin-svc · `GET /api/admin-svc/deals/:dealId` | exists | — |
| `/platform/leads/district-launch/[dealId]/[orderId]/readiness` | Launch checks, dependencies and blockers | `Projection` | admin-svc · `GET /api/admin-svc/deployments/:districtId/readiness` | exists | — |
| `/platform/learners` | Directory, review counts and list. Retired, do not call | `LearnerRow[]` | admin-svc · `GET /api/admin-svc/learners` | exists, needs change | B4 |
| `/platform/learners` | Former profile drawer. Retired, do not call | `LearnerProfile` | admin-svc · `GET /api/admin-svc/learners/:id/profile` | exists, needs change | B4 |
| `/platform/learners` | Record · Profile review via dedicated platform BFF | `LearnerProfileRevisions` | Platform app · `GET /api/platform/learners/:id/profile-revisions` | exists | B4 |
| `/platform/learners` | Record · Revision history | `LearnerProfileRevisionSummary[]` | assessment-svc · `GET /api/assessments/learner/:id/profile/revisions?limit=20` | exists | B4 |
| `/platform/learners` | Record · Pending review | `LearnerProfileRevisionDetail` | assessment-svc · `GET /api/assessments/learner/:id/profile/revisions/latest?status=pending_review` | exists | B4 |
| `/platform/learners` | Record · Governing revision | `LearnerProfileRevisionDetail` | assessment-svc · `GET /api/assessments/learner/:id/profile/revisions/latest?status=approved` | exists | B4 |
| `/platform/learners` | Record · Learning evidence request, owner refuses identified content | `API049` | reports-svc · `POST /api/staff/v1/progress/learner-views` | exists, needs change | B4 |
| `/platform/learners` | Record · Learning evidence, no verified projection | `API050` | reports-svc · `GET /api/staff/v1/progress/learner-views/:viewId` | exists, needs change | B4 |
| `/platform/learners` | Record · Support history limited to verified case metadata | `caseContext` | identity-svc · `GET /api/staff/v1/support/cases/:caseId/learners/:learnerId/context?state=:state` | to build | B4 |
| `/platform/learners` | Record · Privacy history excluded, never infer from general queue | `API069 covers assigned cases only` | No learner-specific privacy endpoint | exists, needs change | B4 |
| `/platform/learners` | Record · Direct events only, exact authorized resource | `API026` | audit-svc · `GET /api/staff/v1/audit/events?resourceType=:type&resourceRef=:ref` | exists | B4 |
| `/platform/support` | Case strip, priority, assignment and queue | `SupportTicketRow[]` | admin-svc · `GET /api/admin-svc/support/tickets` | exists, needs change | — |
| `/platform/support` | Case drawer, timeline and comments | `SupportTicketDetail` | admin-svc · `GET /api/admin-svc/support/tickets/:id` | exists | — |
| `/platform/support` | Assigned cases for a verified user, separate workforce mandate | `API098 · StaffSupportCasePage` | identity-svc · `GET /api/staff/v1/support/users/:userId/cases` | exists | B4 |
| `/platform/support` | Consent requests on a verified case | `API100 · StaffSupportConsentRequestPage` | identity-svc · `GET /api/staff/v1/support/cases/:caseId/consent-requests` | exists | — |
| `/platform/support` | Consent response | `API101 · StaffSupportConsentRequest` | identity-svc · `GET /api/staff/v1/support/consent-requests/:requestId` | exists | — |
| `/platform/support` | Case-linked session receipts | `CaseReceipts` | identity-svc · `GET /api/staff/v1/support/cases/:caseId/view-receipts` | to build | B10g |
| `/platform/support` | Case-bound session state, no subject data | `API080 · ViewProjection` | identity-svc · `GET /api/staff/v1/support/view-sessions/:sessionId/projection` | to build | B10g |

## Revenue

| Page | Panel | Contract or reader | Owner and endpoint | Status | Build |
|---|---|---|---|---|---|
| `/platform/billing` | Account strip, past-due queue and account drawer. Preserve currency and nulls | `BillingRow[]` | admin-svc · `GET /api/admin-svc/billing/accounts` | exists, needs change | — |
| `/platform/billing` | Order authorization queue | `OrdersQueueItem[]` | admin-svc · `GET /api/admin-svc/orders` | exists | — |
| `/platform/billing/recovery` | Payment provider inbox and replay outcome, separate from customer contact | `RecoveryView` | billing-svc · `GET /api/billing/ops/recovery` | exists | — |
| `/platform/billing/recovery` | Past-due account, notice draft and delivery status | `RecoveryState` | billing-svc · `GET /api/billing/admin/tenants/:tenantId/subscriptions/:subscriptionId/recovery-notice` | to build | B10e |
| `/platform/billing/recovery` | Subscription recovery facts before contact | `readRecoverySubscription` | billing-svc · `GET /api/billing/admin/tenants/:tenantId/subscriptions/:subscriptionId/recovery` | exists, needs change | B10e |
| `/platform/billing/service-cost` | Reporting periods and filters | `ServiceCostPeriodListResponse` | billing-svc · `GET /api/billing/admin/service-cost/periods` | exists | — |
| `/platform/billing/service-cost` | Period alerts | `getServiceCostAlerts` | billing-svc · `GET /api/billing/admin/service-cost/alerts?period=:period` | exists | — |
| `/platform/billing/service-cost/[periodId]` | Period, cost components, revenue and reconciliation | `ServiceCostDetailResponse` | billing-svc · `GET /api/billing/admin/service-cost/periods/:periodId` | exists | — |
| `/platform/billing/service-cost/[periodId]` | Completeness, contribution, margin, category and per-unit figures | `ServiceCostReadModel` | billing-svc · `GET /api/billing/admin/service-cost/periods/:periodId/read-model` | exists, needs change | — |
| `/platform/subscriptions` | Subscription and trial grid, account strip | `BillingRow[]` | admin-svc · `GET /api/admin-svc/billing/accounts` | exists, needs change | — |
| `/platform/subscriptions` | Tenant picker for eligible operators | `TenantRow[]` | admin-svc · `GET /api/admin-svc/tenants` | exists, needs change | — |
| `/platform/seats` | Seat grid, pooled usage and cap dialog | `SeatsRead · SeatRow[]` | admin-svc · `GET /api/admin-svc/seats` | exists, needs change | — |
| `/platform/coupons` | Coupon grid and code drawer | `CouponRow[]` | billing-svc · `GET /api/billing/admin/coupons` | exists | — |
| `/platform/coupons` | Ledger, failure rate and 30-day trend | `CouponAnalytics` | billing-svc · `GET /api/billing/admin/coupons/analytics` | exists | — |
| `/platform/coupons` | Individual code history | `getCouponRedemptions` | billing-svc · `GET /api/billing/admin/coupons/:code/redemptions` | exists | — |
| `/platform/coupons/campaigns` | Campaign lifecycle, prices and provider sync | `Campaign[]` | billing-svc · `GET /api/billing/admin/campaigns` | exists | — |
| `/platform/coupons/campaigns` | Draft templates | `CampaignTemplate[]` | billing-svc · `GET /api/billing/admin/campaign-templates` | exists | — |
| `/platform/pad-waitlist` | Reservations, held deposits, colour mix and refund refresh | `PadWaitlistView` | admin-svc · `GET /api/admin-svc/pad-waitlist` | exists, needs change | — |
| `/platform/collaboration-limits` | Contract lookup and allowance summary | `ContractCollaborationLimits` | admin-svc · `GET /api/admin-svc/enterprise-contracts/:contractId/collaboration-limits` | exists | — |

## Learning and content

| Page | Panel | Contract or reader | Owner and endpoint | Status | Build |
|---|---|---|---|---|---|
| `/platform/learning/evidence` | 42-day aggregate, exclusions, weeks and source timestamps | `EvidenceRead` | admin-svc · `GET /api/admin-svc/platform/learning-evidence?days=42` | exists | — |
| `/platform/content` | Pack inventory, qualification, status and pack facts | `ContentPackFacts[]` | admin-svc · `GET /api/admin/content-cms/packs` | exists, needs change | — |
| `/platform/content` | Import validation preview | `PackValidation` | admin-svc · `POST /api/admin/content-cms/packs/validate` | exists | — |
| `/platform/content` | Tutor coverage | `TutorCoverage` | tutor-svc · `GET /api/tutors/coverage-matrix` | exists | — |
| `/platform/content` | Scored lesson review queue | `ReviewQueueResponse` | learning-svc · `GET /api/learning/content-reviews/queue?kind=scored_lesson_forms` | exists | — |
| `/platform/content` | Items under review | `ReviewItemsResponse` | learning-svc · `GET /api/learning/content-reviews/items` | exists | — |
| `/platform/content` | Reviewer choices | `ReviewersResponse` | learning-svc · `GET /api/learning/content-reviewers` | exists | — |
| `/platform/content/[packId]` | Pack detail and current version | `ContentDetail` | admin-svc · `GET /api/admin/content-cms/packs/:packId` | exists | — |
| `/platform/content/[packId]` | Workflow state, change inputs and history | `ContentWorkflow` | admin-svc · `GET /api/admin/content-cms/packs/:packId/workflow` | exists | — |
| `/platform/content/sufficiency` | Scope list and scenario inputs | `ScopeListResponse` | admin-svc · `GET /api/admin-svc/platform/content-sufficiency/scopes` | exists | — |
| `/platform/content/sufficiency` | Forecasts for a selected scope | `ForecastListResponse` | admin-svc · `GET /api/admin-svc/platform/content-sufficiency/scopes/:scopeId/forecasts` | exists | — |
| `/platform/content/sufficiency/[scopeId]` | Scope, target skills and exclusions | `ScopeResponse` | admin-svc · `GET /api/admin-svc/platform/content-sufficiency/scopes/:scopeId` | exists | — |
| `/platform/content/sufficiency/[scopeId]` | Forecast history, risk, shortage and inventory cells | `ForecastListResponse` | admin-svc · `GET /api/admin-svc/platform/content-sufficiency/scopes/:scopeId/forecasts` | exists | — |
| `/platform/content/sufficiency/[scopeId]` | Replenishment and review tasks | `TaskListResponse` | admin-svc · `GET /api/admin-svc/platform/content-sufficiency/tasks?scopeId=:scopeId` | exists | — |
| `/platform/item-bank` | Item strip and paged list with schema, status and flagged filters | `DomainItemBankRow[] · DomainItemPageWire` | admin-svc · `GET /api/admin-svc/domain-items` | exists, needs change | — |
| `/platform/corrections` | Incidents, kinds and states | `IncidentListResponse` | learning-svc · `GET /api/learning/corrections/incidents` | exists | — |
| `/platform/corrections/[incidentId]` | Affected packs, containment, status and job references | `CorrectionDetail` | learning-svc · `GET /api/learning/corrections/incidents/:incidentId` | exists | — |
| `/platform/corrections/[incidentId]` | Impact assessment | `ImpactPreviewResponse` | learning-svc · `POST /api/learning/corrections/incidents/:incidentId/impact-preview` | exists | — |
| `/platform/corrections/[incidentId]` | Records for adjudication | `ImpactRecordsResponse` | learning-svc · `GET /api/learning/corrections/incidents/:incidentId/impact-records` | exists | — |
| `/platform/corrections/[incidentId]` | Receipts, unresolved reviews and failures | `ReceiptsResponse` | learning-svc · `GET /api/learning/corrections/incidents/:incidentId/receipts` | exists | — |
| `/platform/corrections/[incidentId]` | Background job status | `JobResponse` | learning-svc · `GET /api/learning/corrections/jobs/:jobId` | exists | — |
| `/platform/curriculum-mappings` | Jurisdictions, mapping coverage and grid | `CurriculumMappingRow[]` | admin-svc · `GET /api/admin-svc/curriculum/jurisdictions` | exists, needs change | — |
| `/platform/curriculum-mappings` | Mapping preview | `JurisdictionPreview` | admin-svc · `POST /api/admin-svc/curriculum/jurisdictions/preview` | exists | — |
| `/platform/curriculum-ops` | Jobs, stalled sources, assignment coverage, versions and confidence | `CurriculumOpsFeed` | identity-svc · `GET /api/platform/curriculum-ops` | exists, needs change | — |
| `/platform/curriculum-ops` | Dated source verification and licensing registry | `RegistrySource[]` | identity-svc · `GET /api/platform/curriculum-sources` | exists | — |
| `/platform/generation-health` | Assessment generation families | `GenerationHealthView.metrics` | assessment-svc · `GET /metrics` | exists | — |
| `/platform/generation-health` | Lessons, explanations, cache and serve-mode counters | `GenerationHealthView.metrics` | learning-svc · `GET /metrics` | exists | — |
| `/platform/generation-health` | Assessment backlog | `GenerationHealthView.outbox` | assessment-svc · `GET /internal/outbox-backlog` | exists | — |
| `/platform/generation-health` | Learning backlog | `GenerationHealthView.outbox` | learning-svc · `GET /internal/outbox-backlog` | exists | — |
| `/platform/generation-health` | Lesson scorecard | `validateScorecard` | Server file · `LESSON_SCORECARD_PATH` | exists | — |
| `/platform/generation-health` | Assessment scorecard | `validateScorecard` | Server file · `ASSESSMENT_SCORECARD_PATH` | exists | — |
| `/platform/generation-health` | Generated lesson kill-switch state | `GeneratedLessonsFlagRead` | admin-svc · `GET /api/admin-svc/feature-flags` | exists | — |
| `/platform/generation-health` | Gateway health, omit until registry approval | `GatewayHealth` | Existing direct AI_SVC_URL · `GET /health/llm outside registry` | exists, needs change | — |
| `/platform/continuity` | Learner transitions under authorized scope | `ContinuityTransitionsResponse` | family-svc · `GET /api/family/continuity/transitions?learnerId=:learnerId` | exists | — |
| `/platform/continuity` | Duplicate discovery | `ContinuityDuplicateDiscoveryResponse` | family-svc · `POST /api/family/continuity/duplicates/discover` | exists | — |
| `/platform/continuity/transitions/[transitionId]` | Transition, decisions and receipts | `ContinuityTransitionResponse` | family-svc · `GET /api/family/continuity/transitions/:transitionId` | exists | — |
| `/platform/continuity/transitions/[transitionId]` | Compatibility, stale evidence and reassessment preview | `ContinuityPreview` | family-svc · `POST /api/family/continuity/transitions/:transitionId/preview` | exists | — |

## AI and models

| Page | Panel | Contract or reader | Owner and endpoint | Status | Build |
|---|---|---|---|---|---|
| `/platform/tutor-ops` | Readiness, configured tutors, homework desk, incidents and control status | `TutorOpsMatrix` | tutor-svc · `GET /api/tutor/agent/ops/readiness` | exists, needs change | — |
| `/platform/tutor-ops/[slug]` | Selected tutor, permitted control state and health | `TutorOpsMatrix` | tutor-svc · `GET /api/tutor/agent/ops/readiness` | exists | — |
| `/platform/tutor-ops/[slug]` | Sanitised decision traces | `TutorTraceRow[]` | tutor-svc · `GET /api/tutor/agent/ops/:tutorKey/traces?limit=50` | exists | — |
| `/platform/tutor-ops/[slug]` | Incidents and resolution history | `TutorOpsIncident[]` | tutor-svc · `GET /api/tutor/agent/ops/:tutorKey/incidents` | exists | — |
| `/platform/tutor-ops/[slug]` | Outcome window | `outcomesSchema` | tutor-svc · `GET /api/tutor/agent/ops/:tutorKey/outcomes` | exists | — |
| `/platform/tutor-ops/[slug]` | Control audit | `auditSchema` | tutor-svc · `GET /api/tutor/agent/ops/:tutorKey/audit` | exists | — |
| `/platform/tutor-ops/[slug]/traces/[traceId]` | Trace detail and envelope bindings | `TutorTraceDetail` | tutor-svc · `GET /api/tutor/agent/ops/:tutorKey/traces/:traceId` | exists | — |
| `/platform/model-readiness` | Model evidence, observed traffic, capacity and readiness | `ModelReadinessRow[]` | model-serving-svc · `GET /api/model-serving/readiness` | exists, needs change | — |
| `/platform/ai-governance` | Tenant usage, estimated cost and budget flags | `AiCostRow[]` | admin-svc · `GET /api/admin-svc/platform/ai-costs` | exists, needs change | — |
| `/platform/ai-governance` | Safety incident queue and summary | `SafetyIncidentRow[]` | admin-svc · `GET /api/admin-svc/moderation` | exists, needs change | — |
| `/platform/intel` | Source inventory | `IntelSourceRow[]` | identity-svc · `GET /api/platform/curriculum-sync/connectors` | exists | — |
| `/platform/intel` | Sync health and alerts, latest 100 | `IntelSyncRun[]` | identity-svc · `GET /api/platform/curriculum-sync/runs?limit=100` | exists | — |
| `/platform/intel` | Review backlog page | `IntelReviewCandidate[]` | identity-svc · `GET /api/platform/curriculum-sync/review-queue` | exists | — |
| `/platform/intel` | Coverage by jurisdiction | `IntelCoverageRow[]` | identity-svc · `GET /api/platform/curriculum-sync/coverage` | exists | — |
| `/platform/intel` | Licences and derived alerts | `IntelLicenseRow[]` | identity-svc · `GET /api/platform/curriculum-sync/license-review?horizonDays=30` | exists | — |
| `/platform/intel` | Staleness, sync posture and alerts | `IntelStaleRow[]` | identity-svc · `GET /api/platform/curriculum-sync/stale` | exists | — |
| `/platform/intel` | Dataset manifests | `IntelDatasetRow[]` | model-serving-svc · `GET /api/model-serving/model-program/manifests` | exists, needs change | — |
| `/platform/intel` | Campaign status | `IntelCampaignRow[]` | model-serving-svc · `GET /api/model-serving/model-program/status/campaigns?limit=100` | exists | — |
| `/platform/intel` | Base model posture | `IntelBaseModelRow[]` | model-serving-svc · `GET /api/model-serving/model-program/status/base-models` | exists | — |
| `/platform/intel` | Production binding posture | `IntelDeploymentRow[]` | model-serving-svc · `GET /api/model-serving/model-program/status/deployments?limit=200` | exists | — |
| `/platform/intel` | Adaptive policy posture | `PolicyResponse` | admin-svc · `GET /api/admin-svc/platform/intel/policy` | to build | B10b |
| `/platform/intel` | Pipeline header shared across ten stages, counts and worst state | `PipelineResponse` | admin-svc · `GET /api/admin-svc/platform/intel/pipeline` | to build | B7 |
| `/platform/intel/sources` | Connector registry and status | `IntelSourceRow[]` | identity-svc · `GET /api/platform/curriculum-sync/connectors` | exists | — |
| `/platform/intel/sources` | Training source cards | `IntelSourceCardRow[]` | model-serving-svc · `GET /api/model-serving/model-program/source-cards` | exists, needs change | — |
| `/platform/intel/sync` | Run history and failed jobs | `IntelSyncRun[]` | identity-svc · `GET /api/platform/curriculum-sync/runs?limit=200` | exists | — |
| `/platform/intel/sync` | Connector labels | `IntelSourceRow[]` | identity-svc · `GET /api/platform/curriculum-sync/connectors` | exists | — |
| `/platform/intel/review` | Candidate queue, age and confidence | `IntelReviewCandidate[]` | identity-svc · `GET /api/platform/curriculum-sync/review-queue` | exists | — |
| `/platform/intel/review` | Connector and jurisdiction context | `IntelSourceRow[]` | identity-svc · `GET /api/platform/curriculum-sync/connectors` | exists | — |
| `/platform/intel/review` | Source rights | `IntelSourceCardRow[]` | model-serving-svc · `GET /api/model-serving/model-program/source-cards` | exists, needs change | — |
| `/platform/intel/review/[diffId]` | Origin connector | `IntelSourceRow[]` | identity-svc · `GET /api/platform/curriculum-sync/connectors` | exists | — |
| `/platform/intel/review/[diffId]` | Change summary and review state | `IntelDiffRow` | identity-svc · `GET /api/platform/curriculum-sync/diffs/:diffId` | exists | — |
| `/platform/intel/review/[diffId]` | Semantic document, validate untyped payload | `getIntelDiffDocument` | identity-svc · `GET /api/platform/curriculum-sync/diffs/:diffId/document` | exists, needs change | — |
| `/platform/intel/licenses` | Current and expiring agreements | `IntelLicenseRow[]` | identity-svc · `GET /api/platform/curriculum-sync/license-review?horizonDays=30` | exists | — |
| `/platform/intel/licenses` | Source rights and decision evidence | `IntelSourceCardRow[]` | model-serving-svc · `GET /api/model-serving/model-program/source-cards` | exists, needs change | — |
| `/platform/intel/datasets` | Versioned manifests and build state | `IntelDatasetRow[]` | model-serving-svc · `GET /api/model-serving/model-program/manifests` | exists, needs change | — |
| `/platform/intel/datasets` | Release families, gates and lineage | `DatasetReleasesView` | model-serving-svc · `GET /api/model-serving/model-program/dataset-releases` | exists, needs change | — |
| `/platform/intel/campaigns` | Campaign stage, heartbeat and next actions | `IntelCampaignRow[]` | model-serving-svc · `GET /api/model-serving/model-program/status/campaigns?limit=100` | exists | — |
| `/platform/intel/campaigns/[campaignId]` | Execution detail, evidence and eligible transitions | `CampaignDetailRow` | model-serving-svc · `GET /api/model-serving/model-program/status/campaigns/:campaignId` | exists | — |
| `/platform/intel/evals` | Base model evaluations | `IntelBaseModelRow[]` | model-serving-svc · `GET /api/model-serving/model-program/status/base-models` | exists | — |
| `/platform/intel/evals` | Candidate evidence and score gates | `IntelCandidateRow[]` | model-serving-svc · `GET /api/model-serving/model-program/status/candidates?limit=100` | exists | — |
| `/platform/intel/evals` | Suite versions | `EvaluationResponse` | admin-svc · `GET /api/admin-svc/platform/intel/evaluation-registry?section=suites` | to build | B10i |
| `/platform/intel/evals` | Holdout coverage | `EvaluationResponse` | admin-svc · `GET /api/admin-svc/platform/intel/evaluation-registry?section=holdouts` | to build | B10i |
| `/platform/intel/evals` | Contamination checks | `EvaluationResponse` | admin-svc · `GET /api/admin-svc/platform/intel/evaluation-registry?section=checks` | to build | B10i |
| `/platform/intel/deployments` | Bindings, stage and rollback targets | `IntelDeploymentRow[]` | model-serving-svc · `GET /api/model-serving/model-program/status/deployments?limit=200` | exists | — |
| `/platform/intel/policy` | Planner metrics | `PolicyResponse` | admin-svc · `GET /api/admin-svc/platform/intel/policy` | to build | B10b |
| `/platform/intel/policy` | Difficulty ranking metrics | `PolicyResponse` | admin-svc · `GET /api/admin-svc/platform/intel/policy` | to build | B10b |
| `/platform/intel/policy` | Documented guardrails and rationale | `IntelPolicyPage` | Static message catalogue. No runtime measurement | exists | — |
| `/platform/intel/alerts` | Connector failure and staleness | `IntelStaleRow[]` | identity-svc · `GET /api/platform/curriculum-sync/stale` | exists | — |
| `/platform/intel/alerts` | Rights expiry | `IntelLicenseRow[]` | identity-svc · `GET /api/platform/curriculum-sync/license-review?horizonDays=30` | exists | — |
| `/platform/intel/alerts` | Failed and dead-letter runs | `IntelSyncRun[]` | identity-svc · `GET /api/platform/curriculum-sync/runs?limit=200` | exists | — |
| `/platform/intel/alerts` | Audit tab, preserve failure instead of empty array | `AuditRow[]` | admin-svc · `GET /api/admin-svc/audit-log` | exists, needs change | — |
| `/platform/intel/adaptive-health` | Today Plan aggregate | `AdaptiveHealthResponse` | admin-svc · `GET /api/admin-svc/platform/intel/adaptive-health?period=7d` | to build | B10c |
| `/platform/intel/adaptive-health` | Retention and review aggregate | `AdaptiveHealthResponse` | admin-svc · `GET /api/admin-svc/platform/intel/adaptive-health?period=7d` | to build | B10c |
| `/platform/intel/capabilities` | Capability registry, evidence and last verification | `CapabilityRow[]` | model-serving-svc · `GET /api/model-serving/capability-registry` | exists, needs change | — |
| `/platform/intel/state-gallery` | Execution state reference | `StateGalleryPage` | Synthetic reference only. No production read or navigation | exists | — |

## Trust

| Page | Panel | Contract or reader | Owner and endpoint | Status | Build |
|---|---|---|---|---|---|
| `/platform/security` | Incident priorities, status, response drawer and alerts | `SecurityIncidentRow[]` | admin-svc · `GET /api/admin-svc/security/incidents` | exists, needs change | — |
| `/platform/compliance` | Controls, evidence levels and summary | `WireComplianceControl[]` | admin-svc · `GET /api/admin-svc/compliance/controls` | exists, needs change | — |
| `/platform/compliance` | Daily evidence bundles and hashes | `EvidenceBundleRow[]` | admin-svc · `GET /api/admin-svc/compliance/evidence` | exists | — |
| `/platform/compliance` | Verified bundle download | `downloadEvidenceBundle` | admin-svc · `GET /api/admin-svc/compliance/evidence/:date` | exists | — |
| `/platform/compliance` | Adjustment policy evidence | `AdjustmentPolicies` | billing-svc · `GET /api/billing/admin/adjustment-policies` | exists | — |
| `/platform/compliance` | Tutor certification | `TutorCertification` | tutor-svc · `GET /api/tutors/certification-state` | exists | — |
| `/platform/compliance` | Tutor release coverage | `TutorCoverage` | tutor-svc · `GET /api/tutors/coverage-matrix` | exists | — |
| `/platform/compliance` | Release evidence verification | `ReleaseManifest` | Operator-selected manifest, local validation only | exists | — |
| `/platform/privacy/requests` | Request intake queue and status filters | `DsarRow[]` | data-governance-svc · `GET /dsar` | exists | — |
| `/platform/privacy/requests` | Assigned privacy cases under independent mandate | `API069` | data-governance-svc · `GET /api/staff/v1/privacy/cases` | exists | B10h |
| `/platform/privacy/requests/[id]` | Request detail and evidence | `DetailView` | data-governance-svc · `GET /dsar/:id` | exists | — |
| `/platform/privacy/requests/[id]` | Verification and fulfillment receipt, verified case mapping required | `PrivacyEvidence` | data-governance-svc · `GET /api/staff/v1/privacy/cases/:caseId/receipt` | to build | B10h |
| `/platform/privacy/requests/[id]` | Hold and scope preview before execution | `PrivacyPreview` | data-governance-svc · `POST /api/staff/v1/privacy/cases/:caseId/preview` | to build | B10h |
| `/platform/privacy/jobs` | Execution catalogue and evidence boundaries | `PrivacyCatalog` | data-governance-svc · `GET /api/governance/execution/catalog` | exists | — |
| `/platform/privacy/jobs` | Eligible approved policies | `PrivacyPolicies` | data-governance-svc · `GET /api/governance/execution/policies?status=approved` | exists | — |
| `/platform/privacy/jobs` | Scoped jobs, status and cursor | `PrivacyJobs` | data-governance-svc · `GET /api/governance/execution/jobs?tenantId=:tenantId` | exists | — |
| `/platform/privacy/jobs` | Job receipt, retry eligibility and progress | `PrivacyJob` | data-governance-svc · `GET /api/governance/execution/jobs/:id?tenantId=:tenantId` | exists | — |
| `/platform/audit` | Actor, action, resource, outcome and event timeline | `AuditRow[]` | admin-svc · `GET /api/admin-svc/audit-log` | exists, needs change | — |
| `/platform/audit` | Operation ID deep link when authorized, add exact BFF binding | `toOperationReceiptWire` | admin-svc · `GET /api/admin-svc/platform/receipts/:operationId` | exists, needs change | B1 |
| `/platform/impersonation` | Authorized session history and activity | `ImpersonationRow[]` | identity-svc · `GET /api/impersonation/history` | exists, needs change | — |
| `/platform/impersonation/support-view-state` | Current view session | `SupportSession` | identity-svc · `GET /api/impersonation/active` | exists | — |
| `/platform/impersonation/support-view-state` | Authorized session history | `readSupportViewState` | identity-svc · `GET /api/impersonation/history` | exists | — |
| `/platform/impersonation/support-view-state` | Per-session consent facts | `consentSchema` | identity-svc · `GET /api/impersonation/sessions/:id/consent` | exists | — |
| `/platform/impersonation/support-view-state` | Consent revocations | `revocationsSchema` | identity-svc · `GET /api/impersonation/consent-revocations` | exists | — |
| `/platform/exports` | Dataset, field selection and policy | `EXPORT_POLICIES · mayExport` | Shared export policy plus role and effective permission | exists, needs change | — |
| `/platform/exports` | Selection row estimate | `estimateRows` | data-governance-svc · `POST /api/governance/exports/estimate` | exists | — |
| `/platform/exports` | Job queue, generation state and history | `ExportJob[]` | data-governance-svc · `GET /api/governance/exports` | exists | — |
| `/platform/exports` | Audited download authorization | `download-sign` | data-governance-svc · `POST /api/governance/exports/:id/download-sign` | exists | — |
| `/platform/exports` | Single-use file, confirm approved relay before activation | `signed URL` | data-governance-svc · `GET /api/governance/exports/download?job=:job&token=:token` | exists, needs change | — |
| `/platform/focus-ops` | Operational overview | `FocusOpsSummary` | admin-svc · `GET /api/admin-svc/focus-ops/summary` | exists | — |
| `/platform/focus-ops` | Sessions | `FocusOpsSessionRow[]` | admin-svc · `GET /api/admin-svc/focus-ops/sessions` | exists | — |
| `/platform/focus-ops` | Devices | `FocusOpsDeviceRow[]` | admin-svc · `GET /api/admin-svc/focus-ops/devices` | exists | — |
| `/platform/focus-ops` | Release progress | `FocusOpsReleaseRow[]` | admin-svc · `GET /api/admin-svc/focus-ops/releases` | exists | — |
| `/platform/focus-ops` | Entitlement coverage | `FocusOpsEntitlementRow[]` | admin-svc · `GET /api/admin-svc/focus-ops/entitlements` | exists | — |

## Platform

| Page | Panel | Contract or reader | Owner and endpoint | Status | Build |
|---|---|---|---|---|---|
| `/platform/feature-flags` | Static catalogue, effective state and change comparison | `FeatureFlagRow[]` | admin-svc · `GET /api/admin-svc/feature-flags` | exists, needs change | — |
| `/platform/feature-flags` | Staged rollout history, verification and rollback | `FlagState` | admin-svc · `GET /api/staff/v1/operations/flags/:key/rollout` | to build | B10f |
| `/platform/config` | Workforce identity and assignment | `API001 · Me` | identity-svc · `GET /api/staff/v1/me` | exists | — |
| `/platform/config` | Registry, history and current values | `RegistryRead · ConfigDomain[]` | admin-svc · `GET /api/admin-svc/platform-config` | exists | — |
| `/platform/config` | Validation and diff | `validateDraft` | admin-svc · `POST /api/admin-svc/platform-config/:domain/validate` | exists | — |
| `/platform/config` | Operator proposals, status and expiry | `API021 · ConfigProposal[]` | identity-svc · `GET /api/staff/v1/approvals` | exists | — |
| `/platform/emails` | Delivery counts and latest failures | `EmailOutboxSummary` | admin-svc · `GET /api/admin-svc/settings/emails?size=1` | exists | — |
| `/platform/emails` | Outbox grid | `EmailEventRow[]` | admin-svc · `GET /api/admin-svc/settings/emails` | exists | — |
| `/platform/integrations` | Fleet, counts and service freshness | `FleetProviderRow[]` | admin-svc · `GET /api/admin-svc/integrations` | exists | — |
| `/platform/integrations` | Cross-provider posture | `integrationPostureSchema` | integration-svc · `GET /api/platform/integrations/posture` | exists | — |
| `/platform/integrations` | Provider tenants | `providerTenantsSchema` | integration-svc · `GET /api/platform/integrations/providers/:id/tenants` | exists | — |
| `/platform/integrations` | Tenant connection listing | `tenantSchema` | integration-svc · `GET /api/platform/integrations/tenants/:id` | exists | — |
| `/platform/integrations` | Connection run logs | `connectionLogsSchema` | integration-svc · `GET /api/platform/integrations/connections/:id/logs` | exists | — |
| `/platform/integrations` | LTI registrations for selected tenant | `LtiPlatformSummary[]` | integration-svc · `GET /api/lti/platforms?tenantId=:tenantId` | exists | — |
| `/platform/integrations` | LTI tool configuration | `getLtiToolConfiguration` | integration-svc · `GET /api/lti/tool-configuration` | exists | — |
| `/platform/integrations/providers` | Provider catalogue | `ProviderRow[]` | integration-svc · `GET /api/platform/providers` | exists | — |
| `/platform/integrations/providers/[id]` | Version history, draft and active configuration | `getProvider` | integration-svc · `GET /api/platform/providers/:id` | exists | — |
| `/platform/integrations/providers/[id]` | Catalogue refresh | `ProviderRow[]` | integration-svc · `GET /api/platform/providers` | exists | — |
| `/platform/integrations/providers/[id]` | Publication preflight | `ProviderPreflight` | integration-svc · `GET /api/platform/providers/:id/preflight` | exists | — |
| `/platform/integrations/providers/[id]` | Provider tenants | `providerTenantsSchema` | integration-svc · `GET /api/platform/integrations/providers/:id/tenants` | exists | — |
| `/platform/access` | Directory snapshot | `OperatorRow[]` | identity-svc · `GET /api/admin/staff` | exists | — |
| `/platform/access` | Cursor directory, lifecycle and action grants | `ParsedDirectory` | identity-svc · `GET /api/admin/staff?contract=v1` | exists | — |
| `/platform/access` | Assignable roles | `AssignableRoles` | identity-svc · `GET /api/admin/staff/assignable-roles` | exists | — |
| `/platform/access` | Capability matrix | `ROLE_ACCESS · NAV_PERMISSION` | Static family ceiling narrowed by server grants | exists | — |
| `/platform/access` | Uncertain operation lookup | `ReceiptLookup` | identity-svc · `GET /api/admin/staff/operations/:idempotencyKey` | exists | — |
| `/platform/access` | Record · Identity and role context | `API011` | identity-svc · `GET /api/staff/v1/staff` | exists | B5 |
| `/platform/access` | Record · Role and grant history, newest 100 | `API016` | identity-svc · `GET /api/staff/v1/staff/:staffId/assignments` | exists | B5 |
| `/platform/access` | Record · Sessions with explicit target mandate | `API085 · StaffSessionPage` | identity-svc · `GET /api/staff/v1/auth/sessions?owner=:staffId` | exists | B5 |
| `/platform/access` | Record · Recent actions under scope and period mandate | `API026` | audit-svc · `GET /api/staff/v1/audit/events?actorId=:staffId` | exists | B5 |

## Operator menu

| Page | Panel | Contract or reader | Owner and endpoint | Status | Build |
|---|---|---|---|---|---|
| `/platform/settings` | Profile and language | `PlatformSessionView · languageAnnouncements` | Session and localised catalogue | exists | — |
| `/platform/settings` | Active sessions | `SessionRow[]` | identity-svc · `GET /api/auth/sessions` | exists | — |
| `/platform/settings` | API keys | `ApiKeyRow[]` | admin-svc · `GET /api/admin-svc/api-keys` | exists | — |
| `/platform/settings` | Webhook settings | `WebhooksMetaResult` | admin-svc · `GET /api/admin-svc/settings/webhooks` | exists | — |
| `/platform/settings` | Fleet status | `FleetProviderRow[]` | admin-svc · `GET /api/admin-svc/integrations` | exists | — |
| `/platform/settings` | Operator notification settings | `NotificationPref[]` | admin-svc · `GET /api/admin-svc/me/notification-prefs` | exists | — |

## Entry

| Page | Panel | Contract or reader | Owner and endpoint | Status | Build |
|---|---|---|---|---|---|
| `/` | Entry redirect | `RootPage` | No read. Redirect to /platform | exists | — |
| `/login` | Sign-in mode, operator and locale | `getCurrentPlatformUser · staffSsoRequired` | Session and catalogues. No business read | exists | — |
| `/login` | Workforce SSO handoff | `Platform SSO state` | Platform app · `GET /api/auth/sso/start → /api/auth/sso/callback` | exists | — |
| `/login` | Password sign-in when enabled | `platformLogin` | identity-svc · `POST /api/auth/admin-login` | exists | — |
| `/login/mfa` | Method selection | `MfaMethod` | Session and aivo_platform_mfa_method cookie | exists | — |
| `/login/mfa` | Second factor challenge | `postAdminMfaDoor` | identity-svc · `POST /api/auth/admin/verify-mfa` | exists | — |
| `/login/mfa` | Security key challenge | `postAdminMfaDoor` | identity-svc · `POST /api/auth/admin/mfa/webauthn/login/options` | exists | — |
| `/login/mfa` | Security key verification | `postAdminMfaDoor` | identity-svc · `POST /api/auth/admin/mfa/webauthn/login/verify` | exists | — |

## Recovery and testing

| Page | Panel | Contract or reader | Owner and endpoint | Status | Build |
|---|---|---|---|---|---|
| `/platform/denied` | Refused entry | `DeniedPage` | No business read. Localised recovery text only | exists | — |
| `/platform/e2e-render-error` | Render-error harness | `E2eRenderErrorPage` | No business read. Tests only | exists | — |
