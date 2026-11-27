---
status: archived
owner: release-engineering
last_verified: 2026-11-27
---

> **Archived on 2026-11-27.** Historical record, kept for reference. It is not current guidance and may contradict the code. Current documentation is indexed in `docs/README.md`.

# AIVO Platform — E2E Smoke Test Matrix

> **Update (2026-07-01, verification pass):** the per-flow statuses below reflect the *original* sweep. A subsequent adversarial re-audit + fix pass (branch `claude/aivo-production-readiness-8iwsok`) closed the P0/P1s that gated several rows — notably: Subscription checkout (real Stripe-event webhook + base-plan activation), Provision learner (bulk-import seat cap), the auth-integrity row (help-center signed-cookie propagation), the tutor/homework rows (learning brain now actually loaded + adapted), and the IEP district-compliance FERPA leak. See the "Verification-driven remediation" section at the top of `docs/e2e-platform-production-readiness-gap-report.md` for the authoritative current state and the residual documented gaps. Rows citing F-01/F-02/F-33/F-34 as blockers are superseded there.
>
> Sweep date: 2026-07-01. **Method note:** statuses are **code-traced** (static E2E audit with file:line evidence) plus the repo's own automated suites (`e2e/*.spec.ts`, vitest, `run-all-audits.mjs`). A full live runtime was **not** executed in this environment (fresh clone, `node_modules` not installed; the critical defects — session-cookie forgery, non-persisting writes, ungated seed — are code-level and best evidenced by source). Commands to reproduce live are in the QA inventory and the risk checklist. Finding IDs (F-xx) reference `docs/e2e-platform-production-readiness-gap-report.md`.

**Legend:** ✅ PASS (wired & persists) · ⚠️ PARTIAL (works only under a condition/topology) · ❌ FAIL (broken / no-op / not implemented) · 🔒 BLOCKED (gated behind a P0) · — N/A · ⚪ NOT VERIFIED live

Every authenticated flow is **🔒 BLOCKED by F-01/F-02** in the sense that the session that authorizes it is forgeable; the per-flow status below describes the *functional* state assuming a legitimate session, so the two dimensions are separated.

## Persona × Flow

| Persona | Flow | Web | Mobile | API | Status | Blocking issues |
|---|---|---|---|---|---|---|
| Unauth visitor | Landing | ✅ | — | ✅ | ✅ | i18n tail (F-17) |
| Unauth visitor | Language switch | ✅ | ⚪ | ✅ | ✅ | — |
| Unauth visitor | Sign up | ✅ | ⚪ | ✅ | ✅ | — |
| Parent | Login | ⚠️ | ✅ | ⚠️ | ⚠️ | real login needs identity-svc; else 503/mock (F-13) |
| Parent | Provision learner | ⚠️ | ⚪ | ⚠️ | ⚠️ | persists, but **no seat cap** in self-contained default (F-31) |
| Parent | Subscription checkout | ❌ | ⚪ | ⚠️ | ❌ | needs billing-svc; 503 in default (F-34); Stripe sig broken (F-33) |
| Parent | View progress/dashboard | ⚠️ | ⚪ | ✅ | ⚠️ | works for seeded learner; **null for new learner** (F-08) |
| Parent | Invitation accept | ✅ | ✅ | ✅ | ⚪ | wired (`acceptInviteWithPassword`); verify wrong-account |
| Learner | Baseline | ✅ | ✅ | ✅ | ✅ | real event chain (`baseline.completed`) |
| Learner | PIN login | ⚠️ | ✅ | ✅ | ⚠️ | PIN lockout solid; **web profile chooser empty** (F-07) |
| Learner | Learning session (tutor turn) | ❌ | ❌ | ❌ | ❌ | **new learner 409 `coppa_consent_required`** (F-06); content hardcoded (F-09); tutor-svc dep (F-10) |
| Learner | Progress save | ⚠️ | ⚪ | ⚠️ | ❌ | **`cbmSeries` never created at runtime** (F-08) |
| Learner | Tenant isolation | ⚠️ | ⚪ | ⚠️ | ❌ | any learner-role reads any learner in tenant (F-15); tenant-demo fallback (F-13) |
| Teacher | Dashboard / students | ✅ | ✅ | ✅ | ✅ | real scoped data via BFF |
| Teacher | IEP creation | ❌ | ⚪ | ❌ | ❌ | **no creation wizard** (F-04) |
| Teacher | IEP authoring (goals/accom/progress) | ❌ | ⚪ | ❌ | ❌ | **no-op, not persisted** (F-03) |
| Teacher | Gradebook / assignments / quizzes | ✅ | ✅ | ✅ | ⚪ | wired; verify persistence per page |
| Teacher | Provision learner | ⚪ | ⚪ | ⚪ | ⚪ | verify against F-31 |
| Therapist | Caseload / clients | ✅ | ✅ | ✅ | ⚪ | scoped; note read-scope gap F-15 |
| Therapist | Notes | ✅ | ⚪ | ✅ | ✅ | real POST (`therapist/notes`) |
| Therapist | IEP review | ⚠️ | ⚪ | ⚠️ | ⚠️ | view/agree/PWN/export-request wired; edits no-op (F-03), export fake (F-12), e-sign fake (F-24) |
| Caregiver | Scoped access / assignments | ✅ | ⚠️ | ✅ | ⚠️ | web wired; mobile read-divergence (F-18) |
| School admin | Overview / classes / staff | ✅ | ⚪ | ✅ | ✅ | real scoped data (admin-svc) |
| School admin | Bulk learner import | ❌ | — | ⚠️ | ❌ | **staging only, never promoted to learners** (F-21) |
| School admin | SPED / IEP compliance | ⚠️ | ⚪ | ⚠️ | ⚠️ | compliance reads different store than IEP writes (F-14) |
| District admin | Dashboard / overview | ✅ | ⚪ | ✅ | ✅ | tenant-scoped, real (identity/admin-svc) |
| District admin | Charts / analytics | ✅ | ⚪ | ✅ | ✅ | real queries |
| District admin | Schools / learners / staff mgmt | ✅ | ⚪ | ✅ | ✅ | CRUD via BFF; persists |
| District admin | Provisioning (single/batch) | ⚠️ | ⚪ | ⚠️ | ⚠️ | batch totals unreconciled (F-36); depends on identity-svc |
| District admin | Usage / license enforcement | ⚠️ | ⚪ | ✅ | ⚠️ | usage read-only, no seat-request UI (F-35); enforcement only via identity-svc (F-31) |
| District admin | Settings | ⚠️ | ⚪ | ✅ | ⚠️ | read-only, no edit affordances (F-35) |
| District admin | Curriculum assignment | ✅ | ⚪ | ✅ | ✅ | backend-authoritative resolver (curriculum-svc) |
| District admin | Activity / audit log | ✅ | ⚪ | ✅ | ✅ | audit surface present |
| District admin | Invitation send | ✅ | ⚪ | ⚠️ | ⚠️ | wired; delivery depends on comms-svc (F-20) |
| NGO/nonprofit/foundation admin | Org management | ⚠️ | — | ⚠️ | ⚠️ | roles exist; **no dedicated surface** distinct from district (F-19) |
| Platform admin | Login + MFA | ✅ | — | ✅ | ⚠️ | CF Access edge gate; cookie unsigned (F-27) — verify `CF_ACCESS.enforce` |
| Platform admin | Consoles (tenants, seats, billing, …) | ✅ | — | ✅ | ✅ | real reads (`/api/admin-svc/*`), fixtures only in non-prod |
| Platform admin | Impersonation | ✅ | — | ✅ | ⚠️ | real route audited; **ungated server action** also exists (F-16) |

## Flow readiness rollup

| Flow | Overall | Note |
|---|---|---|
| Landing / language | ✅ | i18n tail only |
| Sign up / login | ⚠️ | needs identity-svc; forgeable session (F-01) |
| Provision learner (single) | ⚠️ | persists; seat cap conditional (F-31) |
| Provision learner (bulk) | ❌ | never promoted (F-21) |
| Learner baseline | ✅ | real event chain |
| Learner PIN login | ⚠️ | profile chooser empty (F-07) |
| Learner session | ❌ | consent gate (F-06), hardcoded content (F-09) |
| Progress save | ❌ | series never created (F-08) |
| IEP creation | ❌ | no wizard (F-04) |
| IEP authoring/review | ❌ | writes are no-ops (F-03) |
| Invitation send/accept | ⚠️ | wired; delivery needs comms-svc (F-20) |
| Curriculum assignment | ✅ | backend-authoritative |
| Usage / license enforcement | ⚠️ | conditional (F-31), read-only UI (F-35) |
| Dashboard overview / charts | ✅ | real scoped data |
| Settings | ⚠️ | read-only (F-35) |
| Activity / audit log | ✅ | present |

## Automated suites present (run these live to complement this matrix)

- `e2e/tests/auth-rbac.spec.ts`, `admin-rbac.spec.ts` — 401/403 + role enforcement (note: harness `mintCookie` uses the *unsigned* cookie — see F-01).
- `e2e/tests/iep-ingestion.spec.ts`, `brain.spec.ts`, `progress-bkt.spec.ts`, `learner-surfaces.spec.ts`, `team-seats.spec.ts`, `devices.spec.ts`, `realinfra/event-chain.spec.ts`.
- Per-app vitest suites (web 100, packages 92, services 344, platform-admin 8, help-center 7, mobile 4).

## Overall smoke verdict

**A seeded demo learner can be smoke-tested end-to-end; a genuinely new learner cannot** (login → session → progress all fail — F-06/F-07/F-08). Admin/dashboard flows are real and pass functionally, but every authenticated flow rests on a forgeable session (F-01/F-02, and platform-admin F-27), IEP authoring and bulk provisioning are non-functional (F-03/F-04/F-21), billing/checkout works only in the microservice topology (F-31/F-34), and the **mobile app can't reach the API in production builds** (F-52, no `EXPO_PUBLIC_API_URL`) with push silently disabled (F-53). **Not production-ready.**
