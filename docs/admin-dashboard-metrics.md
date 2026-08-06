# Platform Admin Dashboard — Metrics, States & Charts (Command Center v2)

How the `/platform` command center is composed per role, where every number
comes from, how read failures render, and how the visuals are built. The
dashboard is a pure **server component** — every chart is server-rendered SVG,
so there is no charting library in the client bundle; the only client islands
are the refresh button and the shell chrome.

## Architecture

```
/platform/page.tsx (RSC)
  ├─ parsePeriod(?period=)                 ← server-validated: 24h|7d|30d|90d
  └─ buildDashboard(session, period)       lib/dashboard/build-dashboard.ts
       ├─ sourcesForRole(role)             registry intent ∩ canSee(navKey)
       ├─ Promise.all(readXSource())       per-source, independent failure
       └─ buildViewModel(...)              lib/dashboard/registry.ts (PURE)
            → DashboardViewModel
  render order (fixed, exception-first):
    DashboardToolbar → AttentionCenter → PrimaryKpiGrid (≤6)
    → InsightPanels (2–3) → RoleWorkQueue → RecentActivity
    → SecondarySignals (collapsed <details>)
```

- `lib/dashboard/registry.ts` is pure (no network) and fully unit-tested with
  synthetic source results; `build-dashboard.ts` only orchestrates fetches.
- A source whose owning console the role cannot see (`canSee`) is **never
  fetched or serialized** — where the approved design wished for a widget the
  access matrix forbids (DevOps × email outbox, Marketing × Pad waitlist,
  Finance/Sales × pilots), the widget is absent. RBAC wins.
- There is deliberately **no monolithic overview endpoint**: the per-source
  fan-out keeps independent failure visibility and per-source authorization.

## Source-state contract (`OverviewSourceResult<T>`)

Every overview read returns `{ state, data, source, readAt, sourceAsOf?,
missingSources?, reasonCode?, retryable? }` from
`lib/platform-api/server.ts → readSource()`:

| state | meaning | renders as |
|---|---|---|
| `ok` | read succeeded, rows present | value + `Live` badge |
| `empty` | read succeeded, genuinely nothing | `0` + `Live` badge, neutral |
| `stale` | prior value served with age (no cache layer produces this yet — the state exists in the contract only) | value + `As of HH:MM` |
| `partial` | aggregate succeeded, named sub-sources failed | value + `Partial — X unavailable`, missing metrics render Unavailable |
| `estimated` | modelled estimate, not a measurement (AI spend) | value + `Estimated` + methodology |
| `not_configured` | deployment identifiably lacks the integration (service URL unset) | Unavailable chrome, non-retryable |
| `permission_limited` | backend refused this operator (403) | "Limited by policy", `data` stays null — nothing leaks |
| `unavailable` | timeout / 5xx / network | `Unavailable` (+ retry via refresh) — **never 0** |

Rules the tests pin (`lib/dashboard/__tests__/registry.test.ts`):

- **A failed read never renders a numeral.** `value: null` in the view model
  is the only encoding of failure; components have no way to print 0 for it.
- **Zero is only ever a successful zero** (`ok`/`empty` state).
- Derived metrics inherit the **weakest** input state (`worstState`) and carry
  `methodology` (customer organizations, seat utilization, MRR, completion,
  delivery rate, AI spend).
- `readAt` (request time) and `sourceAsOf` (backend data time, when the wire
  reports one — audit/support envelopes do) are **separate fields**; the UI
  labels them separately.
- Dev fixtures substitute data only when `NEXT_PUBLIC_PLATFORM_FIXTURES=true`
  outside production (enforced by `platform-admin:no-fixtures`).

## Freshness semantics

`FreshnessBadge` renders the state → badge mapping (`freshnessOf`): live,
stale, partial, estimated, unavailable — glyph + word, never color alone. The
toolbar's snapshot chip is the **worst-of** across every source the role
requested (`snapshotOf`): `live | partial | stale | unavailable`, with
unreadable sources named. Ages on attention items derive from **source
timestamps**, never render time (`ageBetween`).

## Role → module matrix (as implemented)

Sources are dropped per role by `canSee`; the composition below is after that
filter. §KPIs are capped at six everywhere.

| Role | Primary KPIs | Panels | Work queue | Activity | Quick actions |
|---|---|---|---|---|---|
| **super** | Learners · Customer organizations (excl. families) · Seat utilization · MRR · AI spend (24h, estimated) · Lesson completion (no link — no console owns it) | Growth (period-aware) · Subscription status · AI cost by tenant | — (the attention queue IS the queue) | audit receipts | Provision organization |
| **devops** | Services healthy · Failed jobs · Running jobs · AI requests (24h) · AI avg latency (24h) | Growth · AI cost by tenant | Job queue (failed first) | audit receipts | — |
| **engineering** | same as devops (read-only chrome) | same | same | same | — |
| **finance** | MRR · Past-due accounts · Seat utilization · Coupon redemptions (30d) · Pad deposits held | Subscription status · Coupon redemptions (30d trend) · Seat utilization by tenant | Past-due accounts | — | — |
| **sales** | Active tenants · Trial tenants · Seat utilization · New organizations (30d) | Growth · Tenant status | — (pilots console not granted) | — | Provision organization |
| **marketing** | Email delivery rate · Failed emails · Content in review · Curriculum jurisdictions | Email delivery mix · Content pipeline | Content review queue | — | — |
| **security** | Open incidents · Active impersonations · Failed audited actions · AI budget flags · Learners in review | Open incidents by severity · AI cost by tenant | Incident queue | audit receipts | — |
| **support** | Open cases · Urgent · Escalated · Unassigned · Learners in review · Your active impersonations | — (no case-volume series exists) | Case queue (urgent first) | — | Start impersonation |
| **care** | support set minus impersonation — the word never reaches its DOM | — | Case queue | — | — |

Attention items per role (severity ranks critical → high → medium → info,
config in `lib/dashboard/thresholds.ts`): services down (critical) /
degraded (high); critical/high incidents; failed jobs; failed emails
(high at ≥5); past-due accounts; over-capacity tenants; pilots expiring
(≤14d, sales ≤30d); coupon failure ratio ≥25% on ≥10 attempts; content stuck
in review; urgent unassigned cases; escalations; open cases on suspended
tenants; AI budget warned/exceeded; active impersonations; **and every
unreadable source** ("X unreadable — figures render Unavailable, not zero").
Zero items collapse to one all-clear row naming the reporting source count
and read time.

## Period control

`?period=` ∈ {24h, 7d, 30d, 90d}, validated server-side (anything else →
30d), URL-shareable links (no client state). It renders **only** for roles
whose dashboard contains a period-aware widget (the growth trend — the one
windowed backend series). Snapshot metrics always carry a `Current snapshot`
chip; fixed windows are labeled exactly (`Last 24h`, `Last 30d (fixed by
source)`). All clocks UTC, labeled.

## Data sources

| Reader (`read*Source`) | Endpoint | Owning console (canSee gate) |
|---|---|---|
| metrics | `GET /api/admin-svc/platform/system-health` | overview |
| trends | `GET /api/admin-svc/platform/usage-trends?days=N` (1–90) | overview |
| health | same aggregate, `services[]` | system-health |
| tenants | `GET /api/admin-svc/tenants` | tenants |
| seats | `GET /api/admin-svc/seats` | seats |
| emails | `GET /api/admin-svc/settings/emails` | emails |
| billing | `GET /api/admin-svc/billing/accounts` | billing |
| jobs | `GET /api/admin-svc/jobs` | jobs |
| security | `GET /api/admin-svc/security/incidents` | security |
| learners | `GET /api/admin-svc/learners` | learners |
| pilots | `GET /api/billing/admin/pilots` | pilots |
| audit | `GET /api/admin-svc/audit-log` (asOf on wire) | audit |
| support | `GET /api/admin-svc/support/tickets` (asOf on wire) | support |
| content | `GET /api/admin/content-cms/packs` | content |
| aiCosts | `GET /api/admin-svc/platform/ai-costs` | ai-governance |
| couponAnalytics | `GET /api/admin-svc/billing/coupons/analytics` (fixed 30d) | coupons |
| padWaitlist | `GET /api/admin-svc/pad-waitlist` | padwaitlist |
| curriculum | `GET /api/admin-svc/curriculum/jurisdictions` | curriculum-mappings |
| impersonations | `GET /api/impersonation/history` (identity-svc) | impersonation |

Console 4-up stat strips consume the same source readers: a failed summary
read shows **Unavailable cells + a provenance line**, never zeros.

## Absent backends — deliberately not rendered

No widget pretends these exist (do-not-render-until-implemented): service
latency history, support case-volume/median-age series, waitlist signups over
time, auto-refresh, saved/pinned workspaces, global record search, job
definition create, invoice create, feature-flag create, and the
`platform.compliance` export dataset (no generator in data-governance-svc —
compliance evidence instead ships through admin-svc's real evidence-bundle
workflow on the compliance console: list / step-up generate / audited,
sha256-verified downloads, for compliance managers — super + Security &
Trust, the exact wire roles the backend enforces).

## Accessible chart contract (`components/ui/charts.tsx`)

Server-rendered SVG only, token colors only (`chart.*`, semantic
`aivo.success/warning/error`). Every chart:

- stable `id`; `<title>`/`<desc>` referenced by `aria-labelledby`; `role="img"`;
- visible y-axis tick values (trend) or per-bar exact values, with the unit;
- series differ by **color + dash pattern + marker shape** (never color alone);
- a built-in `View as table` `<details>` disclosure rendering the SAME data —
  chart↔table parity is by construction and pinned by
  `components/__tests__/dashboard-render.test.tsx`;
- explicit empty / unavailable / permission-limited chrome — an unreadable
  panel renders words, not an empty plot;
- nothing animates (nothing to disable for `prefers-reduced-motion`).

`InsightPanel` adds unit + period, a one-sentence insight, a drill-down link,
and full provenance under every panel.

## Action-intent contract

Palette actions that deep-link a creation flow use `?new=<intent>`; the
destination consumes it via `useCreateIntent(<intent>)` and opens its real
dialog. The contract lives in `CREATE_INTENTS`
(`components/nav/platform-admin-nav.ts`): `operator → access`,
`incident → security`, `key → settings`. Enforced twice: the route-intent
unit test and `scripts/check-clicks-audit.mjs` (which fails any emitted
`?new=` no destination consumes, any inert `<Button>`, any `<ButtonLink>`
without href, and any internal href that resolves to no page).

## Test evidence

- `lib/dashboard/__tests__/registry.test.ts` — role visibility (RBAC ∩
  registry), ≤6 KPIs, zero-vs-unavailable, AI zero-state, seat-util A2
  regression, partial propagation, methodology, severity sorting, all-clear,
  labels, link-vs-static, period awareness, care/impersonation separation.
- `lib/dashboard/__tests__/provenance.test.ts` — freshness map, worst-state,
  snapshot worst-of, UTC clock, source-stamp ages, null-propagating pct.
- `components/__tests__/dashboard-render.test.tsx` — accessible names,
  axis values, chart↔table parity, truthful KPI card states, attention
  ordering + all-clear markup, degraded panel chrome.
- `components/nav/__tests__/nav-registry.test.ts` — six groups, unique keys,
  no one-item groups, permission coverage, integrations no-role-gains-access,
  nested-route active state, palette-intent consumption (filesystem-verified).
- `components/primitives/__tests__/button-union.test.tsx` — the inert-Button
  compile error (`@ts-expect-error` enforced by `tsc --noEmit`).
- `e2e/tests/plane/plane-overview.plane.spec.ts` — four role compositions at
  1440, forbidden-content-absent DOM checks, attention drill-down, single
  palette trigger + keyboard journey, responsive ladder (1100/800/720) with
  zero horizontal overflow, and the E2E_VISUAL-gated unmasked dashboard
  goldens (only clocks/ages masked).
- `e2e/tests/plane/plane-overview-degraded.plane.spec.ts` — second harness
  server with fixtures OFF: every KPI renders Unavailable (never 0), the
  snapshot chip reports the outage, unreadable sources appear as attention
  items, and console strips show Unavailable cells.

## Production safety

- Fixtures render only when `NEXT_PUBLIC_PLATFORM_FIXTURES=true` outside
  production; the production build refuses them regardless of env
  (`scripts/check-platform-admin-no-fixtures.mjs`).
- All reads are permission-scoped server-side AND role-scoped by the registry
  before any fetch; a 403 renders "Limited by policy" with `data: null`.
- Charts are server SVG — no client charting bundle, no
  `dangerouslySetInnerHTML`.
