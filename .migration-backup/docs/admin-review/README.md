# AIVO Admin System Review & Rebuild Plan

A deep technical + product review of the **platform / district / school admin** layer in
`AIVO-LEARNING-ENTERPRISE-READY` (the current repo), benchmarked against seven legacy AIVO
repositories, with a phased, end-to-end rebuild and integration plan.

**Scope reviewed:** 8 repositories — frontend admin apps, backend services, database schemas,
RBAC/permissions, analytics, audit/compliance, and operational tooling.

| Legacy repo | Admin surface reviewed |
| --- | --- |
| `aivo-platform` | `web-platform-admin`, `web-district`, billing/SIS/LTI/analytics/policy services |
| `AIVO-LMS` *(sibling of current)* | standalone `web-admin` (platform/district/school), shared `@aivo/admin-*` packages |
| `aivo-ai-learning` *(sibling of current)* | `app/dashboard/district/*` (23 pages), admin/identity/tenant services |
| `aivo-agentic-ai-learning-app` | `admin-portal`, `district-portal`, FastAPI api-gateway (11 admin routers) |
| `aivo-agentic-ai-platform` | `webapp-admin`, `webapp-iep`, COPPA/FERPA models |
| `aivo-pro` | `super-admin`, `district-portal`, business-model-svc |
| `aivo-virtual-brain` | Kong gateway, 38 microservices, per-service RBAC |

## How to read this folder

| Doc | Contents |
| --- | --- |
| [`00-EXECUTIVE-SUMMARY.md`](./00-EXECUTIVE-SUMMARY.md) | The one-page verdict, the core decision, and the headline risks |
| [`01-LEGACY-FINDINGS.md`](./01-LEGACY-FINDINGS.md) | Per-repo findings: what's mature, what to carry forward |
| [`02-CURRENT-GAP-ANALYSIS.md`](./02-CURRENT-GAP-ANALYSIS.md) | What the current repo has, what's mocked, what's missing |
| [`03-FEATURE-MATRIX.md`](./03-FEATURE-MATRIX.md) | Feature-by-feature maturity matrix across repos |
| [`04-TARGET-ARCHITECTURE-ROLE-MODEL.md`](./04-TARGET-ARCHITECTURE-ROLE-MODEL.md) | Target admin architecture + the cross-role permission model |
| [`05-DASHBOARD-RECOMMENDATIONS.md`](./05-DASHBOARD-RECOMMENDATIONS.md) | Dashboard-by-dashboard recommendations (platform/district/school) |
| [`06-BACKEND-DB-WIRING.md`](./06-BACKEND-DB-WIRING.md) | Backend + database wiring plan, endpoint↔component map |
| [`07-IMPLEMENTATION-ROADMAP.md`](./07-IMPLEMENTATION-ROADMAP.md) | Phased E2E roadmap with acceptance criteria, risks, dependencies |
| [`08-TESTING-QA-CHECKLIST.md`](./08-TESTING-QA-CHECKLIST.md) | Testing & QA checklist (unit → e2e → security → a11y) |
| [`09-PRIORITIZED-BACKLOG.md`](./09-PRIORITIZED-BACKLOG.md) | Ticket-level backlog, prioritized by phase |
| [`10-IMPLEMENTATION-STATUS.md`](./10-IMPLEMENTATION-STATUS.md) | **As-built** status — what has actually shipped vs. deferred |

## Maturity legend (used throughout)

- **FULLY-WIRED** — UI ↔ API/BFF ↔ DB, end-to-end, real data.
- **PARTIAL** — wired but with mocked summary data, missing states, or incomplete flows.
- **MOCK/PLACEHOLDER** — renders hardcoded / i18n / fixture data only.
- **BACKEND-ONLY** — real service/endpoint exists, no UI consumes it.
- **FRONTEND-ONLY** — UI exists, no backing endpoint (or calls a non-existent route).
- **MISSING** — not present.

> Source evidence for every claim lives in the per-repo analyses produced during this review.
> File/line citations in these docs reference the repositories as cloned for the review.
