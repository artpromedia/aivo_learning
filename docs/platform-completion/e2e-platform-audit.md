# AIVO End-to-End Platform Audit — Index

> **Historical document.** This sweep record references branches/SHAs that
> predate the July-2026 residual remediation. Current status, gate counts
> and evidence live in
> [production-readiness-report.md](../production-readiness/production-readiness-report.md) —
> regenerate with `pnpm release:gate && node scripts/ci/generate-readiness-report.mjs`.


_Sweep date: 2026-06-30 · Branch: `claude/aivo-enterprise-readiness-sweep-qi2z7m`_

> **Principle (the brief's own):** optimize for a working platform, not a pretty
> report. Every claim here is backed by a runnable gate or a generated-from-source
> artifact. Nothing is asserted from a manual "looks done."

## Method

The platform's completeness contract (the brief's §2: *discover → start →
validate → BFF/API → authorize → scope → persist → audit/notify → refreshed UI →
all states → web/mobile agree → tests*) is enforced by **23 incomplete-
implementation auditors** under `scripts/check-*.mjs`, aggregated by
`scripts/run-all-audits.mjs` and runnable as `pnpm release:gate`. They statically
trace each route, control, form, endpoint, and entitlement to its handler,
persistence, and scope check — and now **block CI** (this sweep wired them in).

This sweep: ran the suite, fixed the **2 failing gates** (1 P0 + 9 P1), wired the
suite into CI, and produced the inventories below from source.

## Authoritative result

**23/23 gates PASS · 0 P0 · 0 P1 · 292 P2 · 6 P3.** See
[`release-readiness-report.md`](./release-readiness-report.md).

## Deliverables in this folder (generated from real data)

| File | What it is | Source |
|---|---|---|
| [`release-readiness-report.md`](./release-readiness-report.md) | Gate-by-gate state + what changed | `pnpm release:gate` |
| [`p0-p1-fixes.md`](./p0-p1-fixes.md) | The 3 blocking fixes, full schema + evidence | this sweep |
| [`p2-p3-backlog.md`](./p2-p3-backlog.md) | 298 backlog items as ready tickets | `.sweep/findings-*.json` |
| [`p2-p3-backlog.json`](./p2-p3-backlog.json) | Machine-readable backlog | `.sweep/findings-*.json` |
| [`feature-gap-matrix.json`](./feature-gap-matrix.json) | All 298 findings × 23 gates × severity | `.sweep/findings-*.json` |
| [`api-inventory.json`](./api-inventory.json) | 993 service routes (26 svcs) + 87 Next API routes, by method | `services/*/src`, `apps/web/src/app/api` |
| [`route-inventory.json`](./route-inventory.json) | 152 web + 27 platform-admin + 13 help-center pages + 54 mobile screens | `apps/*/src/app`, `apps/mobile/src/screens` |

## Where the other brief-listed artifacts already live

These were produced by prior increments and remain the source of truth — this
sweep references rather than duplicates them (duplicating would create drift):

| Brief artifact | Real artifact in-repo |
|---|---|
| `web-mobile-parity.md` | [`docs/super-app-web-parity-matrix.md`](../super-app-web-parity-matrix.md) + live gate `mobile:parity:strict` (132 P2 tracked in backlog B2) |
| `rbac-matrix.json` | live gate `rbac:audit` (0 findings) + [`docs/admin/platform-admin-separation.md`](../admin/platform-admin-separation.md) + `admin:separation` gate |
| `notification-job-map.md` | [`docs/mobile-notifications.md`](../mobile-notifications.md) + live gate `comms:audit` (0 findings) |
| `backend-wiring-map.md` | `api-inventory.json` (above) + live gate `backend:parity` (0 findings) |
| `database-wiring-map.md` | live gate `persistence:stubs` (3 P2, backlog B6) + `packages/db` migrations |
| `interaction-inventory.json` | live gates `clicks:audit` (0) + `forms:audit` (3 P2, backlog B1) |
| `e2e-platform-audit.md` | this index |

Persona journeys (learner, parent, caregiver, teacher, therapist, school/district/
platform admin) are documented in
[`docs/super-app-persona-flows.md`](../super-app-persona-flows.md); entitlement
enforcement in [`docs/tutor-plan-entitlement-matrix.json`](../tutor-plan-entitlement-matrix.json);
Brain Clone state machine in
[`docs/brain-clone-state-machine.md`](../brain-clone-state-machine.md).

## Honest limits of this sweep

- The completeness signal is **static gate enforcement**, not a live browser/
  device crawl. A runtime click-through pass (Playwright/Detox against a booted
  stack) remains valuable follow-up work; the docker-compose e2e harness
  (`docker-compose.e2e.yml`, `e2e/`) is the entry point.
- The 298 P2/P3 items are **real remaining debt**, itemized and prioritized.
  They do not block ship under the P0/P1 bar, but B1 (forms swallowing errors)
  and B3 (audit-trail gaps on sensitive data) are the strongest next-up.
