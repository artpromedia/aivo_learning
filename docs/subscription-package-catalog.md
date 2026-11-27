---
status: current
owner: billing-team
last_verified: 2026-11-27
---

# Subscription package catalog

The **backend-authoritative** plan catalog every surface renders from. There are no plan cards defined in frontend code: prices, trial terms, inclusions, and limits all originate in [`packages/billing-entitlements/src/plans.ts`](../packages/billing-entitlements/src/plans.ts) (`PLAN_CATALOG`, currently `PLAN_CATALOG_VERSION = "2026-11-22.1"`).

## The four canonical plans

| Field | Free | Pro | Premium | Enterprise |
| --- | --- | --- | --- | --- |
| Monthly price | $0 | $119/learner/mo | $149.99/learner/mo | Contract |
| Provider checkout `trialDays` | 0 | 0 | 0 | 0 |
| Opt-in no-card family trial (`FAMILY_TRIAL`) | — | 30 days (non-renewing, falls back to Free) | 30 days (non-renewing, falls back to Free) | — |
| `requiresPaymentMethodForTrial` | false | false | false | false |
| `learnerLimit` (per guardian) | `null` (per-learner subscriptions) | `null` (per-learner subscriptions) | `null` (per-learner subscriptions) | `null` (contract) |
| Subjects | Core subjects (ELA + Math) | Core + selectable subjects | All catalog subjects | All (contract may narrow) |
| Tutors | **Sage + Nova (2)** | Core + selected subjects' tutors | All 14 | All 14 default |
| `weeklyInstructionMinutes` | **60 (pooled)** | unlimited (`null`) | unlimited | unlimited |
| Care-team seats (parent/caregiver/therapist/teacher) | 2 / 0 / 0 / 0 | 2 / 1 / 0 / 0 | 2 / 3 / 1 / 1 | contract-resolved |
| `selfServeCheckout` | no (no purchase needed) | yes | yes | no (sales) |

Legacy stored plans normalize (`normalizeStoredPlan`): `family`/`single` → premium-equivalent (grandfathered), `district`/`school` → enterprise. A learner with **no billing rows at all is on Free**.

## What the catalog drives

- **`GET /api/billing/plans`** (`billing-svc`, public) — the full structured catalog: prices, `trialDays`, card policy, `learnerLimit`, `weeklyInstructionMinutes`, `includedTutors`/`includedTutorCount`, collaboration limits, and features. Signup plan selection, the pricing page, ManagePlan, and mobile all read this shape.
- **Stripe Checkout & trials** — `createPlanCheckoutSession` reads catalog pricing and trial rules from `@aivo/billing-entitlements`. Provider checkout uses `STRIPE_PRICE_PRO` / `STRIPE_PRICE_PREMIUM` (and optional `STRIPE_PRICE_PRO_TRIAL30`, `STRIPE_PRICE_PRO_ANNUAL_TRIAL30`, `STRIPE_PRICE_PREMIUM_TRIAL30`, `STRIPE_PRICE_PREMIUM_ANNUAL_TRIAL30` when promotional provider-trial prices are explicitly configured). The standard family trial is an opt-in 30-day no-card `FAMILY_TRIAL` (`POST /api/billing/learners/:learnerId/trial`) that never auto-charges and falls back to `free` on expiry unless the parent subscribes.
- **Entitlements** — `resolveLearnerTutorAccess` and the weekly allowance derive from the same definitions.
- **Per-learner billing** — every subscription is scoped to one learner (`learnerLimit: null` on the catalog); households add additional learners with individual Free or paid subscriptions rather than hitting a household learner cap.
- **`apps/web`** — depends on `@aivo/billing-entitlements` directly; the local catalog wrappers re-export the package.
- **`apps/help-center`** — `PLAN_REGISTRY` is drift-tested against `PLAN_CATALOG`.

### Downgrade and cancellation

A billing parent can open **Parent → Billing → Change plan** for a consumer Premium learner and choose **Review switch to Pro**. For a Stripe subscription, billing-svc verifies the payer, selected learner, subscription item and billing interval before opening Stripe’s confirmation page. Older subscriptions qualify when an assignment or the tenant’s sole learner identifies the child. Stripe shows the price and effective terms. The subscription webhook updates Aivo after confirmation. The billing portal must allow this product/price switch. Store purchases use the owning store’s management flow.

Cancellation displays the end of paid access and keeps the learner’s history. To erase family-owned data, parents use **Privacy → Delete data**. The erasure worker requests cancellation of the affected Stripe subscriptions or learner-specific items. Apple and Google renewals need action in the owning store. A provider outage or an ambiguous billing record requires reconciliation before the worker reports completion.

## Changing a plan

Edit [`packages/billing-entitlements/src/plans.ts`](../packages/billing-entitlements/src/plans.ts) (and bump `PLAN_CATALOG_VERSION` when economics or inclusions change — the version is stamped onto `learner_plan_assignments` so history stays interpretable), update the corresponding Stripe Prices if amounts changed, and run the drift tests (`pricing-catalog-drift.test.ts` and help-center registry drift checks). Plan configuration is **not** admin-editable at runtime by design.
