# Subscription package catalog

The **backend-authoritative** plan catalog every surface renders from. There are no plan cards defined in frontend code: prices, trial terms, inclusions, and limits all originate in `packages/billing-entitlements/src/plans.ts` (`PLAN_CATALOG`, versioned by `PLAN_CATALOG_VERSION`).

## The four canonical plans

| Field | Free | Pro | Premium | Enterprise |
|---|---|---|---|---|
| Price | $0 | $39.99/learner/mo | $59.99/learner/mo | Contract |
| `trialDays` | 0 | 30 | 30 | 0 |
| `requiresPaymentMethodForTrial` | — | **true** | **true** | — |
| Auto-converts at trial end | — | yes, with recorded consent | yes, with recorded consent | — |
| `learnerLimit` (per guardian) | 1 | 3 | 5 | contract (`null`) |
| Subjects | ELA + Math (core) | core unlimited + 2 selectable | all 16 | all (contract may narrow) |
| Tutors | **Sage + Nova (2)** | core + selected subjects' tutors | all 14 | all 14 default |
| `weeklyInstructionMinutes` | **60 (pooled)** | unlimited (`null`) | unlimited | unlimited |
| Care-team seats (parent/caregiver/therapist/teacher) | 1/0/0/0 | 1/1/1/1 | 2/2/2/2 | contract-resolved |
| `selfServeCheckout` | no (no purchase needed) | yes | yes | no (sales) |

Legacy stored plans normalize (`normalizeStoredPlan`): `family`/`single` → premium-equivalent (grandfathered), `district`/`school` → enterprise. A learner with **no billing rows at all is on Free** — see `docs/free-package-tutor-entitlement.md`.

## What the catalog drives

- **`GET /api/billing/plans`** (billing-svc, public) — the full structured catalog: prices, `trialDays`, card policy, `learnerLimit`, `weeklyInstructionMinutes`, `includedTutors`/`includedTutorCount`, collaboration limits, features. Signup plan selection, the pricing page, ManagePlan, and mobile all read this shape.
- **Stripe Checkout** — `createPlanCheckoutSession` reads `trialDays` and `requiresPaymentMethodForTrial` from the catalog (no constants); the configured `STRIPE_PRICE_PRO`/`STRIPE_PRICE_PREMIUM` prices MUST match `amountCents`.
- **Entitlements** — `resolveLearnerTutorAccess` and the weekly allowance derive from the same definitions.
- **Learner caps** — `learnerLimit` mirrors the caps identity-svc and the web BFF enforce at learner creation (free 1 / pro 3 / premium 5).
- **apps/web** — depends on `@aivo/billing-entitlements` directly; the former hand-kept mirrors (`localPlanCatalog`, checkout-route amounts, `LOCAL_PLAN_VERSION`) re-export the package.
- **apps/help-center** — `PLAN_REGISTRY` is drift-tested against `PLAN_CATALOG`.

## Changing a plan

Edit `plans.ts` (and bump `PLAN_CATALOG_VERSION` when economics/inclusions change — the version is stamped onto `learner_plan_assignments` so history stays interpretable), update the corresponding Stripe Price if the amount changed, and let the drift tests (`catalog-alignment.test.ts`, help-center registry drift test, web pricing drift test) confirm every surface. Plan configuration is **not** admin-editable at runtime by design; this file is the change-control point.
