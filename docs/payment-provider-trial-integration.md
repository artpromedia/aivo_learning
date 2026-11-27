---
status: current
owner: billing-team
last_verified: 2026-11-27
---

# Payment provider (Stripe) trial and checkout integration

How per-learner subscriptions and trials map between `@aivo/billing-entitlements` (`PLAN_CATALOG_VERSION = "2026-11-22.1"`) and Stripe. Provider code lives in [`services/billing-svc/src/lib/stripe.ts`](../services/billing-svc/src/lib/stripe.ts).

## Card & trial policy (unambiguous)

- **Free plan ($0):** requires no card, ever. Includes Sage + Nova and 60 pooled minutes/week.
- **Standard family trial (`FAMILY_TRIAL`):** an opt-in **30-day, non-renewing, no-card trial** activated per learner via `POST /api/billing/learners/:learnerId/trial`. No Stripe subscription or payment method is collected; at day 30 the learner automatically returns to the `free` plan with all learning history preserved unless the parent explicitly upgrades.
- **Standard Stripe Checkout subscriptions:** catalog-encoded with `trialDays: 0` and `requiresPaymentMethodForTrial: false` on Pro ($119/learner/mo) and Premium ($149.99/learner/mo). Billing begins at checkout unless a promotional provider-trial price (`STRIPE_PRICE_PRO_TRIAL30`, `STRIPE_PRICE_PRO_ANNUAL_TRIAL30`, `STRIPE_PRICE_PREMIUM_TRIAL30`, `STRIPE_PRICE_PREMIUM_ANNUAL_TRIAL30`) is explicitly configured and selected.

## Checkout session

`POST /api/billing/checkout/session` and `POST /api/billing/learners/:learnerId/checkout` (parent-authenticated, tenant-scoped) create a Stripe-hosted Checkout session:

- `mode: "subscription"` using `STRIPE_PRICE_PRO` / `STRIPE_PRICE_PREMIUM` (or annual / `*_TRIAL30` variants when configured). Fails closed with HTTP 503 (`StripeNotConfiguredError`) when Stripe keys or required prices are unset — never falls back to legacy prices.
- **Repeat-trial suppression:** any prior subscription or completed family trial for the learner/tenant disqualifies a second trial.
- **Consent:** the route rejects requests without `termsAccepted: true`; acceptance is stamped onto subscription metadata (`aivo_terms_accepted_at`, `aivo_terms_version` = `PLAN_CATALOG_VERSION`) and persisted by the webhook onto `subscriptions.trial_consented_at`.
- **Idempotency:** keyed per `(tenant, plan, user, learner)` so a second learner's checkout never reuses the first learner's cached session.
- **Metadata:** carries `aivo_tenant_id`, `aivo_plan_id`, `aivo_learner_id`, selected subjects, and campaign attribution; `allow_promotion_codes: true` preserves coupon support.

## Lifecycle & floor

- **Cancel:** `POST /api/billing/subscription/:tenantId/cancel` (or per-learner cancel) sets `cancel_at_period_end`; `POST …/resume` reverses cancellation before period end.
- **Plan change:** `POST /api/billing/subscription/:tenantId/plan-change` swaps the Stripe subscription item price while preserving billing cycle alignment and updating local entitlement rows.
- **Reminders & dunning:** lifecycle notices for `FAMILY_TRIAL` expiry and Stripe `invoice.payment_failed` follow `comms-svc` templates (`trial_started`, `trial_ending`, `trial_converted`). Terminal lapse or cancellation drops the learner cleanly to the **Free floor** (Sage + Nova, 60 min/week) with all learner data preserved.

## Environment

| Variable | Purpose |
| --- | --- |
| `STRIPE_SECRET_KEY` / `STRIPE_WEBHOOK_SECRET` / `STRIPE_PUBLISHABLE_KEY` | Stripe credentials (TEST keys outside production). |
| `STRIPE_PRICE_PRO`, `STRIPE_PRICE_PREMIUM` | Required monthly self-serve prices matching catalog amounts ($119 / $149.99). |
| `STRIPE_PRICE_PRO_TRIAL30`, `STRIPE_PRICE_PRO_ANNUAL_TRIAL30`, `STRIPE_PRICE_PREMIUM_TRIAL30`, `STRIPE_PRICE_PREMIUM_ANNUAL_TRIAL30` | Optional 30-day provider-trial Stripe Price IDs when explicitly enabled. |
| `STRIPE_PRICE_FAMILY` | Legacy grandfathered subscribers only. |
| `APP_BILLING_SUCCESS_URL` / `APP_BILLING_CANCEL_URL` / `STRIPE_CUSTOMER_PORTAL_RETURN_URL` | Checkout and Billing Portal return targets. |
| `BILLING_RETURN_URL_ORIGINS` | Optional extra first-party origins allowed for caller-supplied return URLs (`services/billing-svc/src/lib/return-urls.ts`). |
| `APP_BASE_URL` | Deep links inside lifecycle emails. |

Without Stripe keys, `billing-svc` boots cleanly and returns an honest 503 on provider checkout routes — never a fake success.
