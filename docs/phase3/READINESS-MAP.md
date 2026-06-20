# AIVO Phase 3 — Readiness Map (Prompt 0)

> **Audit-first deliverable. No feature/test code in this step.** Inventories what exists in
> **AIVO‑LEARNING‑ENTERPRISE‑READY** (the Next.js 15 app that now carries the Phase‑2 backend under
> `src/server/**`), classifies each surface × service path end‑to‑end, lists compliance artifacts
> present vs. missing, and sets the prioritized hardening backlog. Paths are repo‑relative.
>
> **Scope note.** Phase‑3 prompts were authored against the legacy `AIVO‑LMS` monorepo (`e2e/`,
> `ops/`, `infra/`, `packages/observability`…). This repo is the consolidated Next.js app, so each
> prompt is **adapted to app‑level reality**: what can be made *real and tested here* is built and
> tested; genuinely infra‑level items (canary deploy, k6 nightly fleet, on‑call paging) are
> documented with the **app‑level enablers** that back them implemented + tested. Nothing is left as
> an aspirational claim.

---

## 1. Inventory (file evidence)

| Area | Exists today | Evidence | Gap |
|---|---|---|---|
| Unit/service tests | **8 suites, 56 tests** | `src/server/__tests__/{foundation,brain,brain-agentic,iep,progress,trust,integrations,content}.test.ts` | No **contract** tests vs `lib/contracts/types`; no **cross‑tenant** isolation tests; no negative‑path E2E |
| CI | **MISSING** | no `.github/workflows/` | Add a workflow: typecheck + lint + test + build, green‑gate |
| E2E harness | **MISSING** | no `e2e/`, no Playwright/k6 | Build E2E‑style flows through the route handlers (vitest, real DB) |
| Route authZ | **EXISTS (deny‑by‑default)** | `core/http.authorize(perm)` on all **24** `app/api/**/route.ts` | Prove it: a test that asserts 401/403 paths; no unauthenticated read |
| Input validation | **PARTIAL** | manual checks in `progress/probe`, `integrations/lti/.../score` | No schema validation; **0** files import `zod` (it's a dep) → add a `validate()` helper |
| Rate limiting | **MISSING** | — | In‑process limiter in `core/http` |
| Security headers / CSP | **MISSING** | no `middleware.ts`, `next.config.mjs` sets none | Add `middleware.ts` with HSTS/CSP/XFO/nosniff/referrer |
| Multi‑tenant isolation | **EXISTS (pattern)** | `tenantCol()` on every table; `core/scope.assertCanReadLearner`; services scope every query by `actor.tenantId` | **Unproven** — add isolation tests on every get/list |
| Audit (FERPA access log) | **EXISTS** | `core/audit` hash‑chain; every service `view_*`/mutation calls `appendAudit` | Add **data‑rights** flows (export/correct/delete) + retention job |
| COPPA consent | **PARTIAL** | brain **teach gate** (`brain_states.approvalStatus`) blocks teaching pre‑approval | No first‑class **verifiable‑consent** record (auditable, revocable) |
| VPAT / a11y engine | **EXISTS** | `services/trust/vpat.ts` (WCAG 2.2 A/AA/AAA, `buildVpat`/`renderVpatMarkdown`); `a11y_levels`/`access_methods` tables | No a11y **test matrix** doc; no axe-in-CI (needs browser — documented) |
| Observability | **MISSING** | `events/bus` logs subscriber errors only | No correlation IDs, request timing, or metrics registry |
| Migrations | **EXISTS (journaled)** | `db/migrations/0000_init.sql`, `0001_*` (incremental, additive) | Document expand/contract safety; prove idempotent seed |
| Health/readiness | **MISSING** | — | Add `/api/health` (db + migration check) for synthetic monitors |
| Release/DR | **MISSING (docs)** | PGlite default, `DATABASE_URL` → Postgres 16 swap | Rollback + backup/restore drill doc with RPO/RTO |

## 2. Surface × service path — end‑to‑end status

| Surface (`src/lib/api`) | Service path | E2E status |
|---|---|---|
| Living IEP | `services/iep` → `/api/iep/**` | **PARTIAL** — service tested; route+authZ+contract **untested** |
| Progress/standards/trace | `services/progress` → `/api/progress/**` | **PARTIAL** — service tested; contract+negative paths untested |
| Trust/safety/a11y | `services/trust` → `/api/trust/**` | **PARTIAL** — service tested; contract untested |
| Integrations | `services/integrations` → `/api/integrations/**` | **PARTIAL** — connectors+service tested; contract untested |
| Content Studio | `services/content` → `/api/content/**` | **PARTIAL** — workflow tested; contract untested |
| Brain/tutor turn | `brain/orchestrator` | **TESTED** (unit) — no learner‑facing E2E |

## 3. Compliance artifacts — present vs missing

| Artifact | Status | Plan |
|---|---|---|
| VPAT (WCAG 2.2 AA) | **EXISTS** | `vpat.ts` → keep; surface per‑release; doc in `A11Y.md` |
| FERPA access audit | **EXISTS** | hash‑chain audit on every child‑record read | 
| FERPA data rights (export/correct/delete) | **MISSING** | build `services/compliance/dataRights.ts` + tests |
| COPPA verifiable consent | **MISSING** | build `consents` table + `services/compliance/consent.ts` (record/verify/revoke), gate teaching |
| Data‑retention + deletion job | **MISSING** | build idempotent retention purge + test |
| SOC 2 control → evidence matrix | **MISSING** | `COMPLIANCE.md`, every control row → file/line evidence |
| DPA template | **MISSING** | `docs/phase3/DPA-TEMPLATE.md` |
| Threat model + pen‑test checklist | **MISSING** | `SECURITY.md` |

## 4. Prioritized hardening backlog (build order)

1. **P1 — Contract + integration/E2E tests + CI** (the safety net): runtime contract guards for all
   five enterprise surfaces; route‑level authZ/empty/error tests; GitHub Actions green‑gate.
2. **P2 — Security**: `middleware.ts` (CSP/security headers), `validate()` (zod) on every mutating
   route, in‑process rate limiter, **cross‑tenant isolation tests on every get/list**, `SECURITY.md`.
3. **P3 — Compliance**: COPPA consent (record/verify/revoke + teach gate), FERPA data‑rights
   (export/correct/erasure, audited), retention/deletion job, `COMPLIANCE.md` (+ DPA template).
4. **P4 — Accessibility**: VPAT test + a11y level/access‑method contract tests; `A11Y.md` AT matrix.
5. **P5 — Performance**: event‑spine throughput test + index audit; `PERF.md` SLOs.
6. **P6 — Observability**: correlation IDs + request timing + metrics registry in `core/http`;
   `/api/health`; `OBSERVABILITY.md`.
7. **P7 — Release/DR**: idempotent‑seed test, expand/contract migration safety, `RELEASE.md`
   (rollback + backup/restore drill, RPO/RTO).

**Coverage bar (set here):** every enterprise surface has a contract test + a cross‑tenant isolation
test + a negative‑path (401/403/empty) test; CI runs typecheck + lint + test + build and must be
green; no production path behind a mock without an owner.

## 5. Delivered (status)

- [x] **P0** Readiness map (this doc)
- [x] **P1** Contract freeze (`lib/contracts/schemas.ts`, compile‑time + runtime) · E2E journeys ·
  route authZ/validation tests · CI green‑gate (`.github/workflows/ci.yml`)
- [x] **P2** `middleware.ts` (CSP/headers) · `core/validate` (zod) · `core/ratelimit` (429 in
  `authorize`) · cross‑tenant isolation proven on every get/list · `SECURITY.md`
- [x] **P3** COPPA consent (gates the teach path) · FERPA export/correction/erasure · retention
  sweep · `COMPLIANCE.md` + `DPA-TEMPLATE.md`
- [x] **P4** Accessibility engine contract (L1–L5) + AT matrix + VPAT 2.2 coverage · `A11Y.md`
- [x] **P5** Event‑spine throughput test · `PERF.md` (SLOs, indexes)
- [x] **P6** Correlation IDs + metrics + `/api/health` · `OBSERVABILITY.md`
- [x] **P7** Idempotent seed + additive‑migration tests · `RELEASE.md` (rollback, backup/DR)

**Result:** 97 vitest tests green (units, contract, e2e, route, security, compliance, a11y,
observability, perf, release), `tsc --noEmit` clean, `next build` compiles all route handlers +
middleware, lint clean. App‑level hardening implemented + tested; infra‑level items (browser axe,
k6 district‑scale, blue/green, paging) documented with their app‑level enablers in place.
