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
