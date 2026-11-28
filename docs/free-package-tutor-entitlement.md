# Free package tutor entitlement

The Free package grants **exactly 2 tutors — Sage (English Language Arts: reading + writing) and Nova (Mathematics) — for 60 pooled minutes per week**, enforced server-side on every session entry point. This document is the end-to-end reference for how that promise is modeled, resolved, gated, metered, and displayed.

## The promise, encoded

One catalog is the source of truth: `packages/billing-entitlements/src/plans.ts`.

```ts
PLAN_CATALOG.free = {
  coreSubjects: ["reading", "math", "writing"],   // tier "core" in subjects.ts
  includedTutors: ["sage", "nova"],               // derived: tutors backing core subjects
  weeklyInstructionMinutes: 60,                   // the pooled weekly allowance
  usagePooling: "all_included_subjects",          // ONE 60-min pool, not per-subject
  learnerLimit: null,                             // no per-guardian learner cap (plans.ts)
  trialDays: 0,                                   // Free needs no trial and no card
  requiresPaymentMethodForTrial: false,
  ...
}
```

"2 tutors" means the two **predetermined** subject tutors that back the core subjects — Sage covers both reading and writing (one tutor, two subjects), Nova covers math. Parents do not choose which two; the pair is displayed on the pricing page, in the signup plan step, in the Free-activation email, and on the parent dashboard.

`FREE_WEEKLY_SECONDS = 3600` in `usage.ts` is derived from the catalog value — changing the allowance is a one-line catalog edit, no schema change.

## Who is on Free

**Absence of billing records IS the Free plan.** A learner resolves to Free when they have no active `learner_plan_assignments` row and their tenant has no `subscriptions` row (`@aivo/entitlement-runtime` `loadLearnerPlan`: assignment → tenant subscription → Free). This is also the **consumer floor**: a lapsed Pro/Premium subscription (trial expired without a card, cancellation took effect, terminal payment failure) resolves as Free — `downgraded_to_free`, never "no access" — with `downgradedFromPlanId` carried on the decision for UI copy. Only a lapsed **Enterprise** contract hard-denies (contract-governed).

Because Free is the default state, **existing Free users required no backfill**: the fix repairs every read path rather than minting rows.

Selecting Free explicitly at signup calls `POST /api/billing/free/activate`, which writes a `billing.free.activated` audit event and sends the `parent.free_activated` welcome email stating exactly what Free includes. It intentionally creates **no** subscription row.

## The root cause of the original bug

The catalog and the pure resolver (`resolveLearnerTutorAccess`) always modeled Free correctly. The break was in the enforcement layer:

1. `evaluateTutorEntitlement` / `computeEffectiveTutorSkus` (`legacy.ts`) returned **denied / empty** whenever a tenant had **no subscription row** — but in the canonical model, no row *is* Free. tutor-svc's `checkTutorAccess` (chat start, agent open, session plan) and its entitlement projection (`projectLearnerEntitlements`, which drives the learner tutor shelf) both used that path, so Free learners were denied **all 14 tutors** and saw every tutor card locked.
2. Even where the resolver ran, nothing **metered** time: the reserve/heartbeat/complete ledger existed but no session path called it, so the 60-minute quota could never decrement — quota checks always saw a full pool.
3. The homework tutor start route had **no entitlement gate at all**, and Speech Buddy checked only a tenant flag, not the plan.

## The fix, layer by layer

| Layer | Change |
|---|---|
| `packages/billing-entitlements/legacy.ts` | No subscription row → Free floor (Sage + Nova entitled); lapsed consumer plan → same floor; lapsed Enterprise still denies. |
| `packages/billing-entitlements/access.ts` | Lapsed Pro/Premium resolves down the Free path (`downgradedFromPlanId` set) with the weekly quota applied. |
| `packages/entitlement-runtime` (new) | One shared DB-backed runtime: `loadLearnerPlan`, `resolveTutorSessionAccess` (tutor-keyed, multi-subject aware), the usage ledger (reserve / heartbeat / complete / sweep). billing-svc, learning-svc, and tutor-svc all consume it. |
| tutor-svc | Chat, agent, plan, and homework session starts gate through the per-learner resolver **with the weekly usage snapshot**; Speech Buddy adds the Premium-only plan gate; the entitlement projection shows Free learners Sage + Nova unlocked. |
| learning-svc | Lesson sessions reserve pool time at content-ready, heartbeat from stage beat captures, reconcile at complete; a 60-second sweeper expires abandoned reservations. |
| billing-svc | Tenant subscription/entitlement endpoints return Free (not `"none"` / "no free tier"); `GET /api/billing/learners/:id/usage` powers the dashboard meter; a quota-reached scan notifies the parent once per week. |

## Gate outcomes

Every session entry point returns the standard decision payload on 403 (`sessionDenialPayload`): `reason` (`quota_exhausted` | `subject_not_selected` | `premium_only` | `subscription_inactive`…), `planId`, `remainingSeconds`, `resetsAt`, `recommendedPlanId`, `upgradeAction` — so clients render specific states (limit screen with reset date, upsell card) instead of generic errors.

## Learner tutor catalog

Web and mobile read `GET /api/tutors/entitlements/:learnerId` in tutor-svc, not the family-svc tutor list. The endpoint accepts either `learners.id` or the learner's `users.id`, resolves the canonical learner ID before loading billing records, and echoes the requested ID in its response.

Plan-included tutors come from `loadLearnerPlan` and `resolveLearnerTutorAccess`: the learner's assignment and active subject selections take precedence over an eligible legacy tenant subscription. In particular, active Pro with Music selected includes Cadence; Pro without Music and Free with stale Music selections do not. The shared runtime prevents a tenant subscription from supplying paid coverage to unassigned siblings in multi-learner families. Legacy active/grace tenant tutor add-ons remain represented separately and combined into `effectiveTutors`; an ended enterprise contract still suppresses them.

The catalog is a **plan-membership** snapshot, not a quota check. Exhausting the weekly allowance does not relock the tutor shelf; session entry continues to enforce the real usage ledger. Subscription period/cancellation metadata is retained for tenant-sourced plans, not copied from an unrelated tenant subscription onto a learner assignment.

## Weekly reset

There is no reset job. Usage rows are keyed by `usage_week` — the ISO date of the week's **Monday** in the metering timezone (UTC by default; client-supplied timezones are validated and degrade to UTC). A new week key simply starts a fresh 3600-second pool; `resetsAt` (start of next week, UTC ISO) is returned on every metered decision for display.

## Verification

- `packages/billing-entitlements/tests/entitlements.test.ts` — floor semantics, downgrade, quota math (74 tests).
- `services/tutor-svc/tests/free-plan-gate.test.ts` — a Free family gets exactly Sage + Nova, all other 12 denied with upsell; quota-exhausted denial with reset date.
- `services/tutor-svc/tests/learner-entitlements-plan.test.ts` — real HTTP/PostgreSQL catalog checks for per-learner Pro/Premium, selected subjects, learner/user ID aliases, sibling isolation, and cross-tenant denial.
- `services/learning-svc/tests/usage-ledger.test.ts` — reservation, clamping, ownership, exhaustion + mid-session cutoff, tail capping, weekly reset, sweeper.
- `services/billing-svc/tests/plans-rbac.test.ts` — Free defaults on tenant reads, Free-activation idempotency.
- Live HTTP QA (three services + Postgres): see `docs/parent-subscription-qa-checklist.md`.
