# District overview read path — scale rebuild

Reference for the 2026-08 rebuild of `GET /admin/districts/:id/overview`
(admin-svc) for ministry-scale tenants (~500 schools / 260k+ learners).
Benchmarks: `district-overview-benchmark.md` (regenerate with the scripts
in `services/admin-svc/scripts/perf/`). Operations:
`docs/runbooks/district-overview-scale.md`.

## Before → after

| Dimension | Before | After |
| --- | --- | --- |
| SQL statements / request | ~18 (10 `attempt()` groups; the SPED group alone ran 8) | **8**, counted and pinned by test + benchmark |
| Rows into Node | ALL tenant schools + ALL tenant learners (260k rows ≈ tens of MB per render), full pilot/SIS/invite row sets | max ~380 bounded rows total (top-5 slices, ≤50 pilot preview, ≤366 trend days, 6 activity rows, ≤12+totals SPED preview, ≤16 controls) |
| Counting/grouping | JavaScript loops over row arrays | PostgreSQL: `count(*) FILTER`, `GROUPING SETS`, window `row_number()`, `jsonb_agg` previews |
| learners indexes | none (every count a seq scan) | `(tenant_id, school_id, created_at)` — index-only scans (plans in the benchmark) |
| Statement bounds | none (a slow query ran forever; abandoned requests kept burning) | connection-level `statement_timeout` (dedicated 4-conn pool) + JS race + request-abort skip + semaphore + circuit breaker |
| Identical concurrent reads | each paid the full query set | coalesced onto one in-flight read; 15s fresh-window reuse |
| Failure behavior | per-source `unavailable`, nothing else | per-source envelope + last-known-good `stale` serving with real age; `failureDomain` groups one incident |
| Sensitive-read audit | awaited inline `appendAudit` (global per-table advisory lock on the p95 path) | bounded off-path queue: dedupe by request id, retries, dead-letter metrics, graceful drain |
| Recent activity | arbitrary JSON detail → subtitle; internal actions one write away from customers | allowlist in the predicate AND the projection; security/internal patterns structurally excluded |
| Compliance KPI | permanent `not_configured` placeholder | real tenant model: 16 district controls, evidence lifecycle, computeScore/effectiveStatus, score snapshots; setup ≠ outage |
| District IEP source | web RSC loaded ALL tenant learners + profiles + signers in-process | canonical iep-svc API for cutover tenants; single SQL aggregate for legacy tenants; reconciliation tests |
| Latency (container, full read) | not directly comparable (old path measured on the same box ran the same queries unbatched; row transfer dominated at scale) | see benchmark: p50/p95/p99 with plans; targets are asserted only where the environment supports valid measurement |

## The eight statements

| # | Backs sources | Shape | Row bound |
| --- | --- | --- | --- |
| R1 | organizationSummary, schools | tenant PK row + school `count FILTER` | 1 |
| R2 | learners, learnersBySchool | one index scan → per-school CTE → totals + top-5 window + "other" | 1 |
| R3 | seats | pilot counts + ordered `jsonb_agg` preview (LIMIT 50) + `programsTotal` | 1 |
| R4 | participationTrend | window-bounded day rows | ≤366 |
| R5 | rosterHealth, setupSignals, integrationHealth, staffInvites, branding | SIS join to own schools + partial-index invite count + branding jsonb probe | 1 |
| R6 | auditActivity | allowlisted actions only, newest 6, id tiebreak | ≤6 |
| R7 | districtSped | 4 clinical `GROUPING SETS ((school),())` aggregates FULL-JOINed; totals from grouping rows; preview LIMIT 12 | 1 |
| R8 | compliance | controls ⋈ evidence aggregate (expiry in FILTER) | ≤16 |

Every statement's WHERE carries `tenant_id = $1` (tenant pinning is a
database predicate; RLS backstop unchanged beneath). Period resolution adds
0 statements for fixed windows, ≤2 bounded calendar lookups for term/year.
Reconciliation invariants (tested): learners total = assigned + unassigned;
top-5 + other = assigned; SPED totals come from GROUPING() rows, never the
preview; pilot preview carries the true `programsTotal`.

## Data migration & rollback plan (0231_district_overview_scale)

**Forward:** purely additive — 7 indexes, 4 tables (`district_overview_snapshots`,
`district_compliance_controls/evidence/score_snapshots`). No rewrites, no
backfills, no type changes; safe on populated databases. The only
meaningful lock is the `learners` index build (SHARE — writes block for the
build); on very large fleets pre-create it `CONCURRENTLY` out-of-band and
let the migration's `IF NOT EXISTS` no-op (runbook §2).

**Rollback:** `down/0231_district_overview_scale.down.sql` — pure DROPs.
Discards: LKG dashboard caches (rebuild on next successful read) and any
tenant compliance metadata/score history recorded while 0231 was live —
export those first if rolling back after real tenant onboarding. Evidence
ARTIFACTS in the object store are untouched in both directions. Index
drops restore pre-0231 plans (slow, not incorrect). Application rollback =
deploy the previous admin-svc image; the new tables are ignored by old
code, so DB rollback is optional and can lag.

**No data migration is required**: the rebuild reads the same source
tables; snapshots and compliance start empty and fill through use.
