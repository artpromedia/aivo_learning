# Platform dashboard, analytics, and report completeness audit

Repository: artpromedia/AIVO-LEARNING-ENTERPRISE-READY  
Pinned SHA: `0d620ed2113c6ceb23440757a7a759c1f07dd343`  
Scope: operator overview dashboards, charts, operational health, governance exports, and their owning API/DB contracts. Customer school/district analytics are identified separately. This is source analysis plus a bounded execution of exact adapter/helper code. No signed-in staging UI, live DB, background worker, billing provider, or object-store journey was executed.

Current pinned evidence is under `platform-admin-audit/dashboard-source/`. Related current-pin source from the baseline audit remains under `baseline-profile-audit/progress-src/`. The probe and results are `dashboard_boundary_probe.cjs` and `dashboard_boundary_probe_results.json`.

## Decision

The operator app has substantial real dashboard, role, state, chart, provenance, and export infrastructure. It is not safe to declare these flows complete from route presence or synthetic view-model tests. Confirmed cross-layer defects cause real tenant/learner lists to appear empty, unavailable revenue to become zero, export filters to be ignored, and advertised export workflows to terminate without an implementation.

## Flow map

| Surface | Owning read/write | Actual implementation | Bounded conclusion |
|---|---|---|---|
| /platform role overview | buildDashboard → registry → per-source server readers | Role-specific allowed sources fetched in parallel; explicit per-source states and provenance | Real architecture, with adapter/metric defects below |
| Growth chart | admin-svc /platform/usage-trends | SQL grouped users/learners createdAt; dense UTC daily series | Real data; 24h label/window mismatch |
| Tenant/learner dashboard signals | admin-svc keyset collection APIs | Real scoped/platform rows, total and cursors | Adapter rejects the real envelope; summaries are also page-based |
| Finance MRR/queue | admin-svc /billing/accounts | Real subscription/account rows | Requested MRR/seats absent; adapter invents zero |
| Seat dashboard | admin-svc /seats | Real released-aware learner counts and caps, limited to 1,000 organizations | Mixed known/unknown-cap denominator and bounded-population issue |
| System health | admin-svc /platform/system-health | Five DB aggregate-read outcomes and query durations | Real read health; not full service uptime/probe health |
| /platform/exports | governance export jobs, worker and storage | Durable queue, field policy, audit, step-up, expiring artifact | Filters ignored; several advertised datasets lack a generator; review workflow incomplete |
| reports-svc operational catalog | scope-filtered reports, real service source in production | Durable run/lineage/artifact/checksum mechanism | Positive separate path; does not repair governance export or customer school-report defects |

## Findings

### DA-01 — P1: actual tenant/learner responses become a successful empty dashboard source

Exact evidence:
- `services/admin-svc/src/routes/platform.ts:210-299`: keysetEnvelope returns `rows`, total/cursors, with default page size 50.
- Same file `:1015-1052` and `:2014-2037`: learner and tenant endpoints call keysetEnvelope, transform `env.rows`, and return the envelope.
- `apps/platform-admin/src/lib/platform-api/server.ts:42-46,517,530-544,1281-1288,1353-1360`: array adapters look for tenants/learners, items, or data; they do not accept rows.
- `lib/dashboard/registry.ts:935-1008,1274-1277,1403-1407`: these results drive tenant counts, trials/new organizations, and learner-review counts.

Executing the exact pinned adapter/helper source with a nonempty real owning-route envelope produced zero adapted tenants and zero adapted learners. readSource then marks an empty array as an honest empty source, hiding the contract mismatch. This is not a live deployment claim; it is an executed API-boundary reproduction.

Repair: share a typed validated envelope with collection readers. Reject an invalid shape as unavailable/contract_mismatch, not empty. Keep legitimate zero rows distinct. Use the real route envelope in integration tests; a fake `{tenants:[...]}` response cannot validate this boundary.

### DA-02 — P1: fixing rows alone still leaves global dashboard counts limited to a first page

Evidence: `platform.ts:216,267-299,2014-2037`; `server.ts:1281-1288`; `registry.ts:125-140,935-1008`.

The overview requests /tenants without a cursor/size and then counts/filter rows locally. The API defaults to 50 rows, even though it also computes a real total. The source adapter discards total/cursors/partial coverage. Sales active/trial/new-organization counts and stalling detection would therefore cover the alphabetically first page after DA-01 is fixed. Counts are not labeled “in this page” or bounded. The seat API separately caps its global SQL at 1,000 tenants (`platform.ts:2194-2208`) and returns totals over that limited list, so missing over-cap organizations can be overlooked at scale.

Repair: provide aggregate endpoints with the exact role/filter/window semantics, or safely page through a documented bound and expose partial/truncation metadata. Do not count the first page as a platform total. Keep preview/queue limits independent from metric denominators. Test >50 tenants, a trial/over-cap tenant beyond the first page, and >1,000 seat-bearing organizations.

### DA-03 — P1: MRR and account seats are silently zero because the backend does not return those fields

Evidence:
- `services/admin-svc/src/routes/platform.ts:2288-2360`: account projection includes subscription IDs, tenant, plan/status, dates, trials/provider/payment details, but no mrr or seats.
- `apps/platform-admin/src/lib/platform-api/server.ts:557-564`: `mrr: num(r.mrr)`, `seats: num(r.seats)`; num defaults missing fields to zero (`:48`).
- `lib/dashboard/registry.ts:412-422,798-886`: MRR is the sum of adapted mrr and is shown in super/finance KPI and past-due rows.

The boundary probe using the actual account response shape returned mrr=0 and seats=0 despite neither being supplied. No pricing or billing amount was queried to derive them. These are invented zero measurements, not actual zero recurring revenue. The existing trial/provider state can remain useful.

Repair: define MRR from the owning billing data, including currency, billing interval, quantity, lifecycle, trial/cancellation treatment, discounts/credits, and asOf; return typed unavailable when the basis is missing. Do not infer price from a plan label. Carry contract-defined seats from their owning model or remove that field from this source. Reconcile KPI, billing console, queues, and downloads to the same definition/version.

### DA-04 — P2: aggregate seat utilization mixes different populations

Evidence: `lib/dashboard/registry.ts:382-409`; `platform.ts:2209-2248`.

The numerator sums used seats from every row. The denominator sums known seatLimit values, treating unknown/unlimited caps as zero. With one capped tenant at 50/100 and an uncapped tenant using 100, the formula yields 150/100=150%, despite the capped population being at 50% and the other capacity not being measurable. The code correctly returns unavailable when all capacity is unknown; it does not handle mixed populations.

Repair: compute a matched numerator/denominator over known comparable caps and separately disclose excluded/uncapped/unknown usage, or make the aggregate unavailable when it cannot support the stated meaning. Preserve real per-tenant limit enforcement; do not manufacture a cap. Test finite+unlimited+zero+unknown caps and separate “over cap” state from a misleading global percentage.

### DA-05 — P1: governance export filters are collected and stored but never applied

Evidence:
- `apps/platform-admin/src/components/export/ExportWizard.tsx:117-125,145-159,265-278`: filters are accepted and passed to estimate/create.
- `services/data-governance-svc/src/routes/export-jobs.ts:292-297,300-320,701-704,723-735,873-879`: estimates and generation apply only spec.where(tenantId). The filters string is persisted but not parsed or used in either query.

A requested filter can therefore produce an unfiltered platform-wide export. The broad platform role is authorized for the dataset, so this audit does not claim a cross-role privilege escalation from the filter bug. It is still a serious scope/purpose mismatch: the estimate, confirmation and bytes do not obey the operator's requested slice.

Repair: replace free-form unimplemented text with a dataset-specific validated filter schema; compile one canonical predicate for estimate, review threshold, generation, preview and audit. Reject unsupported filters. Include canonical filters and source watermark in the artifact/manifest. Test contradictory filters returning zero, date boundaries, selected tenant/status/cohort, and agreement between estimate and generated result under a frozen snapshot.

### DA-06 — P1: several advertised platform export datasets have no generator

Evidence: `apps/platform-admin/src/app/platform/exports/ExportsClient.tsx:40-83`; `services/data-governance-svc/src/routes/export-jobs.ts:184-191,259-287,294-295,307-309,879-884`; `ExportWizard.tsx:109-112`.

The platform wizard defines fields for platform.learners, platform.financial, and platform.compliance and includes datasets allowed by EXPORT_POLICIES/mayExport. The server explicitly documents and implements no honest source for those datasets. Estimate returns generator_unavailable; the wizard permits continuing after estimate failure, and generation subsequently fails with that class.

These are honest refusals, not fake-success exports, but the advertised end-to-end capability is unfinished.

Repair: implement authorized cross-service projections/generators for every advertised dataset using source-owned contracts, or expose a typed capability-disabled state with a precise reason before the operator enters a futile request. The user's full-completion requirement calls for implementing the generators; do not weaken policy or fabricate fields. Test every dataset/role through estimate → request → durable artifact → authorized download.

### DA-07 — P1: held-for-review exports have no implemented review/release path in the inspected flow

Evidence: `export-jobs.ts:706-735,892-935`; `services/data-governance-svc/src/services/export-job-store.ts:167-175`; `apps/platform-admin/src/components/export/ExportJobCard.tsx:95-142`; `services/data-governance-svc/src/__tests__/export-jobs.test.ts:420-436`.

Over-threshold jobs are stored awaiting_review. The worker claims queued only. Existing routes can cancel queued/generating or retry failed; they cannot approve/reject/release/cancel a held job. The card renders awaiting-review status without an approval action, reviewer destination, or cancellation. The inspected test only proves the hold and no generation. A current default-branch search for awaiting_review/export found no other export release implementation.

Repair: implement a separately authorized, audited review queue with approve/reject/request-changes/cancel and clear ownership/reason/expiry. Bind approval to the same dataset/fields/filters/scope/row estimate/snapshot and fresh required verification. A change invalidates approval. Use optimistic concurrency and a single transition to queued. Preserve the review threshold; do not bypass it to clear the backlog.

### DA-08 — P2: delayed export job states and action failures are not surfaced reliably

Evidence: `ExportsClient.tsx:86-101,149-163,185-189`; `services/data-governance-svc/src/services/export-worker.ts:1-83`.

The client loads on mount and immediately after mutations, but has no active-job polling/subscription. The backend worker claims and renders asynchronously. A list reload before completion can leave a queued/generating card unchanged until manual page navigation/reload or another action. SectionState registers retry for degraded sections; it is not a background-job subscription. The queue also ignores nextCursor/hasMore list metadata.

Download-sign, cancel, and retry error results are discarded; only a successful download URL triggers navigation, followed by reloading. An operator can click a refused operation and receive no action-specific explanation. There is no per-job pending state preventing repeated clicks.

Repair: poll/SSE active jobs with bounded backoff, cancellation, tab-visibility handling, terminal stop, and reload/resume by job ID. Render typed per-action errors and retained pending state; handle download popup/navigation failure. Add pagination/filter controls for the real cursor list. Test a deliberately slow worker, failure, stale list, refused sign/cancel/retry, expired artifact, and page reload.

### DA-09 — P2: “service health” and “uptime” are DB read health, not the operational quantities named

Evidence: `services/admin-svc/src/routes/platform.ts:520-669`; `server.ts:267-283`; `registry.ts:362-377`; `apps/platform-admin/src/app/platform/system-health/page.tsx:10-29,50-90`.

The backend system-health handler tests five DB aggregate reads: tenants, users, learners, lesson_runs, ai_usage. Its services array names those sources and reports query elapsed times. It does not probe identity/tutor/AI/learning queues/network dependencies or compute uptime. The overview calls the result servicesHealthy; the detailed page labels latency and uptime, while uptime is merely the string Operational/Unavailable.

The numbers are real query outcomes, not fabricated probes. They are useful as dashboard-source health but insufficient evidence of application/service health. A tutor/model service can be down while all five DB reads succeed.

Repair: label this source as aggregate/read-model health. Add real service readiness/probe/SLO/queue/outbox and dependency freshness/error/latency sources with observedAt and source-specific unknown/degraded states. Separate probe RTT, DB query latency, model latency, error rate and measured uptime. Link each health signal to the right diagnostic/runbook; do not invent healthy states for unprobed services.

### DA-10 — P2: the 24h filter selects the current UTC calendar day

Evidence: `lib/dashboard/types.ts:19-22`; `lib/dashboard/build-dashboard.ts:28-31`; `services/admin-svc/src/lib/usage-trends.ts:36-40`; `platform.ts:672-708`.

24h becomes days=1; trendWindowStart starts at today's UTC midnight. At 12:00 UTC, the exact helper probe yields only 12 hours, omitting the preceding noon-to-midnight interval. At 01:00 it represents one hour. It is a daily “today so far” series, not a rolling 24-hour series.

Repair: label it Today (UTC) and clearly identify the partial bucket, or implement a true trailing 24-hour window with appropriate hourly buckets/from-to semantics. Apply the same definition to chart, insight, export and drilldown; test midnight, noon, DST/time-zone presentation, and a source event just before the left edge.

### DA-11 — P2: chart drilldowns do not carry the chart's analysis context

Evidence: `registry.ts:426-449,898-913,1047-1055`; contrast support record links `:1336-1339`.

The growth panel always links to /platform/learners without from/to, selected period, series or a new-record filter. The chart combines new users and new learners, but the sole destination is a learner list. New-organizations and coupon chart drills likewise open general consoles. Support record drilldown correctly preserves returnTo/period, showing that context-aware navigation already exists for another path.

These are functioning links, not dead CTAs. They cannot substantiate/reconcile the specific plotted slice. Do not claim that clicking a chart verifies its underlying records.

Repair: give each series/category a documented drill contract carrying immutable from/to, relevant tenant/cohort/status/series filters and safe return context. Use only supported filters, validate permissions again on the destination, and show when a metric has no row-level drill. Test chart total equals the filtered evidence count under one frozen snapshot.

## Positive evidence and limits

- The overview is genuinely role-aware. sourcesForRole intersects role intent with canSee, and buildDashboard fetches only allowed source keys; forbidden data is not intentionally fetched then hidden.
- Source failure handling is substantially implemented: permission_limited, not_configured, unavailable, partial, empty, readAt/sourceAsOf and per-widget attention. Production fixture substitution is explicitly disabled. The defects above are boundary/metric holes inside that design, not a claim that the whole dashboard is mock data.
- The period control is shown only for roles with a real trend source. Fixed-24h cost and snapshot widgets label their own windows rather than pretending every card follows the selector.
- Charts expose explicit units, accessible table alternatives, category/series validation, missing/empty states, and full provenance. No visual browser certification was performed.
- Usage trends query real createdAt data; billing account lifecycle rows and seat-use counts come from actual source tables; email summaries use whole-outbox counts rather than first-page rows.
- Governance export jobs have real durable DB queue/claiming, field allow/removal policy, step-up for sensitive datasets, reason/reference capture, audit/receipts, checksums, expiry and signed downloads. The missing generators and lifecycle/filter gaps are explicit, bounded findings.
- The separate reports-svc operational catalog has real production service reads, scope/tenant checks, run persistence, lineage and checksum-verified artifacts. It is distinct from governance data exports and from the synthetic customer school-report implementation.
- Prior baseline audit PR-01 (admin-svc synthetic school reports/CSV disclosure loss) and PR-08 (legacy district cohort/metric definitions) remain relevant to customer analytics, but are not relabeled as operator-page defects here. The operator/customer route boundary is real and must remain enforced.

## Executed probe and inspected tests

The probe executes transpiled exact pinned adapter/helper source, using owning-route response envelopes without making network calls:

| Probe | Result |
|---|---|
| One tenant row in real rows/total/cursor envelope | 0 adapted tenant rows |
| One learner row in real rows/total/cursor envelope | 0 adapted learner rows |
| Actual billing account shape without mrr/seats | mrr=0, seats=0 |
| 24h selection at 2026-11-09 12:00 UTC | starts 00:00 UTC; 12 hours represented |

Registry/render tests use already adapted SourceBag fixtures. They exercise view-model and rendering behavior well but do not validate the actual owning-route envelopes. Export-jobs tests verify queue/storage/scope/hold behaviors; inspected hold tests stop at awaiting_review. Those existing suites were inspected, not re-run here. The isolated probe passed as a reproduction of the defects, not as a production release gate.

## Coordinated repair requirements

Frontend: use validated envelopes and source-owned aggregate contracts; keep missing data unavailable rather than zero; show bounded coverage, accurate units/windows and complete chart-to-record filters. Finish export capability selection, typed filter controls, review UI, per-action errors, pending/polling/pagination and recovery. Preserve current role-specific visibility and accessible chart tables.

Backend: supply authoritative counts/MRR/capacity/health metrics with explicit versioned definitions, matched denominators, from/to/asOf/watermarks and partial-read state. Implement all advertised export generators; one validated filter predicate must drive estimate, review threshold, snapshot and bytes. Complete review transitions with current authorization and optimistic concurrency. Generate artifacts from a recorded snapshot and include dataset/fields/canonical filters/policy/schema/source versions and checksum.

Integration: use actual current route envelopes rather than alternative fixture shapes. Reconcile each KPI/chart/drill/export against seeded discriminating DB facts. Include >50 organizations, >1,000 seat rows, missing revenue basis, finite+unlimited capacity, slow/failed export worker, filters returning zero, held review approval/rejection, permission changes, unavailable sources and all period boundaries. Confirm no source outage, invalid payload or unsupported dataset becomes a real zero/all-clear. Capture exact final SHA, role/route, query/filter/window, source watermark and artifact evidence; leave live-environment checks explicitly unverified until executed.

