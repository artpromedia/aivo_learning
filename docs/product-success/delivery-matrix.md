---
status: archived
owner: release-engineering
last_verified: 2026-11-27
---

> **Archived on 2026-11-27.** Historical record, kept for reference. It is not current guidance and may contradict the code. Current documentation is indexed in `docs/README.md`.

# Delivery matrix

Status vocabulary (strictly separate): `IMPLEMENTED` (code merged on the branch) · `VERIFIED LOCALLY/CI` (executed acceptance cases, listed in [verification-report.md](verification-report.md)) · `VERIFIED IN STAGING` · `OPERATIONALLY QUALIFIED` · `HOLD (<dependency>)`. Producer: `backend` (Claude) / `frontend` (Devin) / `external`.

| Feature | Persona | Surface | Producer | Acceptance IDs | Status |
|---|---|---|---|---|---|
| F1 | Platform content operator | learning-svc incident API (open, impact preview, quarantine, adjudicate, recompute, reconcile, close, receipts) | backend | F1-B1, F1-B2, F1-B3, F1-B4, F1-B5 | VERIFIED LOCALLY/CI |
| F1 | Evidence owner (mastery-svc) | `/api/mastery/observations/adjudicate` deterministic replay | backend | F1-A1…F1-A6 | VERIFIED LOCALLY/CI |
| F1 | Recommendation owner | `/api/recommendations/internal/evidence-corrections` supersede | backend | F1 rec-svc unit cases (3) | VERIFIED LOCALLY/CI |
| F1 | Learner (web/mobile resume) | `contentStatus` on session read; `POST /api/learning/content/revalidate`; completion saved-work path | backend API / frontend wiring | F1-B1 (API) | API VERIFIED LOCALLY/CI · client wiring HOLD (Devin) |
| F1 | Guardian / teacher | adult explanation | backend API / frontend card | F1-B6 (inside F1-B1) | API VERIFIED LOCALLY/CI · UI HOLD (Devin) |
| F1 | Platform operator | Corrections console (platform-admin) | frontend | UI journey tests (Devin) | HOLD (Devin) |
| F2 | Guardian, school/district admin, platform reviewer | family-svc continuity API | backend | F2-B1…F2-B9 (+ transport contract, billing owner route) | VERIFIED LOCALLY/CI |
| F2 | Guardian | payer change effect (billing-svc provider-transition, service identity) | backend | F2-B4, billing household suite | VERIFIED LOCALLY/CI · live hop HOLD (staging) |
| F2 | School admin | same-tenant school change affiliation effect; framework reassessment routing | backend + internal owner routes (identity-svc internal affiliation, recommendation-svc internal rebaseline-requests) | — | ready |
| F2 | Guardian / admin | link / exit / payer / recovery flows | frontend | — | HOLD (Devin) |
| F3 | Content operator | admin-svc sufficiency API + engine | backend | F3-B1, F3-B2, F3-B3, F3-B4, F3-B5 | VERIFIED LOCALLY/CI |
| F3 | Content operator | Content sufficiency console | frontend | — | HOLD (Devin) |
| F4 | Platform / district research operator, reviewer | research-svc measurement API + export | backend | F4-B1, F4-B2, F4-B3, F4-B4, F4-B5 | VERIFIED LOCALLY/CI |
| F4 | — | efficacy evidence | external | — | HOLD (external_report; `efficacy-metrics` stays withdrawn) |
| F5 | SPED lead / school admin / case owner | recommendation-svc support-case API + sweep + monitor wiring | backend | F5-B1…F5-B7 | VERIFIED LOCALLY/CI |
| F5 | Case owner | case queue UI | frontend | — | HOLD (Devin) |
| F6 | Finance operator | billing-svc service-cost API + read model | backend | F6-B1, F6-B2, F6-B3, F6-B4, F6-B5, F6-B6 | VERIFIED LOCALLY/CI |
| F6 | — | provider billing exports for a real month | external | — | HOLD (operator import) |
| F7 | AIVO deployment owner | admin-svc deployments API + billing entitlement preview | backend | F7-B1…F7-B5 (+ 8 preview cases) | VERIFIED LOCALLY/CI · live admin-svc→billing-svc hops HOLD (staging) |
| F7 | AIVO deployment owner | executed `pause` / `end` entitlement changes | backend (billing owner) | — | HOLD (no idempotent entitlement-ending billing write without human step-up; recorded as skipped receipts) |
| F7 | AIVO deployment owner | Deployments console | frontend | — | HOLD (Devin) |
| All | — | staging execution, operational qualification | external (deploy + humans) | — | HOLD (staging run + policy decisions) |

Every backend row was promoted from executed results recorded in the verification report; nothing is promoted on a report alone. `VERIFIED IN STAGING` and `OPERATIONALLY QUALIFIED` are not claimed for any row.
