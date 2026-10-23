# Coupon ↔ Payment Provider Integration (Stripe)

_Last updated: 2026-10-23 (red-team RT-01/RT-02 remediation)_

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

### Internal DISCOUNT codes ARE price discounts (RT-01)

An internal DISCOUNT code now maps to a **real Stripe Coupon** (deterministic
id `AIVO-DISC-<CODE>-<pct>`, created on first use via
`ensureStripeCouponForDiscount`, `duration: "once"` — a seasonal campaign
discounts the first charge, never silently every renewal). The lifecycle is
owned server-side (`lib/discount-reservations.ts`,
`billing_discount_reservations`):

| state | meaning |
| --- | --- |
| `reserved` | the code was redeemed/evaluated for a buyer; ONE `billing_coupons.redemptions` slot is claimed atomically, held 60 min |
| `checkout_created` | a Checkout Session carries the coupon in `discounts` (visible in the session total + invoice); hold extends to the 25 h session lifetime |
| `consumed` | `checkout.session.completed` (signed webhook) confirmed the paid, discounted session — the ONLY point a `billing_coupon_redemptions` "succeeded" row is written, carrying `total_details.amount_discount` |
| `released` / `expired` | `checkout.session.expired`, or the hourly sweep: the slot returns to the campaign budget |

`POST /api/billing/coupons/redeem` for DISCOUNT codes answers
`status: "reserved"` + `reservationId` — **never "Discount applied"**: a code
lookup is not a payment. `POST /api/billing/checkout/session` accepts
`couponCode`; an eligible DISCOUNT code is reserved (idempotent per user),
attached to the session, and `allow_promotion_codes` is disabled for that
session (**non-stacking: one price offer per checkout**). Ineligible codes
answer 422 with stable `campaign.<reason>` codes (`inactive`,
`not_active_yet`, `expired`, `exhausted`, `per_user_limit_reached`,
`customer_restricted`).

A provider confirmation that straggles in after a release re-claims the slot
and marks the consumption `late_confirmation` — a budget overrun from that
edge is visible, never silent.

### Household checkout & campaigns (RT-02)

`POST /api/billing/learners/:learnerId/price-preview` accepts a
`campaignCode`; the evaluation happens **inside the signed quote**
(`campaignEvaluation` on the response; `campaign_code`/`campaign_discount_pct`
on the snapshot, covered by the HMAC). Policy — one discount per session,
explained to the buyer:

- a learner **with** a positional household discount keeps it
  (`household_discount_selected`) — the recurring positional discount beats a
  one-time seasonal code;
- a household in the verification hold applies neither
  (`household_pending_verification`);
- otherwise a valid code is selected as a **first-charge** offer
  (`firstChargeDiscountCents` / `renewalNetAmountCents` state both prices),
  and household checkout attaches the campaign's Stripe coupon with the same
  reservation lifecycle as general checkout.

Household checkout sessions never enable Stripe-native promotion-code entry.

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
