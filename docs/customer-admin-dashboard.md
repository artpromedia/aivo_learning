# Customer Admin Dashboard — Architecture & Contracts (as built)

Status: implemented on branch `claude/customer-admin-dashboard-v2-tpp6ju`.

This document describes the redesigned customer enterprise-admin dashboard in
`apps/web` `/admin` — the shared landing experience for **District/Sponsor
Admin**, **School Admin**, and **SPED Lead** — which mirrors the behavioral
architecture pioneered by `apps/platform-admin`. Everything below is documented
from the source; file references are given as `path:line`.

Related design docs: `docs/admin-enterprise-design/02` (IA), `03` (roles),
`06`–`08` (per-role specs), `12` (state models), `14` (component contracts),
`16` (acceptance tests).

---

## 1. Architecture

One shared dashboard architecture, three role compositions:

- **Server-built view model.** `apps/web/src/app/admin/page.tsx` is a React
  Server Component (`dynamic = "force-dynamic"`). It verifies the session,
  resolves role + scope **from the session only**, validates the `?period=`
  URL param, and calls the orchestrator
  (`apps/web/src/lib/admin-dashboard/build-dashboard.ts:23`). No broad raw
  dataset reaches the browser: components project a pure
  `CustomerAdminDashboardViewModel`
  (`apps/web/src/lib/admin-dashboard/types.ts:233`) and never re-derive
  numbers from raw arrays.
- **Role-filtered source registry.** `registry.ts` declares per-role source
  intent (`ROLE_SOURCES`, `apps/web/src/lib/admin-dashboard/registry.ts:44`)
  and intersects it with the verified scope
  (`sourcesForRoleAndScope`, `registry.ts:57`). A source outside the result is
  never fetched, never serialized, never in the bag — *absent because
  forbidden* is a different fact from *present but unavailable*.
- **Independent source reads.** The server transport
  (`apps/web/src/lib/admin-dashboard/sources/server.ts:56`) calls admin-svc
  directly (no HTTP hop through the BFF in-process) with the verified
  session's identity token. Readers **never throw**; every outcome is encoded
  as an `AdminSourceResult` state so the orchestrator can `Promise.all`
  without a rejection path and one failed source degrades one card, never the
  page.
- **Pure builders.** `district-builders.ts`, `school-builders.ts`,
  `sped-builders.ts` are pure functions (bag in, view-model body out).
  `buildViewModel` (`registry.ts:89`) assembles snapshot, `periodAware`, and
  `readOnly` on top.
- **One shared shell, three compositions.**
  `apps/web/src/components/admin/dashboard/AdminDashboardShell.tsx` renders
  the fixed anatomy: toolbar (scope header) → Needs Attention → ≤6 KPIs → 2–3
  decision panels → role work queue + audited activity → inherited policies →
  collapsed signals. The registry entries differ per role; the anatomy never
  does. The only always-on client island is the refresh button
  (`AdminRefreshButton.tsx` — manual `router.refresh()`, no auto-refresh).
- **Localization by construction.** The view model carries next-intl **keys +
  ICU params** (`IntlText`, `types.ts:38`), never pre-rendered English;
  components translate at render time (`dashboard/intl.ts`).

Sponsor organizations (nonprofit/foundation) map onto the district composition
— `orgKind` changes **terminology keys only**, never the composition
(`district-builders.ts:37-40`; pinned by
`registry.test.ts` "sponsor orgKind changes TERMINOLOGY KEYS only").

## 2. Source-state contract (the 8 states)

Shared meaning lives in `@aivo/admin-contracts`
(`packages/admin-contracts/src/dashboard.ts:32`):

| State | Meaning | `data` |
|---|---|---|
| `ok` | read succeeded, rows/values present | present |
| `empty` | read succeeded, result genuinely empty | present (empty aggregate) |
| `stale` | a prior value served with its age | present |
| `partial` | aggregate succeeded, named sub-sources failed (`missingSources`) | present |
| `estimated` | modelled estimate, not a measurement | present |
| `not_configured` | deployment identifiably lacks this integration/model | **null** |
| `permission_limited` | backend refused this caller (403); data MUST stay null | **null** |
| `unavailable` | read failed (timeout/5xx/network); never rendered as zero | **null** |

The envelope is `AdminSourceResult<T>` (`dashboard.ts:72`): `state`, `data`,
human-stable `source` name, `readAt`, optional `sourceAsOf`,
`missingSources`, `reasonCode`, `retryable`, `methodology`, `scope`. The only
approved constructors are `okResult` / `failedResult` / `partialResult`
(`packages/admin-contracts/src/provenance.ts:180-228`): `okResult` derives
`ok` vs `empty` from the data itself, and `failedResult` types `data: null`
for the three non-readable states.

**Successful-zero vs unavailable rules:**

- A number renders **only** from a countable result (`isCountable`,
  `provenance.ts:44`): readable state + non-null data. Everything else
  renders its **state word** (`AdminPrimaryKpiCard.tsx` — `value === null` →
  `stateKeyOf(state)`), never `0`, never `0%`.
- "0 rows read fine" is `empty` with data present — a true, countable zero.
  A failed read is `unavailable` with data null — no number possible.
- `pctOf` (`provenance.ts:107`) is null-propagating: missing numerator or
  denominator → `null`, never 0; zero denominator with a positive numerator →
  `null` (unknowable); `0/0-rows` is the caller's `empty` state.
- Derived figures inherit the weakest input via `worstState`
  (`provenance.ts:57-74`; rank: ok/empty 0 < estimated 1 < stale 2 < partial
  3 < not_configured/permission_limited 4 < unavailable 5) and always carry a
  `methodology` (e.g. seat utilization, `district-builders.ts:69-90`).
- Page-level roll-up: `snapshotOf` (`provenance.ts:85`) produces the
  live/partial/stale/unavailable chip with `reporting`/`total` counts and the
  names of unreadable sources (`AdminSnapshotStatus.tsx`).

**`readAt` vs `sourceAsOf`:** different facts, never conflated
(`dashboard.ts:78-80`). `readAt` is when this server read the source (one
clock per request, `build-dashboard.ts:31`); `sourceAsOf` exists only when
the backend reported a genuine data timestamp (e.g. the district trend's last
snapshot day, `services/admin-svc/src/routes/district-overview.ts:638-641`).
`ageBetween`/`relativeAgeParts` (`provenance.ts:136-169`) return `undefined`
when no `sourceAsOf` exists — the UI then shows **nothing** rather than
passing read time off as data time (`AdminProvenance.tsx`).

Transport mapping (`sources/server.ts:56-99`): unset service URL →
`not_configured` (`service_url_unset`); 401/403 → `permission_limited`;
timeout/network/5xx/bad JSON → `unavailable` (retryable); 2xx → per-payload
`ok`/`empty`. The backend read models produce their own per-source envelopes
(`services/admin-svc/src/lib/source-read.ts:10-52`), and the web projection
(`sources/district.ts:78`, `sources/school.ts` `project`) carries the
backend's state through — a transport-level failure degrades every projected
source to the transport outcome; this is not "wrap the monolith in ok".

## 3. Role-to-source matrix

From `ROLE_SOURCES` (`registry.ts:44`) and the vocabularies in
`apps/web/src/lib/admin-dashboard/sources/keys.ts`:

| Source | district_admin | school_admin | sped_lead |
|---|---|---|---|
| organizationSummary | ✓ | | |
| schools | ✓ | | |
| learners | ✓ | ✓ | |
| seats | ✓ | | |
| participationTrend | ✓ | | |
| rosterHealth | ✓ | ✓ | |
| compliance | ✓ | | |
| learnersBySchool | ✓ | | |
| districtSped | ✓ | | |
| districtIep | ✓ | | |
| setupSignals | ✓ | | |
| auditActivity | ✓ | | |
| schoolSummary | | ✓ | ✓ |
| staff | | ✓ | |
| classes | | ✓ | |
| lessonActivity | | ✓ | |
| classHealth | | ✓ | |
| imports | | ✓ | |
| schoolIep | | ✓ | |
| interventions | | ✓ | ✓ |
| consent | | ✓ | ✓ |
| caseload | | ✓ | ✓ |
| reviewDeadlines | | | ✓ |
| activeIeps | | | ✓ |
| spedClasses | | | ✓ |

Notes:

- District sources read at **organization** scope, school sources at
  **school** scope, SPED sources at **caseload** scope (`SOURCE_SCOPE`,
  `registry.ts:36`). A mismatched session yields **no** sources, not a
  downgraded set (`sourcesForRoleAndScope`, `registry.ts:57-69`).
- **The SPED vocabulary cannot express principal sources.** `SpedSourceKey`
  (`keys.ts:70-87`) contains no `imports`, `rosterHealth`, `staff`,
  `lessonActivity`, or `classes` — a SPED session has no way to *ask* for
  them (pinned by `registry.test.ts` "the SPED registry contains no principal
  console source"). SPED keys are backed by the school read model through an
  explicit `BACKING` map (`sources/sped.ts:37`): `reviewDeadlines` and
  `activeIeps` ride `schoolIep`, `spedClasses` rides `classHealth` (mastery
  never present — see §9).
- `districtIep` is an independent in-process read model (apps/web local IEP
  tables via the verified actor, `sources/district.ts:221-263`); its failure
  degrades that one source only.
- Human-stable source names (`SOURCE_LABEL`, `sources/district.ts:62`,
  `sources/school.ts`) render in every provenance footer, e.g.
  `admin-svc · district overview · learners`,
  `admin-svc · lesson_sessions`, `web · iep compliance read model`.

## 4. Role-to-widget matrix

Read from the builders. KPIs are capped at `MAX_PRIMARY_KPIS = 6`
(`dashboard.ts:187`) **in the builder** (`view-helpers.ts:104`), belt-and-
suspenders in `AdminPrimaryKpiGrid.tsx` — never by CSS.

**District / sponsor admin** (`district-builders.ts`):

| Slot | Content |
|---|---|
| KPIs (6) | Enrolled learners · Active schools/programs/partner sites (orgKind term) · Seat utilization (derived, methodology, warn ≥90%) · IEP reviews due (overdue+due-30 count, danger when overdue>0) · Roster/SIS health (connected/total schools, warn when any not rostered) · Compliance evidence (**value always null**, `not_configured` — §7) |
| Panels | Participation trend (trend, last 90d, gaps for unobserved days) · Learners by school (bars, snapshot) · SPED reviews by school (bars, next 120d) |
| Queue | SPED roll-up by school — top 5 by upcoming IEP reviews (columns: school/program · IEP reviews · caseload · interventions) (`district-builders.ts:316-344`) |
| Activity | District audited activity (`district_activity_log`) → `/admin/district/activity` |
| Signals | Active pilots · Admin invites · Active interventions · Observed trend days |

**School / program admin** (`school-builders.ts`):

| Slot | Content |
|---|---|
| KPIs (6) | Active learners · Staff · Classes · Lesson completion (**empty-gated %**, last 30d — a period with no sessions renders `empty`, never 0%, `school-builders.ts:76-94`) · Learners not in a class (warn >0) · IEP reviews due (danger when overdue) |
| Panels | Completion trend (trend, last 30d) · Class health (bars: on track / at risk / needs support / no data) · Roster health (donut: in classes vs unassigned) |
| Queue | Real work rows ranked by urgency: dated IEP review obligations, teacherless classes, needs-support classes — top 5 with "showing N of M" (`school-builders.ts:302-370`) |
| Activity | **null** — no school-scoped audited feed exists in this read model; absent, not fabricated (`school-builders.ts:417`) |
| Signals | Support breakdown per functioning level · Active consent · Active interventions · New classes (30d) |

**SPED lead** (`sped-builders.ts`) — a distinct composition, not the principal
dashboard with buttons hidden:

| Slot | Content |
|---|---|
| KPIs (6) | Active IEPs · Overdue reviews (danger >0) · Due ≤7d (warn >0) · Due ≤30d · Active caseload (with therapist count caption) · Active interventions |
| Panels | Review distribution (bars: overdue / ≤7d / 8–30d / 31–120d) · Caseload by therapist (bars, top 5, truncation truth — `insight` names the bounded preview and, when the unbounded total itself could not be read, omits it rather than fabricating 0, `sped-builders.ts:236-257`) · Interventions by tier (bars) |
| Queue | Review deadline preview, top 5; `totalInRead` is the **unbounded** obligation count (overdue + due-120 window counts) and `aggregationPartial` marks the server-side cap (`sped-builders.ts:291-326`) |
| Activity | **null** — own-actions audit feed not exposed by this read model (`sped-builders.ts:370`) |
| Signals | Active consent · Revoked consent · Classes with IEP learners · Active IEP goals |

Cross-cutting behavior shared by all three:

- **Needs Attention first** (`AdminAttentionCenter.tsx`): renders before any
  KPI; all-clear collapses to one compact row; severity is word + non-color
  glyph (⯃/▲/●); every row is one whole-row link to a real destination.
  Ordering is the shared `sortAttentionBy` (severity rank → affected count →
  stable id, `dashboard.ts:137`).
- Any **unreadable** source (not `permission_limited`, not absent) adds a
  warning attention item naming the source with a drill-down
  (`pushUnreadableAttention`, `view-helpers.ts:76-101`). `permission_limited`
  stays silent — no number, no leak.
- An **absent** source produces no widget at all (`kpiFrom` returns null on
  `undefined`, `view-helpers.ts:62`).

## 5. Role-to-action matrix

Quick actions render in the toolbar (`AdminDashboardToolbar.tsx`) from
`vm.quickActions`; every one is a real navigation to an authorized console.

| Role | Quick actions | readOnly |
|---|---|---|
| district_admin | Invite admin → `/admin/district/admins` · Reports & exports → `/admin/district/exports` (`district-builders.ts:411-414`) | false |
| school_admin | Import roster → `/admin/school/import` · Manage classes → `/admin/school/classes` (`school-builders.ts:419-422`) | false |
| sped_lead | Open reviews → `/admin/school/sped/reviews` · Open caseload → `/admin/school/sped/caseload` (`sped-builders.ts:373-376`) | **true** |

SPED = **drill-downs only**: the role holds no mutation quick-action, so
`buildViewModel` marks the whole dashboard `readOnly` (`registry.ts:100-102`)
and the toolbar shows the read-only chip. See §14 for the full list of
capabilities deliberately **not** rendered for any role because no backend
exists.

## 6. Attention thresholds

Every semantic (warn/danger) treatment traces to a documented value in
`apps/web/src/lib/admin-dashboard/thresholds.ts` — no inline magic numbers:

| Threshold | Value | Used at |
|---|---|---|
| `seatUtilizationWarnPct` | 90 | KPI warn ring + warning attention item (`district-builders.ts:88,182-197`) |
| `iepDueSoonDays` | 7 | "due soon" review window (SPED due-7 KPI/attention; school notice) |
| `iepDueWindowDays` | 30 | second IEP planning window (due-30 KPI) |
| `unassignedLearnersCriticalShare` | 0.25 | unassigned-learners attention escalates warning → **critical** at ≥25% of roster (`school-builders.ts:153-166`) |
| `importErrorWarnCount` | 1 | roster import with ≥1 row error → notice; failed/cancelled import → warning (`school-builders.ts:167-185`) |
| `sisAttentionStatuses` | error, disconnected, pending | SIS connection states that demand attention |

Beyond the thresholds, severities are **fact-driven**: an overdue legal IEP
deadline is `danger`/`critical` *because it is overdue*, not because a number
crossed a line (`district-builders.ts:108`, `school-builders.ts:140-152`,
`sped-builders.ts:123-138` — the SPED critical item names the oldest lapse in
days). `daysUntil` (`thresholds.ts:24`) is the shared signed-days helper.

## 7. Compliance methodology

Three-tier model in `packages/admin-contracts/src/compliance.ts`; the
customer surface may only ever see the `district` and `school` tiers
(`CUSTOMER_VISIBLE_TIERS`, `compliance.ts:124`). The **platform** tier (AIVO's
own SOC-2 posture) is NEVER rendered to a customer.

As built today:

- The district overview's compliance section reports
  **`state: "not_configured"` with `score: null`** until a TENANT-scoped
  evidence model ships
  (`services/admin-svc/src/routes/district-overview.ts:554-565`). The old
  defect — deriving a district score from the **global** `security_controls`
  register (platform SOC-2, no tenant column) — is removed; the honesty test
  seeds that register and proves the district score stays null
  (`services/admin-svc/tests/overview-honesty.test.ts:296-332`).
- The section carries `calculationVersion: "district-evidence-v1"`,
  `reasonCode: "evidence_model_not_configured"`, a remediation path
  (`/admin/district/settings`), and the approved **16-control district
  model** (`DISTRICT_CONTROLS`, `compliance.ts:58-75`): dpa-status,
  ferpa-agreement, coppa-consent, staff-access-reviews, sso-enforcement,
  mfa-adoption, dormant-accounts, data-residency, export-hygiene,
  iep-timeliness, required-notices, staff-training, policy-exceptions,
  retention-configured, roster-accuracy, consent-coverage — all currently
  listed under `missingEvidence`.
- `computeScore` (`compliance.ts:99-108`) is the shared weighted mean (met=1,
  partial=0.5, missing=0) and returns **null when nothing is measurable** —
  no evidence must never look like perfect failure or silent success.
  `effectiveStatus` (`compliance.ts:114`) demotes met-with-missing-evidence
  to `partial` — never silently green.
- On the dashboard, the compliance KPI's `value` is hardcoded null
  (`district-builders.ts:135-149`) and the zero-JS
  `AdminMethodologyDrawer.tsx` renders the truthful record: why no score
  exists yet, the control model with per-control evidence status, excluded
  controls with reasons, the calculation version, and the remediation link.
  School/SPED compositions carry `complianceDetail: null` — the drawer is
  district-only (`types.ts:251-256`, `page.tsx`).

## 8. Period behavior

- `AcademicPeriod = "7d" | "30d" | "90d" | "term" | "year"` with default
  `30d`. The three fixed windows resolve locally. **"term" and "year"
  resolve server-side against the tenant's REAL dated school-calendar terms**
  (`school_calendars` × `school_calendar_terms`, written by the pacing
  domain): the shared resolver (`services/admin-svc/src/lib/period-window.ts`)
  picks the MODAL current term across the tenant's calendars ("term") or the
  earliest term start of the current calendars' school year ("year"), capped
  at 366 days. Both overview endpoints report what they actually applied in
  `periodResolution` (`PeriodResolution` in `@aivo/admin-contracts`).
- **Honest non-resolution**: a tenant with no term calendar (or no term
  containing today) keeps the route's fixed fallback window and the response
  says why (`reasonCode: no_term_calendar | no_current_term |
  calendar_unreadable`). The toolbar renders that in words next to the
  period control — it never silently pretends a term. A resolved term/year
  renders its real date window as a read-back chip.
- `parseAcademicPeriod` (`dashboard.ts:113`) validates the `?period=` URL
  param server-side; bad input falls back to the default — the page never
  errors on a garbage param (`page.tsx`).
- `periodAware` is true only when the composition rendered at least one
  **trend** panel (`registry.ts:99`). The toolbar renders the period control
  (zero-state URL links `/admin?period=…`) only when `periodAware`; otherwise
  it shows a static "snapshot" chip (`AdminDashboardToolbar.tsx`). Today that
  means district and school dashboards get the control; the SPED composition
  (bars-only) does not — pinned by `registry.test.ts` "periodAware only when
  a trend panel rendered".
- Every KPI/panel carries an explicit period chip naming its real window
  ("Last 30 days", "Last 90 days", "Next 120 days", or "Snapshot") — no
  widget implies it reacts to a control it ignores. Calendar-resolved
  windows label their REAL day count ("Last {N} days") rather than a canned
  range (`windowLabel` in both builders).

## 9. Scope enforcement

Layered, session-derived, verified at every hop:

1. **Session-derived scope.** `resolveCustomerAdmin`
   (`apps/web/src/lib/admin-dashboard/scope.ts`) derives role + scope
   exclusively from the verified session. district_admin → organization
   scope; school_admin → school scope; sped_lead → caseload scope. The
   CAMPUS comes from the session's verified school claims (primary
   `schoolId` + durable `availableSchoolIds`) via the canonical
   `selectSchoolForScope` — `?school=` is a validated preference that fails
   closed on anything outside the assignment set, and legacy sessions
   without school claims fall back to the tenant id as an EXPLICIT alias
   the services map through `school_tenant_aliases`
   (docs/school-scope-canonicalization.md); tenantId and schoolId are never
   assumed equal. Non-customer roles get `null` and the page redirects; a
   customer session without a tenant claim renders `PermissionChangedState`
   with nothing fetched.
2. **Registry intent ∩ verified scope.** `sourcesForRoleAndScope`
   (`registry.ts:57-69`): scope-kind mismatch or missing tenant → **no
   sources** (never a downgraded set). Registry intent never grants access.
3. **Transport identity.** `readService` (`sources/server.ts:56`) derives the
   bearer token from the verified session (re-minted when expired) —
   request-supplied credentials are never forwarded.
4. **Backend namespace wall.** admin-svc splits platform and enterprise route
   groups with namespace preHandlers
   (`services/admin-svc/src/lib/namespace-guards.ts:53-72`):
   `requirePlatformActor` admits only platform roles;
   `requireEnterpriseActor` admits only org-admin roles. **PLATFORM_ADMIN is
   deliberately NOT admitted to the enterprise namespace** (redesign P0-4).
5. **Route-level scope.** The district overview admits
   DISTRICT_ADMIN/NONPROFIT_ADMIN/FOUNDATION_ADMIN only and requires
   `payload.tenantId === :districtId` (a tenant-to-tenant pin); every
   school-scoped admin-svc route authorizes the ORGANIZATION and the SCHOOL
   independently through the shared `requireSchoolScope` guard over
   `resolveSchoolAccessContext` in @aivo/db — the requested school must
   belong to the caller's tenant (schools.tenant_id / the
   school_tenant_aliases mapping), and school-scoped roles must hold an
   active durable assignment. The former `payload.tenantId === :schoolId`
   equality is gone (docs/school-scope-canonicalization.md). No
   cross-tenant path exists.
6. **identity-svc hooks.** `require-district-admin.ts` no longer admits
   PLATFORM_ADMIN and the former `?tenantId=` **query override is gone** —
   tenant scope comes exclusively from the verified token
   (`services/identity-svc/src/hooks/require-district-admin.ts:36-47`).
   `require-school-admin.ts` likewise dropped PLATFORM_ADMIN and the former
   `?schoolId=` any-school targeting; school-scoped roles are checked against
   the durable `school_admin_assignments` table
   (`require-school-admin.ts:33,76-107`).

**PLATFORM_ADMIN is an impersonation-only backend boundary.** A platform
operator reaches a customer console exclusively through the audited
impersonation workflow: identity-svc mints a token that carries the
**customer role being impersonated**, the customer tenant, and
`impersonatedBy` operator attribution — it passes the gates the same way the
customer's own staff does, and every sensitive-read audit row attributes the
operator (`actorId`) while recording the customer actor (`onBehalfOfId`)
(`district-overview.ts:145-174`;
`tests/district-overview-authz.test.ts:139-280` pins: direct PLATFORM_ADMIN
403 on any tenant, impersonation token 200 + audited attribution, expired
impersonation 401, impersonation-shaped token with a platform role still
403).

**SPED projection narrowing** happens server-side (P1-2,
`school-overview.ts:1008-1035`): for a SPED_LEAD token, exact class mastery
is dropped and the class list is narrowed to classes with IEP learners;
parent **email addresses** are dropped from consent records; roster/import
sections null out and report `permission_limited` — the data is never
serialized to the browser, not hidden with CSS. Pinned by
`overview-honesty.test.ts:153-258`.

## 10. Inherited-policy behavior

`ManagedByOrganizationNotice`
(`apps/web/src/components/admin/dashboard/ManagedByOrganizationNotice.tsx`)
is the contract for rendering an inherited, LOCKED policy: lock glyph,
"Managed by {organization}", the inherited value, policy version + source
timestamp (no timestamp renders when the policy source reported none — a
stale inherited policy must not appear current), where it is managed, and a
contact line. It renders **no editable controls**; a "request an exception"
affordance appears only when `exceptionRequestable` is true, which requires a
real workflow to exist — today it is always false, so no button renders
(`types.ts:214-227`).

The shell renders the section only when `vm.inheritedPolicies` is non-empty
(`AdminDashboardShell.tsx`), and **today every builder returns
`inheritedPolicies: []`** — deliberately. No org→school policy read model
exists yet, so no inherited-policy notice renders anywhere; the component
ships so the section lights up the day a real policy source does, without a
single fabricated lock in the meantime.

## 11. Accessible chart contract

`apps/web/src/components/admin/charts/AdminCharts.tsx` — server-rendered SVG,
no chart library, no hydration, no client bundle. Geometry is the shared pure
math in `@aivo/admin-contracts` (`chart-geometry.ts`: `linePath`, `areaPath`,
`bars`, `donutArcs`, `niceCeil`). Every chart:

- carries a stable id with `<title>`/`<desc>` referenced by
  `aria-labelledby` and `role="img"` (`AdminCharts.tsx:147-154`);
- shows visible axes and units, with exact values in the legend/labels;
- differentiates series by **dash pattern + marker shape** as well as color
  (`SERIES_STYLE`, `AdminCharts.tsx:28-32`: circle/solid, square/6-4 dash,
  triangle/2-4 dash) — color is never the only channel;
- renders unobserved points as **gaps**: a `null` value breaks the trend line
  into segments (`segmentsOf`, `AdminCharts.tsx:129-142`), never a zero;
- ships a "View as table" disclosure rendered from the **same data**
  (`ChartDataTable`, `AdminCharts.tsx:41-82`) — chart↔table parity by
  construction, zero JS; trend tables list gaps as the localized
  no-observation label, not 0;
- is RTL-safe: direction-neutral SVG core with logical-property chrome.

`AdminInsightPanel.tsx` wraps every chart with title/period/scope chips, a
methodology disclosure where the figure is derived, a one-sentence textual
insight, provenance, and a drill link; unreadable states render their
explanation block (values withheld, not zero) and empty renders supportive
copy.

## 12. Action-intent contract

`apps/web/src/components/admin/ui/AdminButton.tsx` — inert-by-construction:

- `AdminButton` takes a **discriminated union** of exactly three legal action
  shapes (`AdminButton.tsx:46-53`): `{ onClick }` (real client handler),
  `{ type: "submit" }` (real enclosing form), or `{ formAction }` (real
  server action). A handler-less `type="button"` is a **compile error** — a
  button that does nothing cannot be expressed.
- `AdminButtonLink` makes `href` **mandatory** (`AdminButton.tsx:74-78`) —
  navigation without a destination cannot be expressed, and navigation is
  never a `<button>`.
- `AdminInteractiveCard` vs `AdminStaticCard`
  (`apps/web/src/components/admin/ui/AdminInteractiveCard.tsx`): the
  interactive card is one whole-surface link with hover/focus affordance; the
  static card is flat, has **no** hover treatment, and cannot carry a link.
  They are different components with different chrome, so static and
  interactive can never look identical again. `AdminPrimaryKpiCard` picks one
  or the other based on whether the KPI has a real `href`.

The union is pinned by
`apps/web/src/components/admin/ui/__tests__/admin-button-union.test.tsx`,
where the `@ts-expect-error` lines ARE the test — if the union loosens, tsc
fails the file.

## 13. Test evidence

| Test file | What it pins |
|---|---|
| `services/admin-svc/tests/overview-honesty.test.ts` | End-to-end data truth against real Postgres: no lesson activity → `completionRate` null + `empty` source state, never 0% (P0-3); sessions with zero completions → a TRUE observed 0% while gap days stay null; SPED_LEAD projection drops class mastery, parent emails, imports, rostering — and the principal keeps them (P1-2); district compliance is `not_configured`/null-score independent of a seeded platform SOC-2 register (P0-1), 16-control model, `district-evidence-v1`; no snapshot rows → `hasTrend` false, empty trend, all days unobserved; observed rows → `sourceAsOf` is the last snapshot day, not request time |
| `services/admin-svc/tests/district-overview-authz.test.ts` | Tenant-ownership IDOR guard (own district 200, other district 403 `forbidden_cross_tenant`); missing token 401; direct PLATFORM_ADMIN token 403 on any tenant (P0-4); impersonation token (customer role + `impersonatedBy`) 200 **and** audited with operator attribution (actorId = operator, onBehalfOfId = customer); expired impersonation 401; impersonation-shaped token with platform role 403; sponsor-org admins admitted for their own tenant only |
| `apps/web/src/lib/admin-dashboard/__tests__/registry.test.ts` | Registry intent ∩ verified scope (mismatch → NO sources); SPED vocabulary cannot express principal sources; ≤6 KPIs enforced in the builder; failed read renders a state word, never a number; `permission_limited` silent in attention and no number; absent source → no widget; compliance KPI not_configured/null; empty-gated completion vs true observed 0%; derived seat utilization (methodology, warn threshold, not_configured without seat limit); attention severity ordering; SPED truncation truth (`totalInRead` unbounded, `aggregationPartial`); sponsor orgKind = terminology keys only; snapshot names unreadable sources; `periodAware` only with a trend panel; SPED readOnly + drill-down-only quick actions |
| `apps/web/src/components/admin/ui/__tests__/admin-button-union.test.tsx` | The AdminButton action union: three legal shapes accepted; handler-less button and href-less link are compile errors (`@ts-expect-error` as the test) |
| `packages/admin-contracts/src/dashboard.test.ts` | The shared contract helpers (states, `worstState`, `snapshotOf`, `pctOf`, `isCountable`, periods, severity sort) unit-tested once so the two admin surfaces cannot drift |
| `e2e/tests/ui/admin-dashboard.ui.spec.ts` | Playwright journeys: with admin-svc deliberately unconfigured, all three role dashboards still render (toolbar, snapshot chip, refresh) with state words and **zero** fabricated `0%`; three materially different compositions (district compliance drawer present, school empty-gated completion, SPED deadline-first with principal affordances ABSENT from content and chrome); skip-link keyboard access |
| `e2e/tests/ui/admin-dashboard-visual.ui.spec.ts` | Unmasked visual goldens of the dashboard content itself: 3 roles × 4 widths (1440/1100/800/390) + district RTL (Arabic), masking only nondeterministic timestamps (`[role=status]`, `[data-provenance]`); gated behind `E2E_VISUAL=1` |

## 14. Formerly-absent capabilities — now BACKED (Round 2)

Ground rule unchanged: a visible affordance must carry a real, authorized
outcome. Round 2 shipped real backings for the twelve capabilities that were
deliberately absent, so each now renders — from real data, with server
read-back, or states its honest degraded word:

| Capability | Real backing |
|---|---|
| Resolve roster conflict | assign-to-class on the classroom detail (`SchoolClassroomDetail` → `POST /admin/schools/:id/classrooms/:cid/roster`, audited `classroom_roster_changed` now stamped with the school tenant; roster re-read after the write) |
| Escalate IEP deadline | `POST /admin/schools/:id/iep/:learnerId/escalate` (admin-svc verifies the finalised IEP + review date, fans out deduped `notification_tasks` rows to active school admins, hash-chained audit `iep_deadline_escalated`); button on the SPED reviews table |
| Rebalance caseload | `POST /api/access/caseload/:id/reassign` (family-svc, atomic end+create under `uniq_caseload_active`, REQUIRED reason, `CASELOAD_REASSIGNED` audit); school_admin-only control in the caseload drilldown (family-svc refuses sped_lead) |
| Resend consent request | `POST /admin/schools/:id/consent/:learnerId/resend` (verifies the gap is still real, 24h rate limit READ FROM THE AUDIT TRAIL, comms-svc in-app + push delivery, honest 502/503 when comms can't deliver); per-learner buttons on the consent-gap panel |
| Approve policy exception | `baseline_policy_exceptions` table (migration 0195) + assessment-svc lifecycle: request (must point at a REAL locked row), approve (DISTRICT_ADMIN + step-up `config:update`, applies the waiver in the same transaction, waiver reason carries the exception id), deny (reason recorded); district queue on the baseline-policies page |
| Notifications bell | the existing durable task-center (`notification_tasks` + comms-svc `GET /api/comms/tasks` / `POST /:id/read`) — new producers: learner-import completion, staff-import completion, IEP escalations, exception requests/decisions; bell in the topbar with server unread counts |
| Learner/staff search | palette search: district via the real paginated `/api/district/learners|staff?search=` reads; school roles filter the real `/api/school/learners` + `/api/school/teachers` directories; SPED = learners only (no StaffRead) |
| Scope switcher | `GET /api/auth/memberships` + `POST /api/auth/switch-workspace` (server-side re-authorization + session re-mint); renders only when the account truly has ≥2 workspaces |
| Inherited policy locks | `GET /api/assessments/baseline-policy-locks` — tenant aggregate over STAMPED enforcement rows (`waiver_allowed = false`, org sources, active sets) with a bounded rows listing; locks card on the SPED workspace feeds the exception-request flow |
| School/SPED audited activity feed | school-tenant slice of `admin_audit_log` in the overview read model (SPED leads see own actions only); the classroom/import/notification writers now stamp `tenantId` so their events appear |
| "Consent gaps" KPI | unbounded COUNT of finalised-IEP learners with no active consent + bounded `consentGapPreview` (explicitly truncated) powering the resend action |
| Term/school-year periods | calendar-resolved windows with honest non-resolution (§8) |

Round 3 closed the two remaining gaps:

- **Therapist directory at school scope** now exists — identity-svc
  `GET /api/school/therapists` (StaffRead-gated, tenant-scoped, deactivated
  rows carry their `deactivatedAt`). The rebalance picker reads it live, so
  every active tenant therapist is a valid target — and family-svc's
  reassign route now REFUSES any target that is not an active tenant
  therapist (422), so the directory and the mutation enforce the same set.
- **In-tenant campus switcher** is live — the web session now carries the
  identity token's `schoolId` + `availableSchoolIds` claims (minted from
  durable `school_admin_assignments`), identity-svc
  `GET /api/school/assignments` returns the caller's own assignment set
  with real school names, and `SchoolCampusScope` feeds the (previously
  dormant) `ScopeSwitcher` on the campus-scoped school surfaces. The
  `?school=` URL param is honored only when the VERIFIED session's set
  contains it, and identity-svc re-verifies every override through
  `hasSchoolAssignment` — the URL is a preference, never an authority.
  It renders only for admins with ≥2 real assignments.

Still true by design: separate B2B_SCHOOL tenants have no parent-district
link anywhere in the schema, so "inherited" policy locks are the
same-tenant stamped-requirement truth, never a cross-tenant fiction; and
the campus switcher scopes the school DIRECTORY surfaces (identity-backed),
while tenant-level aggregates (the dashboard read models) remain honestly
tenant-wide.
