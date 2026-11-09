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

