# Platform Admin Dashboard — Metrics & Charts

How the `/platform` operational command center computes its KPIs and charts, where
each number comes from, and how the visuals are built. The dashboard is a pure
**server component** — every chart is server-rendered SVG, so there is no charting
library in the client bundle and no hydration cost.

## Architecture

```
/platform/page.tsx
  ├─ <Suspense fallback={<DashboardSkeleton/>}>     ← real loading state (streamed)
  └─ <DashboardBody>  (async server component)
       └─ Promise.all([ getPlatformMetrics, getUsageTrends, getPlatformHealth,
                        getTenants, getSeatRows, getEmailEvents, getBillingRows,
                        getAuditEvents, getJobs, getSecurityIncidents, getLearners,
                        getCurriculumMappings ])
       → derive KPI + chart datasets → <KpiCard/> grid + <ChartCard/> grid
```

Each reader (`apps/platform-admin/src/lib/platform-api/server.ts`) calls a real
`admin-svc` / `billing-svc` endpoint with the server-authoritative minted token and
passes the response through a defensive adapter. On any miss it returns the typed
empty value (or a dev fixture only when `NEXT_PUBLIC_PLATFORM_FIXTURES=true`). Reads
degrade **independently**: one broken upstream renders that card's error/empty state
instead of failing the page.

## Data sources

| Reader | Endpoint | Real source |
|---|---|---|
| `getPlatformMetrics()` | `GET /api/admin-svc/platform/system-health` | live counts: tenant-type split, users, learners, lesson runs (total/completed), AI 24h (requests, models, latency, cost) |
| `getUsageTrends(days)` | `GET /api/admin-svc/platform/usage-trends?days=N` | zero-filled daily series of **new** users + learners (UTC), `days` clamped 1–90 |
| `getPilots()` | `GET /api/billing/admin/pilots` | pilot subscriptions ⋈ tenant ⋈ coupon + onboarded counts |
| `getSeatRows()` | `GET /api/admin-svc/seats` | per-tenant seat limit / used / utilization% / status |
| `getEmailEvents()` | `GET /api/admin-svc/settings/emails` | comms outbox status |
| `getBillingRows()` | `GET /api/admin-svc/billing/accounts` | plan / MRR / status |
| `getAuditEvents()` | `GET /api/admin-svc/audit-log` | recent audited actions |
| `getJobs()` / `getSecurityIncidents()` | `…/jobs`, `…/security/incidents` | freshness / incident status |

`getPlatformMetrics` and `getUsageTrends` carry an `ok` flag so the UI can show a
true **error** state (backend down) versus an **empty** state (no rows yet).

## KPI cards (clickable → filtered list)

All 16 cards live in the grid; each deep-links to its operational list. Examples:

| KPI | Computation | Deep-link |
|---|---|---|
| Learner tenants | `metrics.learnersTotal` (sparkline = daily new learners) | `/platform/learners` |
| Organizations | `metrics.tenantsTotal` | `/platform/tenants` |
| Active pilots | `tenants(type=pilot, status=active)` | `/platform/pilots?tab=Active` |
| Seat utilization | `Σ used / Σ seatLimit` | `/platform/seats` |
| Seats over capacity | `seats(status=over)` | `/platform/seats?tab=Over%20capacity` |
| Failed emails | `emails(status∈failed,dead_letter,bounced,complained)` | `/platform/emails?tab=Failed` |
| Past-due billing | `billing(status=past_due)` | `/platform/billing?tab=Past%20due` |
| Canceled subs | `billing(status=canceled)` | `/platform/subscriptions?tab=Canceled` |
| Lesson completion | `lessonRunsCompleted / lessonRunsTotal` | — |
| AI requests (24h) | `metrics.aiRequests24h` | `/platform/ai-governance` |
| Open incidents | `security(status≠resolved)` | `/platform/security` |
| Failed jobs | `jobs(status=failed)` | `/platform/jobs?tab=Failed` |
| Learners needing review | `learners(status=review)` | `/platform/learners?tab=Needs%20review` |
| Services healthy | `health(ok)/total` | `/platform/system-health` |

Deep-links use `?tab=<label>`; `DataTable` applies the matching tab once on mount
(case-insensitive, hydration-safe), so the operator lands pre-filtered.

## Charts

| Chart | Type | Dataset |
|---|---|---|
| Platform growth | area + line | `usage-trends` newLearners / newUsers per day |
| Organizations by type | donut | `metrics.tenantCounts` (district/school/family/other) |
| Email delivery | donut | email status buckets |
| Seat utilization by tenant | bars (color by status) | top-8 tenants by utilization% |
| Subscription status | bars | billing current/past-due/canceled |
| Tenant status | bars | active/trial/suspended |
| Lesson completion funnel | funnel + progress | lesson runs started → completed |
| Recent admin activity | bars | audit events grouped by action category |

## The chart kit

- `src/lib/charts/geometry.ts` — pure, unit-tested math (`niceCeil`, `linePoints`,
  `linePath`, `areaPath`, `donutArcs`, `bars`, `clampPct`, `polar`). No React/DOM.
- `src/components/ui/charts.tsx` — thin server SVG components (`TrendChart`,
  `BarsChart`, `DonutChart`, `Funnel`, `ProgressBar`, `Sparkline`) + `ChartCard`
  wrapper that owns the loading / empty / error chrome.
- `src/components/ui/Kpi.tsx` — `KpiCard` (color tone, icon, sparkline, alert dot,
  clickable) + `KpiGrid`.

Geometry is covered by `src/lib/charts/__tests__/geometry.test.ts` (14 cases:
axis ceilings, point mapping, flat/empty series, donut full-ring degenerate case,
bar scaling, clamping).

## Production safety

- No fabricated data in production: fixtures render only when
  `NEXT_PUBLIC_PLATFORM_FIXTURES=true`, which is unset in prod. Otherwise empty
  reads show an empty/error card.
- All reads are permission-scoped server-side; a role without `PlatformRead` gets
  empty/error cards rather than another tenant's data.
- Charts are SVG strings — no client charting bundle, no `dangerouslySetInnerHTML`.
