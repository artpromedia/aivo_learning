---
status: archived
owner: release-engineering
last_verified: 2026-11-27
---

> **Archived on 2026-11-27.** Historical record, kept for reference. It is not current guidance and may contradict the code. Current documentation is indexed in `docs/README.md`.

# Verification Pass — Core Learning Pipelines (2026-07-01)

Branch: `claude/aivo-production-readiness-8iwsok`. This doc records the code-level state of the platform's core learning-science and commerce pipelines after the adversarial re-audit + fix pass, with file:line evidence. It complements (does not replace) the domain audits under `docs/brain/`, `docs/tutor-plan-entitlement-audit.md`, and `docs/assessment-port-and-agentic-baseline-audit.md`.

## 1. Assessment → Learning Brain → Tutor adaptation

**Adult informant assessments are truthfully used.** Parent/teacher/caregiver/therapist intake persists (`services/assessment-svc/src/routes/parent-assessment.ts:208`) and the baseline-generation path READS all informant sources and feeds them to the item generator (`services/assessment-svc/src/routes/learner-baseline.ts:689`, `:1158`, `:446`). The brain clone re-reads the completed assessment (`services/brain-svc/src/brain_svc/services/clone_pipeline.py:233`). Adult evidence is optional throughout (graceful fallback to a curated bank), so the baseline still runs without it.

**Tutor now actually loads + adapts to the brain (fixed this pass).** Previously `learning-svc` and `tutor-svc` fetched brain-svc with **no service token** (→401) and read a non-existent `data.state` wrapper — brain-svc returns the row with its top-level keys camelCased (`services/brain-svc/src/brain_svc/routes/brain.py:317`). The result was an always-empty brain context and `functioning_level = STANDARD` for every learner, in production, masked by tests that mocked the wrong shape. Fixed with a shared authenticated + shape-normalizing helper (`services/tutor-svc/src/lib/brain.ts`) used by homework/chat/agent, and the same fix inline in `services/learning-svc/src/routes/sessions.ts:62`. The learning-svc provenance test now asserts the **real** brain-svc shape (`services/learning-svc/src/routes/__tests__/sessions.provenance.test.ts`). Difficulty is driven by the brain-derived placement (`sessions.ts:584` reads `functioning_level_profile`, `:595` reads `curriculum_alignment`).

**Graceful missing states.** A missing/unapproved brain yields a shaped `awaiting_required_inputs`/`brain_not_approved` teach-gate, never a crash (`apps/web/src/server/services/brain/readiness.ts`, `services/learning-svc/src/routes/sessions.ts:373`).

## 2. Homework tutor

- **Authorized-learner only, tenant-isolated.** Every route verifies JWT + `verifyLearnerOwnership`; the cross-tenant DISTRICT_ADMIN bypass was fixed (`services/tutor-svc/src/routes/homework.ts` — district admins are now scoped to their own tenant; platform-admin remains cross-tenant by design).
- **Uses the learning brain** via the shared helper (same fix as §1) — homework adaptation now carries a real functioning level + curriculum focus.
- **Upload error handling** is real: missing input → 400, OCR failure → 502, empty OCR → assignment `FAILED` (not a crash), network failure → friendly retry on web + mobile.
- **Session + progress persist** to `homework_assignments` / `homework_sessions`, with a best-effort mastery write-back to learning-svc.
- **Surfaces to parent/caregiver dashboards** via `api.listHomework` (real reads). A dedicated teacher homework surface is a documented follow-up.

## 3. Payment / subscription

- **Primary topology (billing-svc):** handles the full real Stripe lifecycle — `constructEvent` signature verification, `checkout.session.completed`, `customer.subscription.*`, `invoice.paid` — and reconciles `learner_plan_assignments` (`services/billing-svc/src/routes/webhooks.ts`). This is the recommended production path.
- **Self-contained BFF fallback (F-34), fixed this pass:** the webhook parser could not read real Stripe events (it required a custom `{gatewayRef,status}` body) and nothing activated the base plan. Now `apps/web/src/server/services/billing/gateways.ts` parses real Stripe `checkout.session.*` events (signature-verified, fail-closed in prod), and `apps/web/src/server/services/billing/checkout.ts` emits `billing.plan.activated`/`billing.plan.deactivated` on the spine when a base-plan checkout settles. Test: `apps/web/src/server/__tests__/billing.test.ts` ("parses a REAL Stripe checkout.session.completed event and activates the base plan").
- **Post-payment landing:** `/parent/billing/success` now exists (the Stripe `success_url` previously 404'd).
- **Seat/plan enforcement:** learner creation and **bulk CSV import** enforce the tenant seat cap (`services/admin-svc/src/stores/learner-import-store.ts` `planSeatAllocation`; overflow rows → `seat_limit_exceeded`). Webhook signature + idempotency are covered by existing billing tests.
- **Residual (documented):** in the pure self-contained topology (no billing-svc AND no entitlement services), there is no web-app-local plan store for `getLearnerPlan` to read, so the learner's plan still resolves via billing-svc. Config: `BILLING_SVC_URL` (recommended) or `STRIPE_SECRET_KEY` + `STRIPE_PRICE_PRO`/`STRIPE_PRICE_PREMIUM`.

## 4. IEP / support-plan suite

A from-scratch 8-step creation wizard exists and persists (`apps/web/src/components/iep/IepCreateWizard.tsx` → `POST /api/iep/create`); authoring writes (goals/accommodations/present-levels/services) persist to `iep_*` tables; drafts save/resume; finalize/versioning + append-only revisions + audit are wired; district compliance reads the same tables authoring writes to. Hardened this pass: district-compliance routes require org-oversight roles (FERPA leak closed); the wizard roster is caseload-scoped for non-admin staff; `agreeProposal`/`generatePwn` enforce relationship scope + proposal↔learner match; the Prior Written Notice is a real retrievable document (`/api/iep/:learnerId/pwn/:meetingId`) rather than a `pwn://` stub; `promoteToActive` activates the newest draft. Tests: `apps/web/src/server/services/iep/__tests__/rbac-scope.test.ts`, `authoring.test.ts`, `compliance.test.ts`.
