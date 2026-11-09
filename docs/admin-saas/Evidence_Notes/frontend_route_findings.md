# Frontend route audit: operator control plane and customer admin consoles

Pinned repository commit: `0d620ed2113c6ceb23440757a7a759c1f07dd343`. Review date: 2026-11-09. No repository or platform mutation was performed.

## Exact inventory and boundary

`admin_route_inventory.csv` has **164 unique (app, route) rows**: **149 page files** plus **15 route handlers**. The page count comprises **81 apps/platform-admin pages** and **68 apps/web customer /admin pages**. The 15 handlers are 14 platform-app API endpoints and /health. The operator pages include 78 /platform pages, two login pages and a root redirect; denied, nonproduction fixture and explicit design-reference pages are separately classified. A page file is not equivalent to a production console or a completed workflow.

Customer /admin serves district_admin, school_admin and sped_lead and explicitly excludes platform_admin. Operator and customer routes are separate product/authentication planes. The customer app's /platform-handoff page and blocked legacy control-plane requests are boundary context, recorded separately in `admin_surface_context.csv`; they are not additional operator consoles or part of the 164-row core inventory.

Every page wrapper was inventoried from the exact pinned tree. The CSV records source paths/lines, navigation, authorization, data/API bindings, controls, outbound destinations/redirects, loading/error/empty/pending markers, responsive/accessibility source evidence, dependencies, review depth, findings and unreviewed checks. Import-reachable source is an over-approximation of mounted conditional UI. It does not establish that every imported control renders or works. All 399 fetched platform source files and all 303 fetched customer-related files match pinned Git blobs after the retrieval helper's added terminal newline is removed (`platform_app_source_integrity.json`, `customer_source_integrity.json`). The customer subset is not the full 4664-entry web tree.

No authenticated browser, screenshot/visual review, route execution, API/DB mutation/readback, build or automated accessibility run was performed. Thus no screen has been certified visually complete or end to end wired. Source implementation and named API bindings are reported separately from runtime evidence. Per-route unreviewed fields identify the remaining work. Full backend/commerce/dashboard findings are covered by their respective audit streams.

## Material frontend findings

| ID | Priority | Material gap |
|---|---|---|
| PA-01 | P1 | Security/jobs/seats/accounts producer envelopes are discarded as empty successful grids; advertised query controls also need producer parity. |
| PA-02 | P1/P2 | Job freshness objects normalize to OK, jobName is lost and last discovery can replace last execution. |
| PA-03 | P2 | Role-only navigation and palette ignore authoritative narrowed permission bags. |
| PA-04 | P2 | A valid operator lacking PlatformRead can self-redirect on /platform. |
| PA-05 | P2 | Intelligence hosted fallback/adaptive policy/plan-retention feeds are unconditionally unserved. |
| PA-06 | P2 | Fetch time is labeled as source update time. |
| CW-01 | P1 | Canonical SPED school switch can label B while rendering/acting on A; rail/drawer also drop school selection. |
| CW-02 | P2 | School-admin Devices link/page permissions conflict with the district ancestor layout. |
| CW-03 | P2 | Active district breadcrumbs and school denied-state recovery links target absent pages. |
| CW-04 | P2 | Export card sign/cancel/retry failures lack actionable result and pending feedback. |
| CW-05 | P2 wiring gap | School provisioning ignores selected campus context; exact backend fallback/write outcome remains unverified. |
| CW-06 | P2 | IEP caseload/staff selection stops at 200; failed candidate reads appear as no candidates. |
| CW-07 | P2 | Case-manager assignment modal lacks focus containment/background exclusion. |

The detailed findings below contain exact pinned paths/lines, limits and closure criteria. These are semantic wiring and workflow gaps in substantially implemented interfaces. Input hints, guarded fixtures, honest permission/unavailable states and explicit design galleries are not automatically unfinished stubs. Conversely, an honest permanently unwired operational panel still fails a requirement that every visible production capability be connected.



---

# Platform-admin frontend source audit

Repository: `artpromedia/AIVO-LEARNING-ENTERPRISE-READY`  
Pinned commit: `0d620ed2113c6ceb23440757a7a759c1f07dd343`  
Scope: `apps/platform-admin`; this report does not include `apps/web/admin`, district admin, native apps, or a full service security audit. Audit date: 2026-11-09.

## Coverage and limits

The untruncated `apps/platform-admin/src` tree (`ae3bcb90695c046e333a2619e55931d888e3436f`) contains **81 page routes and 15 route handlers**, all enumerated in `platform_app_routes.csv` (96 rows). The handlers comprise 14 `/api` endpoints and `/health`. There are 78 `/platform` page routes, two login pages, and the root redirect. Within the 78 platform pages are a denied screen, a nonproduction error fixture, and an explicit design-state gallery. These are separate kinds in the inventory and are not counted as authenticated production consoles without qualification.

All **399 non-test TypeScript/TSX/CSS source files** in this subtree were retrieved at the pin. Their local content hashes match all 399 Git blob hashes after removing the retrieval helper's extra terminal newline. See `platform_app_source_integrity.json`. Source path and line references below are repository paths at this pin. The GitHub URL prefix for any reference is `https://github.com/artpromedia/AIVO-LEARNING-ENTERPRISE-READY/blob/0d620ed2113c6ceb23440757a7a759c1f07dd343/`.

Every route wrapper and reachable UI import/event/API locator was inventoried. Shared shell, navigation, authorization, grid adapters, the flagged paths below, and their relevant producers were manually traced. The CSV identifies per-route loaders, components, client API imports, direct request locators, event bindings, outgoing links, shared state markers, and dependency files. Event/API locators are evidence of implementation intent, not successful execution of every action. Each row expressly identifies review depth and unreviewed work.

**This frontend source-review stream did not run authenticated/internal browser journeys, screenshots, deployed data requests, accessibility tools or responsive rendering. The overall audit separately observed the public staff login boundary only.** Thus no page is visually certified and no end-to-end route is certified complete. Service behavior other than the specifically traced producers remains unverified. No repository or platform state was changed.

All **56 distinct static registry/palette destinations** resolve to a source page. This checks route existence, not permissions, dynamic identifiers, query intent behavior or deployed reachability. Detail/utility routes outside the registry are also in the CSV; `platform_app_navigation.json` records the registry/palette destinations. No source TODO/Coming Soon/inert `href="#"` pattern was found by the scoped scan; this is not proof of an absence of semantic placeholders. In particular, PA-05 identifies deliberately designed but permanently unwired read surfaces.

## Material findings

### PA-01 — P1: healthy HTTP responses become empty success grids

**Source confirmed; runtime unverified.** `apps/platform-admin/src/lib/platform-api/grid.ts:44` accepts arrays only under `rows`, `items`, `staff`, `learners`, `tenants`, or `data` (line 48). Any other object silently becomes `[]` through `firstArray` (line 67), receives `total: 0`, no cursors, and a current `asOf`. Consequently, several real list responses are rendered as empty success lists rather than data or a contract error.

| Screen | Live client binding | Actual producer envelope | Consequence |
|---|---|---|---|
| `/platform/security` | `apps/platform-admin/src/app/platform/security/SecurityClient.tsx:141` | `services/admin-svc/src/routes/security.ts:322`: `{ incidents: rows.map(mapIncident) }` | Existing security incidents disappear; their row actions cannot be reached. |
| `/platform/jobs` | `apps/platform-admin/src/app/platform/jobs/JobsClient.tsx:51` | `services/admin-svc/src/routes/jobs.ts:262`: `{ jobs: out }` | Registered/observed jobs disappear; Run Now cannot be reached. |
| `/platform/seats` | `apps/platform-admin/src/app/platform/seats/SeatsClient.tsx:160` | `services/admin-svc/src/routes/platform.ts:2239`: `{ seats, totals }` | Seat rows disappear despite a valid summary. |
| `/platform/billing` | `apps/platform-admin/src/app/platform/billing/BillingClient.tsx:42` | `services/admin-svc/src/routes/platform.ts:2355`: `{ accounts }` | Account rows disappear. |
| `/platform/subscriptions` | `apps/platform-admin/src/app/platform/subscriptions/SubscriptionsClient.tsx:192` | Same accounts producer | Entitlement/subscription rows disappear. |

The last three are independently traced in `billing_commerce_findings.md`, C01; that report owns the detailed commerce contract and lifecycle issues. The security/jobs backend files were independently fetched at this pin and saved in `platform-app-backend-source`.

The security/jobs UIs also expose sorting, search and named tabs through `AdminDataGrid` while the traced list producers do not read the grid query contract. `SecurityClient.tsx:144` marks columns sortable and line 192 supplies tabs; `JobsClient.tsx:54` marks columns sortable and line 97 supplies tabs. The producers perform full-list reads without cursor/sort/q/tab handling. Broadening only the envelope keys would reveal rows but leave these visible query controls ineffective.

**Required closure:** use explicit validated adapters or a single versioned producer envelope for each consumer; an unrecognized body must become a contract-error state with retry/reference, never an empty success. Implement the advertised server query semantics, or remove unsupported controls until they are supported. Verify rows, genuine empty results, malformed payloads, 403/503, changed filters and next/previous behavior against actual producer-shaped data. Retain genuine source scoping for summary figures.

### PA-02 — P1/P2: jobs normalize real failures to OK and lose the mutation identifier

**Source confirmed; latent behind PA-01 in the grid today.** `apps/platform-admin/src/app/platform/jobs/JobsClient.tsx:21` adapts `status ?? freshness ?? "ok"` by `String(...)`, but the producer returns a **freshness object**, not a status string. `services/admin-svc/src/routes/jobs.ts:208` calculates it with `computeFreshness` and emits it at line 226; `packages/scheduling/src/freshness.ts:22` defines `status: fresh|warning|stale|never_run` and a separate `failed` Boolean. `String(freshness)` yields `[object Object]`; the client falls through to `"ok"` at line 27. The server summary adapter duplicates this behavior at `apps/platform-admin/src/lib/platform-api/server.ts:803`.

The client sets `id` from `r.id ?? r.name` at `JobsClient.tsx:23`, but the canonical registry entry has `jobName`, `service`, `description` and `periodMs` (`packages/scheduling/src/index.ts:342`) and the producer's explicit unregistered branch also emits `jobName` (`services/admin-svc/src/routes/jobs.ts:241`). Hence job identifiers become blank; the row's Run Now calls `runJob(r.id, ...)` at `JobsClient.tsx:73`, then `apps/platform-admin/src/lib/platform-api/index.ts:388` constructs `/jobs/<id>/run-now` using the blank value.

The last-run adapter at `JobsClient.tsx:20` prioritizes watchdog `lastSeenAt` over `lastRunAt`. These are separate observations in the producer; a discovery heartbeat must not replace the job's actual execution time. `schedule` also expects a wire field that the canonical registry does not provide; show the real `periodMs` cadence rather than inventing cron syntax.

**Required closure:** canonicalize the stable ID to `jobName`; retain execution status, freshness and last-run/last-finish/discovery timestamps as distinct facts. Unknown, never-run, stale, warning, failed and partial outcomes must not display OK. Share the pure adapter between server/client rather than duplicating divergent coercions. Exercise representative canonical producer rows through the screen and assert the outgoing Run Now path uses the exact jobName. Trace the resulting request/run receipt through the real backend lifecycle; HTTP acceptance alone must not display completed execution.

### PA-03 — P2: narrowed permission bags do not filter navigation or palette actions

**Source confirmed; not an authorization bypass.** `apps/platform-admin/src/lib/auth/console.ts:49` deliberately treats an explicit permission bag, including `[]`, as authoritative. Page gates at line 71 and `mayManage` at line 87 check both the role matrix and effective permission bag.

However, `apps/platform-admin/src/components/shell/PlatformShell.tsx:52` calls `navForRole(session.role)`; `apps/platform-admin/src/lib/rbac/nav.ts:11` filters solely by role. Palette filtering at `PlatformShell.tsx:59` likewise calls role-only `canManage`. A finance/support/operator role with narrowed or revoked permissions can therefore receive labels, hrefs and manage launcher actions for consoles the page/mutation gates will reject. The comments promising forbidden actions never reach the browser overstate the actual predicate.

**Required closure:** use the same role-plus-effective-permission predicate for sidebar, drawer, palette, operator settings and create intents as the destination route and `mayManage`. Do not merely hide forbidden controls after hydration. Test full grants, explicit empty bags and partially revoked bags; no inaccessible destination/action should be emitted. Preserve service-side enforcement.

### PA-04 — P2: an authenticated operator without PlatformRead can enter a self-redirect loop

**Source confirmed for this session state; runtime unverified.** `apps/platform-admin/src/lib/auth/console.ts:75` sends every authorization denial to `/platform`. That destination itself calls `requireConsole("overview")` at `apps/platform-admin/src/app/platform/page.tsx:39`; `apps/platform-admin/src/lib/rbac/roles.ts:341` maps overview to PlatformRead. For a valid mapped platform role whose effective permission bag omits PlatformRead, `/platform` therefore redirects to itself. The already-designed `/platform/denied` page does not require the overview permission.

**Required closure:** route authenticated denial to a safe denied screen or select a verified accessible landing page, with no self/cyclic redirects. Preserve unauthenticated/MFA redirection and safe return destinations. Assert denial from `/platform`, another console and a login completion using an explicit empty/narrowed permission bag terminates in a useful signed-in state with a sign-out option.

### PA-05 — P2: three intelligence surfaces are designed but unconditionally unwired

**Source confirmed, honestly labeled unavailable; not fabricated production metrics.** These paths do not attempt a service read:

| Surface | Evidence | Fixed unavailable result |
|---|---|---|
| Intelligence overview hosted fallback share and adaptive policy | `apps/platform-admin/src/app/platform/intel/page.tsx:51` and line 52 | `notServed(AI_SVC_FEED_NOT_SERVED)` and `notServed(ADAPTIVE_POLICY_ENDPOINT_NOT_SERVED)` |
| Adaptive policy live serving/shadow metrics | `apps/platform-admin/src/app/platform/intel/policy/page.tsx:24` | Always `notServed(ADAPTIVE_POLICY_ENDPOINT_NOT_SERVED)` |
| Today Plan / retention operations health | `apps/platform-admin/src/app/platform/intel/adaptive-health/page.tsx:22`; `apps/platform-admin/src/lib/adaptive-intel/readers.ts:65` | Always two unavailable planes with `WEB_LOCAL_PLANE_NOT_EXPORTED`, no request, retryable false |

These satisfy an unavailable-state design but do not satisfy a requirement that every visible operational screen be wired. Finishing only their CSS or retry button cannot close the gap. Supply access-controlled aggregate read models with truthful source time, coverage, completeness, scope and runbook links; bind those real responses while retaining unavailable/partial/permission-limited states. The platform UI must not read the web app's private DB directly.

By contrast, capability registry, dataset releases and evaluation registry readers do attempt configured service endpoints and handle failures; comments mentioning future endpoints alone are not sufficient evidence that a current producer is absent. Config/exports clients likewise attempt service calls. Their deployed service availability must be tested, not inferred from stale comments.

### PA-06 — P2: grid fetch time is displayed as data update time

**Source confirmed.** `apps/platform-admin/src/lib/platform-api/grid.ts:63` substitutes the browser's current time whenever a producer omits `asOf`. `apps/platform-admin/src/components/ui/AdminDataGrid.tsx:221` then presents it through the `updated` label at line 223. A fresh fetch of old/unknown source data can consequently appear newly updated; PA-01's malformed object also receives this apparent freshness.

**Required closure:** keep `fetchedAt`/`readAt` separate from producer `sourceAsOf`; render “fetched/read” only for the former and unknown source freshness when the latter is absent. Validate timestamp parsing and do not infer freshness from transport success. Cover source time absent, old source time with a recent fetch, invalid timestamp, partial source and genuine empty results.

## Existing implementation that should be preserved

This is a substantial implemented control-plane UI, not an empty scaffold. Source shows a shared skip link and focusable main region, responsive rail/drawer, translated labels, environment identity, notifications and operator controls in `components/shell/PlatformShell.tsx:72`. `components/ui/AdminDataGrid.tsx:210` supplies real loading/error/empty/selection/menu/paging structures, responsive card presentation and accessible sorting. `components/ui/ConfirmDialog.tsx:133` uses the shared dialog focus primitive. Source presence is not a passed keyboard/screen-reader or narrow-viewport test.

`app/platform/layout.tsx:15` validates the platform session and MFA through `requirePlatformView`; substantive pages use `requireConsole` and generally derive mutation affordances with `mayManage`. BFF, service authorization and sensitive step-up are distinct controls, not evidence that every cross-service operation was exercised. Operation receipts, conflict/error paths, version checks and reason-required confirmation are implemented in many workflows and should not be replaced by toast-only assumed success.

Fixture data in `lib/platform-api/server.ts:38` is guarded by `NEXT_PUBLIC_PLATFORM_FIXTURES === "true" && NODE_ENV !== "production"`. `/platform/e2e-render-error` similarly calls notFound outside the nonproduction fixture harness (`app/platform/e2e-render-error/page.tsx:9`). `/platform/intel/state-gallery` is explicitly synthetic and preview-only in `app/platform/intel/state-gallery/page.tsx:49`; its presence should not be mislabeled as a live dashboard using fabricated data. These references establish the source guards, not deployed environment verification.

## Frontend and integration acceptance requirements

Use `platform_app_routes.csv` as the closure checklist. For **every** production page, exercise the intended role and narrowed permissions; initial loading, meaningful data, empty, partial, unavailable, permission denied, stale data and recoverable failure; and every visible row/header/dialog/bulk action. Record actual destination, API method/path, scope, mutation request/receipt and resulting authoritative read. Dynamic details must test valid, absent, stale and forbidden identifiers. Explicit design references and guarded fixtures are tracked separately.

Devin/frontend work should fix PA-01 through PA-06, preserve the existing subject/operational layouts, and complete any service-owned workflows identified in the other audit reports rather than making empty panels look successful. Claude Code/backend work must publish actual typed read/query/aggregate contracts for the unwired or mismatched sources. Integration work must test actual client→BFF allowlist→service→store/event→receipt→read-back behavior for each listed operation, including unauthorized, rejected, duplicate, pending, failed, delayed and conflict outcomes. Do not mark a screen complete because a route exists or an HTTP call returns 2xx.

Require browser evidence at narrow and wide viewports, 200% zoom, keyboard-only and accessible dialog/menu/grid interactions, long translated/RTL labels, small and large datasets and slow/failed requests. This source audit has not supplied that evidence. Do not state that all screens are fully designed/wired until route-by-route execution evidence closes the remaining rows.

The commerce report separately documents enterprise lifecycle and recovery actions exposed by the backend but not by the current UI/BFF. Those must be included in the shared closure ledger; an implemented list or draft form does not prove a complete SaaS business workflow.



---

# Customer organization and school admin frontend source audit

Repository: `artpromedia/AIVO-LEARNING-ENTERPRISE-READY`. Every cited source was retrieved at commit `0d620ed2113c6ceb23440757a7a759c1f07dd343`. Review date: 2026-11-09.

## Scope and what was verified

The exact `apps/web` tree contains **68 `/admin` page files and three ancestor layouts**. These are customer organization and school consoles. `src/lib/admin/access.ts` defines district_admin, school_admin and sped_lead; `src/app/admin/layout.tsx` explicitly excludes platform_admin. A platform operator enters these customer surfaces only through the separate, audited impersonation workflow holding the customer role. These 68 routes must not be counted as 68 platform-operator screens.

`customer_admin_routes.csv` inventories every page file, including four legacy SPED redirect pages, the canonical school SPED workspace and the feature-gated whole-learner-content screen. It records page/layout authorization, import-reachable UI, API function and endpoint locators where resolvable, event bindings, navigation, source evidence for loading/error/empty/pending states, and accessibility/responsive implementation. This import graph is an over-approximation of conditional and multi-export modules, not a rendered component tree. `customer_admin_navigation.csv` records 45 static `/admin` registry entries and their role bags. Detail routes are also entered through tables, forms, receipts and dashboards; their source locators appear in the route inventory.

The source has substantial implementations rather than generic empty screen shells: a responsive full/icon rail and mobile drawer, explicit state panels, tables/cards, CSV import validation/results, provisioning, deployment, SSO/SCIM, exports, curriculum lifecycle, classroom sync, support cases, canonical IEP views and assessment measurement screens. Input `placeholder=` hints and designed unavailable/permission/not-configured states are not unfinished product stubs. An honestly displayed unserved capability is still a delivery gap, but must not be described as fabricated success.

This is **source verification**, not visual or runtime certification. No browser screenshots, authenticated role sessions, deployed API requests, persisted mutations, build, keyboard run or automated accessibility audit were executed. Full service authorization/envelope/lifecycle checks belong to the service audit; a named client function is not proof its service works. The route CSV marks unmaterialized leaf dependencies and these unverified checks explicitly.

## Confirmed and bounded findings

### CW-01 — P1: selected school can disagree with the canonical IEP data and actions; navigation also loses school scope

`apps/web/src/components/admin/SchoolScopeBar.tsx:60` derives the visible active school from `?school=`. Its switch target at lines 67–70 retains the current pathname and changes only that query parameter. On `/admin/school/A/sped`, selecting B therefore creates `/admin/school/A/sped?school=B` and displays B. However, `apps/web/src/app/admin/school/[schoolId]/sped/page.tsx:29` passes the pathname's A into the workspace, ignoring query.school. `apps/web/src/components/iep-canonical/SchoolSpedWorkspaceCanonical.tsx:98` and line 99 read A's queues and caseload. Its case-manager candidate read at line 208 and row actions at lines 225–232 operate on that same displayed data. The backend may correctly authorize A throughout; the frontend labels the context incorrectly. This is a wrong-school workflow risk, not evidence of an authorization bypass.

A separate branch of the same scope inconsistency affects ordinary navigation: `apps/web/src/components/admin/shell/AdminRailNav.tsx:85` renders static `item.href`, including the mobile drawer presentation. `apps/web/src/lib/admin/school-scope.ts:70` reads query.school and otherwise chooses the session's primary school at lines 73–78. Selecting B and then using the rail to open Staff, Classes, Learners or Reports drops the selection and can reopen the primary A. The picker changes the current URL; no durable school selection update occurs.

**Frontend fix:** define one canonical school navigation contract. For path-scoped school SPED routes, switch the path's school segment as well as validated contextual parameters. For ordinary school routes, carry the verified school selection in every applicable rail/drawer/tab/back/deep link. When changing school from a school-specific detail route, navigate to a valid destination in the new school rather than carrying an unrelated classroom/learner ID. Render the authoritative resolved school alongside write confirmations and receipts. Reset cached data, staff candidates and in-progress selections when scope changes.

**Acceptance:** a two-campus account can choose B, navigate all school destinations on desktop and mobile, open canonical SPED, use browser back/forward and reload without a label/data discrepancy. A-to-B transitions cannot submit an A row/action while B is displayed. Tampered/unassigned schools remain denied by the server. Tests must assert API scope and receipt scope, not merely the selector label.

### CW-02 — P2: school administrators are shown a Devices destination that its ancestor layout denies

`apps/web/src/components/shell/nav-config.tsx:158` exposes `/admin/district/devices` to both district_admin and school_admin. The page's own `requireRole` in `apps/web/src/app/admin/district/devices/page.tsx:13` also permits both. But `apps/web/src/app/admin/district/layout.tsx:55` checks `DISTRICT_CONSOLE_ROLES`, which contains district_admin only in `apps/web/src/lib/admin/access.ts:33`. That ancestor gate runs before the permitted device page can be reached. School users receive a denied console after following a visible navigation entry.

**Fix:** choose the intended product authorization and make route placement, navigation, page, deployment gate and device API permissions agree. If school device management is supported, provide an appropriately school-scoped route or a deliberately scoped ancestor exception with backend enforcement. If unsupported, remove the visible school role entry. Do not weaken the whole district layout to fix one screen.

**Acceptance:** exercise the actual visible device link as district_admin, school_admin and sped_lead, including revoked device:manage and wrong-school records. No authorized role is stranded by an ancestor gate; unauthorized roles retain server denial.

### CW-03 — P2: breadcrumb and denied-state recovery links target routes absent from the source tree

`/admin/district` has a layout but no page file or handler. No admin alias is provided by `apps/web/next.config.mjs:31` or `apps/web/src/middleware.ts`. Nevertheless, the following sources supply that destination as an active breadcrumb: district staff detail (`apps/web/src/app/admin/district/staff/[id]/page.tsx:39`), school detail (`.../schools/[id]/page.tsx:34`), learner detail (`.../learners/[id]/page.tsx:54` and 91), school import (`.../schools/import/page.tsx:15`), teacher import (`.../teachers/import/page.tsx:16`), baseline policy detail (`.../baseline-policies/[templateId]/page.tsx:128`, 145 and 249), and provisioning batch detail (`apps/web/src/components/admin/DistrictProvisioningBatch.tsx:92`). `apps/web/src/components/admin/ui/AdminPageHeader.tsx:53` renders non-current breadcrumbs as `Link` targets without rewriting them.

Similarly, `/admin/school` has no page/alias, but the permission-denied recovery panels in `apps/web/src/components/admin/SchoolLearnerDirectory.tsx:254` and `apps/web/src/components/admin/SupportCaseQueue.tsx:135` link there. `apps/web/src/components/admin/ui/AdminStatePanels.tsx:132` renders backHref directly. These are source-confirmed missing in-app destinations; a deployment-specific proxy alias was not tested.

**Fix:** use the canonical role-switched `/admin` home, or add explicit intentional aliases with scope/filter preservation and then use a shared URL helper. Validate every rendered breadcrumb, recovery link, menu and command target against the application route manifest.

### CW-04 — P2: export card mutations and signed downloads can fail without actionable feedback

`apps/web/src/app/admin/district/exports/page.tsx:156` signs a ready download and only opens a window when the result succeeds. Its failure result is not rendered. Cancel at line 167 and retry at line 173 await their APIs and refresh without checking the returned result. These three buttons also lack per-job pending/duplicate-submit state. The create wizard has a fuller workflow; this finding is specifically the existing job-card actions.

**Fix:** show per-action pending state and a truthful success/error result with retry and support reference; reauthorize expired/denied download cases; handle an unsuccessful new-window handoff with an accessible download link. Preserve the actual job state if a mutation fails. Backend idempotency and audit receipts remain independently required.

**Acceptance:** ready/expired/denied/network-failed sign requests and cancel/retry success, conflict and outage produce a useful visible result; repeated clicks do not create duplicate retries. A UI refresh alone does not count as mutation success.

### CW-05 — P2 source wiring gap: school provisioning does not consume the selected school

`apps/web/src/app/admin/school/learners/provision/page.tsx:12` accepts no searchParams, does not resolve the verified school scope, and renders `ProvisionLearnerWizard audience="school"` at line 22 with no school argument. `apps/web/src/components/provision/ProvisionLearnerWizard.tsx:74` states school users use their own server-resolved school; lines 85 and 104 hide the picker and omit the school list. The untouched form schoolId remains empty and line 150 submits undefined. A URL containing `?school=B` can therefore display B in the shared scope bar while the provisioning request carries no B context. The backend's exact fallback and resulting persisted campus must be checked by the identity-service audit; this report does not assert a verified wrong-school write.

**Fix:** pass a server-validated selected campus into the school provisioning flow, display its resolved name during review, bind the request to it, and include the persisted campus in the result/receipt. If the backend deliberately supports only the primary campus, remove the incompatible switcher context for this workflow and state the actual target before submission. Readback must verify the created learner's school.

### CW-06 — P2: canonical school IEP workflow stops at the first 200 caseload/staff records

`apps/web/src/components/iep-canonical/SchoolSpedWorkspaceCanonical.tsx:55` fixes caseload page size at 200; line 99 requests only that first page. It honestly shows a truncation note at lines 249–252 but provides no paging, offset or server search to reach the remaining rows. The client already supports caseload offset at `apps/web/src/lib/api/iepCanonical.ts:1645`. The case-manager picker independently requests the first 200 staff at workspace line 208, ignores nextCursor (available in `apps/web/src/lib/api/index.ts:5387`), and maps failed staff reads to an empty candidate list at workspace lines 209–211. A failed read thus becomes the same 'no candidates' choice as a successful empty result in `apps/web/src/components/iep-canonical/CaseManagerAssignDialog.tsx:120`.

**Fix:** implement page/search navigation for the complete authorized caseload and a paginated/server-searched eligible staff picker. Keep failed, loading, permission-limited and confirmed-empty candidate states distinct; provide a retry. Show the real staff role/eligibility from the source instead of forcing every candidate to teacher at workspace line 216.

**Acceptance:** use fixtures over 200 learners and 200 staff; the final authorized learner and staff member are reachable and assignable. Outage cannot be presented as no eligible staff. Candidate scope/eligibility is checked again by the mutation handler.

### CW-07 — P2: case-manager assignment modal lacks keyboard focus containment

`apps/web/src/components/iep-canonical/CaseManagerAssignDialog.tsx:57` places initial focus and listens for Escape; its plain overlay at line 88 claims `aria-modal="true"`. The component implements neither a Tab/Shift+Tab focus trap nor background inertness and does not use the existing dialog/focus-trap primitive. The invoker restoration in the workspace is implemented, so the gap is containment/background interaction rather than entirely absent focus management.

**Fix and acceptance:** use the shared accessible modal implementation. Test initial focus, forward/reverse wrap, Escape, close after success, busy state, focus restoration and background exclusion with keyboard and screen reader. Responsive classes and aria attributes in source are not a completed accessibility test.

## Required frontend closure work

Use the route inventory as a work ledger for every customer page, every operator page in the separate platform inventory, every modal/drawer/tab and each reachable conditional state. For each row, attach the concrete user intent, authorized role and scope, real read endpoint, mutation/receipt/readback, loading, true empty, missing configuration, forbidden, stale, dependency failure, retry, pending and success evidence. Mark read-only capabilities explicitly. Keep intentionally unavailable capabilities visible as such until implemented; a nonempty screenshot or a mocked 200 response does not close an API gap.

Validate all routes at phone, intermediate rail and desktop widths; keyboard, screen-reader labels/focus, zoom/reflow, RTL/localization and reduced-motion behavior; long content, large datasets and slow/error responses. No browser coverage is claimed by this source audit. Exercise every route/role/API boundary in automation and use representative human visual/accessibility review to supplement it, without claiming exhaustive human testing of every data combination.

Do not change platform/customer separation, tenant authorization or consent boundaries as a shortcut for a frontend dead end. Distinguish product implementation completion, contract tests, runtime evidence and deployment acceptance in the final closure ledger.
