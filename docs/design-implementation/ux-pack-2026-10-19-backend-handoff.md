# UX pack 2026-10-19 — backend and integration handoff

Source: *AIVO — Marketing and Admin UX Review + Incremental Fix Prompts* (2026-10-19).
Split: this change covers the **backend, contracts and integration** behind prompts UX-0, M-2, A-1 and A-2. The **frontend** (rendering, copy, layout, responsive behavior, chart drawing) is owned separately. Everything below names the contract the frontend consumes. Where the frontend still needs to act, the item is marked **FE**.

Evidence level: every result here comes from source plus automated unit and route tests. **Nothing was verified on staging, on devices or in an authenticated runtime.** Each Q-1 check this work touches stays **NOT RUN** until it is run against the deployed build (see §6).

---

## 1. Delta register (items this change touched)

| Item | Finding (source-verified) | Disposition | Backend/integration change | FE follow-up |
|---|---|---|---|---|
| UX-06 | A trend could drop an isolated observation (index 1 of 32) | Residual defect (rendering) | `markerIndices` / `observedSegments` keep every isolated point and both ends of each segment. The `TREND_CASES` fixture `sparse-isolated-index-1` pins it. | **FE**: render markers from `markerIndices`, in both chart kits |
| UX-04/05 | Chart text scales with the SVG; bar labels truncate | Residual defect (rendering) | `tickIndices`, `categoryPresentation` (donut/bars/ranked list) and `formatAxisTicks` (compact only when long) | **FE**: container-aware geometry and HTML labels; ranked list for long or many categories |
| UX-07 | Chart, total and queue numbers pinned to en-US | Residual defect | Shared `formatMetric(value, format, locale)`. Every panel carries `format`; customer KPIs and numeric queue cells carry raw `metric` values. | **FE**: format with the active locale (customer) or `PLATFORM_FORMAT_LOCALE` (control plane) |
| A-2 data | Coupon redemptions series from billing-svc was **sparse**, so the finance trend compressed its x-axis | Residual defect (backend) | billing-svc returns a dense, UTC-keyed 30-day window. Builders enforce dense, aligned, finite series and otherwise withhold the panel (`state: unavailable`, `reasonCode: "invalid_series"`). | **FE**: show the unavailable state for `invalid_series` |
| UX-08 / A-1 | Queue rows had no record actions | Residual defect | `QueueView.identityColumn` plus per-row record link (platform `row.record`, customer `row.href` + `row.actionLabel`), only where an authorized record view exists | **FE**: render a named link in the identity cell (not a whole-row click) |
| A-1 scope | Customer dashboard links dropped `?school=` (a multi-campus admin landed on their primary campus) | Residual defect | One decorator adds `?school=` to every `/admin/school/**` link when the campus was explicitly selected | none |
| A-1 return | No return context from a record | New improvement | Record links and attention items carry `?from=` (dashboard URL at the same period and campus). `readReturnParam`/`safeReturnPath` validate it. Grids keep it. | **FE**: "Back to dashboard" link on destinations using the validated value |
| M-2 intake | Receipt had no explicit state or next step; a rate-limit store outage produced a bare 500; upstream field errors became a generic failure | Residual defect | Receipt adds `status: "received"`, `appointment: null` and a typed `nextStep`. Limiter outage → 503 `COMMS_UNREACHABLE` / `reason: "protection_unavailable"`. Upstream schema 400 → `VALIDATION` with the form field. | **FE**: render `nextStep`; never "booked" |
| M-2 pricing | Decision fields inconsistent (`weeklyMinutes: null` read as "more time"); annual could show while checkout charges monthly | Residual defect | `FamilyPlanVM.decision` (see §3.4). Annual gated on `SIGNUP_CHECKOUT_INTERVALS`, currently `["monthly"]`. | **FE**: comparison table from `decision`; mobile disclosure |
| M-2 handoff | **Clerk sign-up dropped the plan** at `/welcome` (Continue → `/parent/home`) | Residual defect | Validated plan continues to `/onboarding/learner/new?plan=…`, also stored in sessionStorage. An unknown slug gets no "saved" banner. | none |
| M-2 handoff | Web checkout fallback ignored the plan step's return URLs, so a new parent landed on billing after Stripe | Residual defect | Same-origin `/onboarding/` and `/parent/` return URLs honored; anything else keeps the defaults | none |
| M-2 handoff | Plan step rendered served prices without the canonical cross-check | Residual defect | `fetchSignupPlans().consistency` returns `live`, `catalog_fallback` or `catalog_mismatch` | **FE**: withhold paid figures on `catalog_mismatch` |
| UX-0 / Q01 | No way to read effective flags; platform-admin had no runtime SHA | Blocked verification → unblocked | web `/api/release.flags` (marketing values + source, enterprise digest). Platform-admin `/api/health.sha`. | none (QA uses these) |

## 2. Map of dashboard queue actions to owning routes

| Surface / role | Queue | Row destination | Authorization at the destination |
|---|---|---|---|
| Platform · support, care | Case queue | `/platform/support?record=<caseId>&from=/platform?period=…` opens the case drawer | `requireConsole("support")` + admin-svc `requireSupportAgent` + tenant scope on the case read |
| Platform · devops, engineering | Job queue | **none**: the jobs console has no per-job record view. The console link (`?tab=Failed`) is the destination. | n/a |
| Platform · finance | Past-due accounts | **none**: no billing account record view | n/a |
| Platform · marketing | Content review | **none**: no content record view | n/a |
| Platform · security | Incident queue | **none**: no incident record view | n/a |
| Platform · sales | Pilot pipeline | not rendered: sales cannot see the pilots console, so the source is never fetched (RBAC wins) | n/a |
| Customer · district_admin | Schools requiring attention | `/admin/district/schools/<schoolId>` | tenant-scoped `GET /api/district/schools/:id` |
| Customer · school_admin | Learners & classes | `/learners/<learnerId>/iep` (IEP obligations), `/admin/school/classes/<classId>` | the learner IEP workspace admits school_admin and sped_lead (`app/(iep-workspace)`); iep-svc re-authorizes every read on the learner relationship; class detail is campus-scoped |
| Customer · sped_lead | SPED priorities | `/learners/<learnerId>/iep` | same as above |

Record ids are shape-checked (`isSafeRecordId`). A crafted id yields a row **without** a link, never a guessed URL. A visible link is never the permission check; every destination re-authorizes.

## 3. Contract reference

### 3.1 `@aivo/admin-contracts` (new subpaths; all but `chart-cases` are also re-exported from the root, so test fixtures never ride a production import)
- `metric-format`: `formatMetric`, `formatMetricOr`, `formatAxisTicks`, `resolveFormatLocale`, `METRIC_FORMATS`. Percent values are **points** (87 → "87%"). Null, undefined, NaN and ±∞ format to `null`, never "0".
- `chart-series`: `observedSegments`, `isolatedIndices`, `markerIndices(values, max)`, `tickIndices(count, max)`, `validateTrendSeries`, `validateCategoryData`, `categoryPresentation`, `INVALID_SERIES_REASON`.
- `chart-cases`: `TREND_CASES` and `CATEGORY_CASES`, synthetic fixtures for the rendering regression suites. Each case states the presentation it requires; `mustMark` lists the points that must carry markers.
- `record-links`: `RECORD_PARAM` (`record`), `RETURN_PARAM` (`from`), `recordHref`, `readRecordParam`, `safeReturnPath`, `readReturnParam`, `withParams`, `preserveNavParams`.

### 3.2 Platform-admin view model (`apps/platform-admin/src/lib/dashboard/types.ts`)
- `PanelBase.format: MetricFormat`, `PanelBase.reasonCode?`
- `QueueView.identityColumn`, `QueueRow.record?: { href, label }` (label is the named action, e.g. "Open case")
- `PLATFORM_FORMAT_LOCALE = "en-US"` (`lib/dashboard/provenance.ts`)
- The support console accepts `?record=` and clears it on close. `AdminDataGrid` preserves `?from=`.

### 3.3 Customer-admin view model (`apps/web/src/lib/admin-dashboard/types.ts`)
- `PanelBase.format`, `PanelBase.reasonCode?`, `KpiView.metric?`, `QueueCellView.metric?` (`MetricValue = { value, format }`)
- `QueueView.identityColumn`, `QueueRowView.href?`, `QueueRowView.actionLabel?` (i18n key `admin.dashboard.queue.action.open`, in all 10 locales)
- `lib/admin-dashboard/navigation.ts`: `CUSTOMER_RETURN_PREFIXES`, `dashboardReturnPath`, `scopedHref`. Destinations validate `from` with `readReturnParam(searchParams, CUSTOMER_RETURN_PREFIXES)`.

### 3.4 Marketing and handoff (`apps/web`)
- `FamilyPlanVM.decision: PlanDecisionVM` (`lib/marketing/plan-decision.ts`) has these fields: `charge` (kind, amount, interval, perLearner, trial, annualAmountCents), `start` (`free_activation` | `checkout`), `instruction` (`weekly_cap` | `unlimited`), `subjects`, `tutors`, `collaboration` (null = undefined by the catalog, **never** "unlimited"), `restrictions[]`.
- `SIGNUP_CHECKOUT_INTERVALS` (`lib/api/signupPlan.ts`). Add `"annual"` only in the same change that carries the interval through signup → checkout.
- `fetchSignupPlans()` returns `{ plans, live, consistency }`.
- `/api/marketing/enquiry` success `data`: `{ success, reference, duplicate, status: "received", appointment: null, nextStep: { code, replyWithinBusinessDays } }`. `ENQUIRY_REPLY_WITHIN_BUSINESS_DAYS` lives in `enquiry-contract.ts`.

### 3.5 Release identity
- `GET /api/release` (web) returns `{ sha, builtAt, time, flags: { marketing: { source, values }, enterprise: { digest, count } } }`. `verify-release-identity.sh` still reads `.sha`.
- `GET /api/health` (platform-admin) returns `{ status, app, marker, sha }`. `sha` is null when the image was built without a commit.

## 4. Frontend work this handoff depends on (FE)

1. **Charts (A-2)**: in both kits, draw markers from `markerIndices` and break lines with `observedSegments`. Thin x labels with `tickIndices`. Format axes, legends, totals and tables with `formatMetric` and the panel `format`. Choose ranked list or bars with `categoryPresentation`. Add rendering tests over `TREND_CASES` and `CATEGORY_CASES` at narrow and wide card widths.
2. **Queues (A-1)**: `RoleWorkQueue` and `AdminRoleWorkQueue` should render the record link in `identityColumn`, with `record.label` / `actionLabel` as the accessible name. Keep the console link. Use a row-summary layout at narrow widths.
3. **Copy (UX-09)**: replace "Limited by backend policy for your role." (`RoleWorkQueue.tsx`) with role-oriented copy. No access-request workflow exists, so offer none.
4. **Back links**: on the support console, district school detail, school learner and class pages, render "Back to dashboard" from the validated `from`.
5. **Intake (M-2)**: render `nextStep` and keep "received", never "booked". Show the email fallback on `NETWORK` as well. Treat a 2xx with `reference: null` as the honeypot case. Re-label "Book a discovery call" (meta title and CTAs in `GtmSubPage`, `FinalCtaSection`, `HeaderCtas`, `MobileNavDrawer`, `FreeVsPaid`): no booking workflow exists.
6. **Pricing (M-2)**: build the comparison from `decision`. Remove `marketing.familyPricing.catalogNote` ("…checkout is correct"): the view model already degrades on disagreement. Make the welcome banner `auth.bootstrap.planPreserved` read correctly for Free ("Checkout comes after…" is wrong for a free plan). In `PlanStep`, replace the `trialDays ?? 30` and `weeklyInstructionMinutes ?? 60` fallbacks with catalog values, and render `catalog_mismatch` with paid figures withheld.

## 5. Residual findings outside this change

- The jobs, billing, content and security-incident consoles have **no per-record view**, so their queue rows cannot link to a record. Adding one is console feature work.
- `apps/help-center/src/content/registry.ts` hardcodes plan prices.
- `BUILD_TIME` is never injected, so `/api/release.builtAt` is always null.
- `e2e/global-setup.ts` records the workflow SHA, not the candidate SHA; journey evidence should use `candidate.candidateSha`.

Fixed in follow-up commits on this branch (no frontend action needed):
- **SPED workspace → learner IEP**: the learner IEP workspace (`/learners/:id/iep/**`) moved into its own `(iep-workspace)` route group, whose gate also admits `sped_lead` and `school_admin` (same URLs; the rest of `(staff)` is unchanged). Dashboard IEP-review rows now open it.
- **billing-svc return URLs**: every checkout and portal session resolves caller URLs through `services/billing-svc/src/lib/return-urls.ts` (first-party origins only, https in staging/production, else the configured default). The web portal fallback validates its return URL too.
- **MARKETING_FLAGS**: declared in `aivo-web-flags` (base = `FLAG_DEFAULTS`) and explicitly in the staging and production overlays; `marketing-flags-deploy.test.ts` fails CI on a missing, incomplete or invalid declaration. Values are unchanged; a flip still needs its owner, and legal sign-off where required.

## 6. Verification

Automated (this change):
- admin-contracts: 164 tests.
- platform-admin: full suite (68 files), typecheck including tests, eslint.
- web: admin-dashboard, components/admin, marketing, pricing, intake, auth/welcome, checkout, signup-plan and release suites, plus a full-suite run.
- i18n audit: 0 findings.
- billing-svc: series unit test.
- Repository release gate (`pnpm release:gate`): 61 of 62 gates pass. The one failure, `audit:network-policy-render`, is environmental: `helm` and `kustomize` are not installed in the container where this ran, and this change touches no infra rendering.

Q-1 register entries this change touches. All remain **NOT RUN** on staging:

| Check | Status | What is still needed |
|---|---|---|
| Q01 | NOT RUN | Read `/api/release` (web) and `/api/health` (admin) on staging and record the SHA, marketing flag source and enterprise digest |
| Q02/Q04 | NOT RUN | Clerk-mode sign-up with `?plan=pro` → welcome → learner setup → plan step preselected → checkout return to onboarding |
| Q07 | NOT RUN | Discovery submit, duplicate, conflict, limiter outage and upstream validation against staging comms-svc |
| Q08/Q09 | NOT RUN | Support or care queue row → case drawer → back. District, school and SPED rows → record → back, including a multi-campus `?school=` selection |
| Q10/Q12/Q13 | NOT RUN | Panels rendering `invalid_series` as unavailable; sparse fixtures visible; locale formatting (depends on FE item 1) |
