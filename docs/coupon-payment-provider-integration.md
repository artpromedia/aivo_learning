# Coupon ↔ Payment Provider Integration (Stripe)

_Last updated: 2026-07-02_

How the internal coupon engine and Stripe interact — what is integrated, what
is intentionally separate, and how to verify against a live/staging Stripe
account.

## The two discount surfaces

Aivo has two deliberately distinct mechanisms:

1. **Stripe-native promotion codes** — self-serve paid checkout
   (`services/billing-svc/src/lib/stripe.ts`) creates Checkout Sessions with
   `allow_promotion_codes: true`, so promotion codes created **in Stripe**
   (dashboard or API) apply at checkout exactly per Stripe's rules: the
   discount shows before payment, appears on invoices/receipts, and 100%-off
   codes follow Stripe's zero-amount checkout handling. Discounted
   subscription state flows back through the standard webhooks.

2. **Internal coupon engine** (`billing_coupons`) — pilot access,
   subscription grants, and internal DISCOUNT percentages. PROVISIONING and
   SUBSCRIPTION redemptions create **internal entitlements that never touch
   Stripe** — this is by design: pilot/scholarship/sponsored access is not a
   paid subscription and is never faked as one. The subscription row's
   `metadata` records `couponCode` + `provisionedBy: "coupon" | "pilot"` so
   billing state is honest about its source.

There is **no automatic sync** from `billing_coupons` DISCOUNT codes to
Stripe coupon objects. An internal DISCOUNT redemption confirms the
percentage server-side (ledger + audit) and is surfaced at checkout via the
metadata/attribution chain; to give a *price-level* discount on a paid plan
today, create the promotion code in Stripe and let `allow_promotion_codes`
apply it. This split is the documented limitation, not a hidden gap.

## Checkout metadata & attribution

Every Checkout Session and subscription carries canonical metadata
(`checkoutMetadata`): `couponCode` (when the signup arrived via a
`?coupon=…` link), UTM attribution (`pickAttribution`), learner/tenant IDs.
Pilot-conversion reporting joins on it.

## Trials

Consumer self-serve checkout has a plan-level 30-day card-required trial
(`CONSUMER_TRIAL_PERIOD_DAYS`, `trial_settings` cancel-if-no-card). Free
*trial-by-code* is modeled as a SUBSCRIPTION coupon (internal grant, no card,
read-time expiry) — the two are independent and do not stack.

## Webhook idempotency & entitlement safety

- Every Stripe webhook is recorded in `stripe_webhook_events` (PK = event id)
  before processing; replays and provider-side duplicates conflict on insert
  and are acknowledged without re-processing. Handlers are additionally
  idempotent per-entity (e.g. the parent confirmation email enqueues exactly
  once).
- Repeated callbacks can therefore never duplicate an internal entitlement.
- Coupon-granted entitlements are created **synchronously inside the redeem
  transaction**, not via webhooks — a payment failure cannot strand or grant
  coupon access, and a webhook outage cannot delay pilot activation.
- Refund/cancellation events update subscription state through the standard
  webhook path; coupon-granted subscriptions (no Stripe object) end by
  read-time expiry of `current_period_end`.

## Failure and edge behavior

| Scenario | Behavior |
|---|---|
| Stripe unreachable during paid checkout | Checkout fails loud (no fake success); coupon-granted access is unaffected |
| 100% discount desired | Use a SUBSCRIPTION/PROVISIONING coupon (internal grant, no checkout) — do not fake a $0 paid subscription |
| Same user re-redeems a grant code | Idempotent — original grant returned, no duplicate subscription |
| Stripe promo + internal code | Not stackable — internal codes don't flow into Stripe checkout pricing |
| Coupon-granted sub reaches period end | Read-time expiry (`loadLearnerEffectivePlan`) ends access; parent sees the real Free state + upgrade CTAs |

## Staging verification checklist

Stripe keys are external account configuration (see
`docs/deploy/stripe-live-mode.md` + `scripts/check-billing-env.mjs`
preflight). To verify the integration against a staging Stripe account:

1. Run the billing env preflight; confirm mode matches the environment.
2. Create a Stripe promotion code (e.g. 25% off Pro) in the staging account.
3. Run a parent checkout, enter the promo code at Stripe Checkout, confirm:
   discounted total before payment → subscription created → webhook recorded
   in `stripe_webhook_events` → plan active in the parent app → invoice shows
   the discount.
4. Redeem an internal PROVISIONING code for a fresh tenant; confirm tenant
   tier/seat cap set, ACTIVE subscription with `provisionedBy` metadata, no
   Stripe object created, learner creation + tutor access work.
5. Replay the webhook event (Stripe CLI `stripe events resend`); confirm no
   duplicate state.
