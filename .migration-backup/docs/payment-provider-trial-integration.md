# Payment provider (Stripe) trial integration

How the 14-day parent trial maps onto Stripe, with no card required to start and no charge during the trial. Provider code: `services/billing-svc/src/lib/stripe.ts`; webhook mapping: `docs/subscription-webhook-idempotency.md`.

## Card policy (unambiguous)

**Paid-plan trials do not require a card to start. Nothing is charged during the 14 days. Free requires no card, ever.** This is catalog-encoded (`trialDays: 14`, `requiresPaymentMethodForTrial: false` on Pro/Premium, catalog v2026-08-15.1) and enforced by Checkout (`payment_method_collection: "if_required"` for trial checkouts; `"always"` only when no trial applies, e.g. a household that already had a provider subscription). If no card is on file at trial end the subscription pauses. All marketing/help copy states this same policy.

## Checkout session

`POST /api/billing/checkout/session` (parent-authenticated, tenant-scoped) → Stripe-hosted Checkout:

- `mode: subscription`, price from `STRIPE_PRICE_PRO`/`STRIPE_PRICE_PREMIUM` env (fail-loud 503 when unset — no fallback to the legacy family price).
- `trial_period_days` from the catalog (`14`), **suppressed on repeat purchases**: any prior Stripe subscription for the tenant disqualifies a second free trial (cancel-then-recheckout mints no new trial).
- `trial_settings.end_behavior.missing_payment_method: "pause"` — if no card is on file at trial end (possible because trials start without one), the subscription pauses (maps internally to `PAST_DUE`; entitlements drop to the Free floor) instead of charging or silently lapsing.
- **Consent**: the route rejects without `termsAccepted: true`; acceptance is stamped onto subscription metadata (`aivo_terms_accepted_at`, `aivo_terms_version` = catalog version) and persisted by the webhook onto `subscriptions.trial_consented_at` — durable, queryable proof the parent agreed to the auto-conversion charge.
- **Idempotency**: `checkout:plan:{tenant}:{plan}:{user}:{learner}` — a second learner's checkout can never reuse the first learner's cached session.
- Metadata carries `aivo_tenant_id`, `aivo_plan_id`, `aivo_learner_id`, selected subjects, and campaign attribution; `allow_promotion_codes: true` keeps coupon/promo compatibility.

## During the trial

- Parent may **add/update the card** (Billing Portal session or the payment-method flows) — mirrored by `payment_method.attached` with a "you won't be charged until {trial end}" notice.
- Parent may **cancel**: `POST /api/billing/subscription/:tenantId/cancel` sets `cancel_at_period_end`; during a trial that means the subscription ends at trial end with **no invoice ever issued**. `POST …/resume` reverses it before the date.
- Parent may **change plan**: `POST /api/billing/subscription/:tenantId/plan-change` (`{planId: "pro"|"premium", termsAccepted: true}`) swaps the subscription item price — Stripe preserves `trial_end`, so the trial clock survives the switch; metadata and the local row update together.
- Reminders: the daily trial-ending batch emails once inside the 3-day window (latched).

## Conversion, failure, and the floor

At trial end, if a payment method is on file, Stripe invoices automatically (consent was recorded at checkout). If none was ever added, nothing is charged: the subscription pauses (see above) and the family keeps Free-floor access until a card is added. `trialing → active` fires the conversion notice; a failed first charge follows the standard dunning path (`invoice.payment_failed` → parent notice + `past_due` grace per `AIVO_PAST_DUE_GRACE_POLICY`); terminal lapse or deletion lands the family on the **Free floor** (Sage + Nova, 60 min/week) with all learner data preserved.

## Environment

| Variable | Purpose |
|---|---|
| `STRIPE_SECRET_KEY` / `STRIPE_WEBHOOK_SECRET` / `STRIPE_PUBLISHABLE_KEY` | Provider credentials (TEST keys outside production). |
| `STRIPE_PRICE_PRO`, `STRIPE_PRICE_PREMIUM` | Required self-serve prices; must match catalog amounts. |
| `STRIPE_PRICE_FAMILY` | Legacy grandfathered subscribers only. |
| `APP_BILLING_SUCCESS_URL` / `APP_BILLING_CANCEL_URL` / `STRIPE_CUSTOMER_PORTAL_RETURN_URL` | Checkout/portal return targets (defaults). |
| `BILLING_RETURN_URL_ORIGINS` | Optional extra first-party origins for caller-supplied return URLs. A caller's `successUrl` / `cancelUrl` / `returnUrl` is used only when its origin is in `CORS_ORIGINS` (else `APP_URL`), `WEB_APP_URL`, the defaults' origins or this list, and is https in staging/production; otherwise the default applies (`src/lib/return-urls.ts`). |
| `APP_BASE_URL` | Deep links inside lifecycle emails. |

Test mode: with no Stripe keys the service boots and every provider route answers an honest 503 (`StripeNotConfiguredError`) — no fake success paths. Webhook + lifecycle behavior is covered by DB-backed tests that dispatch synthesized Stripe events (`tests/trial-lifecycle.test.ts`), so no real cards are ever charged by CI.
