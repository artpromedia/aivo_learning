# Product Success (F1–F7) — frontend route / persona inventory

Frontend lead: Devin. Contract: `product-success/v1` (backend-owned, published on
`claude/funny-feynman-mogycf` under `docs/product-success/feature-contracts.md`).
This file maps every new screen to an existing surface. Nothing here derives
authorization, mastery corrections, learner matches, research results or
financial totals in the browser: every state rendered comes from a server field
(`status`, `version`, `coverage`, `valueStatus`, receipt `outcome`).

Status per row: `DESIGNED` · `IMPLEMENTED` · `INTEGRATED` (exercised against the
real service) · `VERIFIED` (named UI test receipt). A row never moves past its evidence.

## Surface rules

- Operator-heavy work stays in the supported web consoles: platform-admin
  (`apps/platform-admin`, AIVO operators) and the tenant admin area of
  `apps/web` (`/admin/district/**`, `/admin/school/**`). No mobile admin app.
- Family / learner / staff journeys live in `apps/web` (`/parent/**`,
  `/teacher/**`, `/learner/**`) with responsive phone/tablet layouts, and in
  `apps/mobile` where the journey already exists natively.
- Platform-admin reaches services only through `/api/bff/<svc>/…`
  (`lib/platform-api/service-registry.ts`); apps/web through its own
  `/api/bff/[svc]` registry (`lib/services/registry.ts`).
- Dev fixtures are typed copies of `docs/product-success/fixtures/**`, used only
  by `bffGet`'s fixture argument under `NEXT_PUBLIC_PLATFORM_FIXTURES=true`
  (never in production builds). They are never a runtime fallback.

## F1 — Learning-error correction and recall

| Screen / state | Route (existing or extension) | Audience | Permitted actions | Data owner · endpoint | Acceptance IDs | Responsive |
|---|---|---|---|---|---|---|
| Corrections incident list (status, kind, affected ref, as-of) | NEW console `/platform/corrections` (nav group `learning`, navKey `corrections`) | PLATFORM_ADMIN (`super`), content operators (`marketing`, `content:manage`) | open incident | learning-svc `GET/POST /api/learning/corrections/incidents` via BFF `learning/…` | F1-04, SHARED-01/04 | desktop table, card list < md |
| Incident detail: lifecycle stepper (server `status`), impact preview (known affected / uncertain lineage / already corrected / unaffected, `coverage: partial` banner), impact records by classification | `/platform/corrections/[incidentId]` | same | impact preview (`expectedVersion`) | `GET …/incidents/:id`, `POST …/impact-preview`, `GET …/impact-records` | F1-01, F1-04 (stale preview) | stacked panels < lg |
| Contain: quarantine with saved-work policy + replacement | detail, "Contain" step | same | quarantine (confirm dialog listing consequences) | `POST …/quarantine` | F1-01, F1-03 | — |
| Correct: authoritative refs + adjudications | detail, "Correct" step | same | record adjudications | `POST …/adjudications` | F1-01 | — |
| Recompute / reconcile job progress, partial failures, dead-letter replay | detail, "Recompute" / "Reconcile" steps | same | start job, resume / replay dead letter | `POST …/recompute`, `/reconcile`, `GET/POST /api/learning/corrections/jobs/:jobId[/run]` | F1-02 | — |
| Receipts by outcome (`recomputed`, `review_required`, `preserved_newer`, …) | detail, "Receipts" tab | same | filter | `GET …/receipts?outcome=` | F1-01, F1-02, F1-03 | — |
| Close / cancel (review-required acknowledgement only when server reports it) | detail | same | close, cancel | `POST …/close`, `/cancel` | F1-01, F1-04 | — |
| Stale version / illegal transition / closed / review pending | every mutation | — | reload latest | `409 STALE_VERSION`, `ILLEGAL_TRANSITION`, `INCIDENT_CLOSED`, `REVIEW_PENDING`, `JOBS_INCOMPLETE` | SHARED-01 | — |
| Adult correction notice (what changed, uncertain evidence, new check needed) | NEW `/parent/learners/[learnerId]/corrections/[incidentId]`, `/teacher/students/[learnerId]/corrections/[incidentId]` | guardian / teacher / caregiver with active relationship | — (read) | `GET …/incidents/:id/explanation?learnerId=` via web BFF `learning` | F1-04 (no relationship → 403), F1-01 | phone-first card |
| Learner: withdrawn content on resume, saved work kept, server-offered replacement only | learner session resume + offline completion replay (slice F1-b) | learner | continue with replacement if `replacementRef` | `contentStatus` on `GET /api/learning/sessions/:id`, `POST /api/learning/content/revalidate`, `409 CONTENT_QUARANTINED` | F1-03 | web + native |
| Tenant admin incident view (own tenant) | slice F1-c: `/admin/district/corrections` | DISTRICT_ADMIN / SCHOOL_ADMIN | same as operator, tenant-scoped | same endpoints (server scopes by tenant) | F1-04 | — |

Contract gap (proposed to the backend lead): adults have no discovery route for
the incidents that touched their learner. Needed: `GET
/api/learning/corrections/explanations?learnerId=` → `{ items: [{ incidentId,
status, summary, humanReviewPending, asOf }] }` (same authority as
`/explanation`). Until it lands the adult notice is reachable from the
notification deep link only.

F1-b mobile offline contract gap: lesson-shell prepare does not expose the
served `contentVersion`, and lesson-shell complete has no quarantine hook, so
mobile offline lesson-shell completions cannot be revalidated until the backend
adds both.

## F2–F7 (planned slices; each lands as its own PR)

| F | Surface | Route | Audience | Endpoint family |
|---|---|---|---|---|
| F2 | Guardian "Share with a school / leave programme / change who pays" with source/destination preview (shared · kept private · requires review · unavailable) and decision | `/parent/learners/[learnerId]/continuity/**` | primary guardian | family-svc `/api/family/continuity/transitions/**`, `/links` |
| F2 | Link-request inbox with field-level preview + approve/decline | `/admin/district/continuity`, `/admin/school/continuity` | destination school/district admin | same |
| F2 | Duplicate review + account-manager recovery | platform-admin `/platform/continuity` (needs `family` in the platform BFF registry) | platform reviewer | `/duplicates/**`, `account_manager_recovery` transitions |
| F3 | Content sufficiency: scopes, 30/60/90 cells, first shortage, eligibility exclusions, replenishment tasks | platform-admin `/platform/content/sufficiency` (extends Content) | content operators | admin-svc `/api/admin-svc/platform/content-sufficiency/**` |
| F4 | Measurement protocols, participant funnel, reviewer workbench, export viewer (suppression, claim eligibility) | platform-admin `/platform/measurement` (needs `research` in the platform BFF registry); district `/admin/district/analytics/measurement` | platform / district research operator, assigned reviewer | research-svc `/api/research/measurement/**` |
| F5 | Support case queue (unassigned · waiting for acknowledgment · action underway · waiting for follow-up · resolved), assign / acknowledge / action receipt / outcome / handoff / close / reopen | `/admin/district/interventions/cases`, `/admin/school/sped/cases`; case card on parent/teacher learner pages | SPED lead, school/district admin, case owner; parent/teacher projection | recommendation-svc `/api/support-cases/**` |
| F6 | Service cost: periods, labelled components, reconciliation, read model with completeness, alerts | platform-admin `/platform/billing/service-cost` | `finance`, `super` only | billing-svc `/api/billing/admin/service-cost/**` |
| F7 | Deployments: checklist (observed vs attested), blockers, tasks, review wizard with entitlement preview | platform-admin `/platform/pilots/deployments` (extends Pilots) | AIVO deployment owner (`super`, `sales`) | admin-svc `/api/admin-svc/platform/deployments/**` |
