# Stripe live-mode runbook (apps/web self-contained topology)

Operator guide for flipping the web app's billing from Stripe **test** mode to
**live** mode. Everything below is grounded in what the code actually reads —
file paths are cited so you can verify each claim.

**Scope.** This runbook covers the `apps/web` BFF billing fallback — the
topology where `BILLING_SVC_URL` is **unset** and the web app talks to Stripe
directly. In the primary topology, checkout/webhooks run through
`services/billing-svc` (its Stripe webhook is `POST /api/billing/webhooks/stripe`,
`services/billing-svc/src/routes/webhooks.ts`) and that service has its own env
contract (`services/billing-svc/.env.example`). Product, price, tax, and
Customer-Portal configuration happens **in the Stripe Dashboard, not in this
repo** — the repo only consumes the resulting ids and keys.

**Production (primary topology).** The live Stripe webhook endpoint is
`https://app.aivolearning.com/api/billing/webhooks/stripe` (billing-svc),
pinned to API version `2025-01-27.acacia` (the version
`services/billing-svc/src/lib/stripe.ts` sends) and subscribed to exactly the
event types `dispatch()` in `services/billing-svc/src/routes/webhooks.ts`
handles. Its signing secret is `STRIPE_WEBHOOK_SECRET` in Vault
`secret/aivo-prod/billing`; the price ids and default return URLs are in
`infra/helm/aivo-service/values-production.yaml`.

---

## 1. Required environment variables

Values are examples of **format only** — never commit real values.

| Variable | Example format | Where consumed |
| --- | --- | --- |
| `STRIPE_SECRET_KEY` | `sk_live_…` (or restricted `rk_live_…`) | `apps/web/src/server/services/billing/gateways.ts` (`StripeGateway.charge` — **throws in production when unset**); `apps/web/src/app/api/billing/checkout/session/route.ts` (creates Checkout Sessions via the Stripe REST API); `apps/web/src/app/api/billing/portal/session/route.ts` (creates Billing-Portal sessions) |
| `STRIPE_WEBHOOK_SECRET` | `whsec_…` | `apps/web/src/server/services/billing/gateways.ts` (`StripeGateway.verifyWebhook` → `parseWebhook` — verifies the `Stripe-Signature` header; **fail-closed in production when unset**) |
| `STRIPE_PRICE_PRO` | `price_…` | `priceIdForPlan()` in `apps/web/src/app/api/billing/checkout/session/route.ts` — Price for the "pro" plan |
| `STRIPE_PRICE_PREMIUM` | `price_…` | same file — Price for the "premium" plan |
| `STRIPE_PRICE_PRO_ANNUAL` / `STRIPE_PRICE_PREMIUM_ANNUAL` | `price_…` | billing-svc `getPriceIdForPlanInterval()` in `services/billing-svc/src/lib/stripe.ts` (primary topology) — annual Prices for household checkout; **no fallback to the monthly price** |
| `STRIPE_COUPON_HOUSEHOLD_15` / `_25` / `_35` / `_40` | Stripe coupon id | billing-svc `getHouseholdCouponIdForPercent()` (same file) — one percent-off-forever coupon per non-zero household discount tier; household checkout **fails closed** without the coupon for the learner's position. Read only while the graduated ladder is on (`AIVO_FEATURE_HOUSEHOLD_DISCOUNT_POLICY`; absent resolves **off** in production) |
| `RTDN_PUSH_TOKEN` | random, 16+ chars | billing-svc Google Play RTDN push secret (`?token=` on the Pub/Sub push URL, `services/billing-svc/src/routes/google-play.ts`). **Optional** — every notification is re-verified against the Play API before any write |
| `STRIPE_PRICE_FAMILY` | `price_…` | legacy grandfathered family price only (`services/billing-svc/src/routes/seats.ts`) — **not a fallback** for Pro/Premium; neither checkout path reads it for them. It is also the only provider price the platform-admin plan change (`POST /api/billing/:tenantId/plan/change`) resolves: for a tenant with a live Stripe subscription every other target plan, enterprise included, is refused with `409 provider_price_required`, and an unset key or failed Stripe update is a `503` that writes nothing (see the plan-change note below) |
| `APP_URL` (or `NEXT_PUBLIC_APP_URL`) | `https://app.example.com` | `appBaseUrl()` in both `checkout/session/route.ts` and `portal/session/route.ts` — base for Stripe success/cancel/return URLs; falls back to the request origin when unset |
| `BILLING_SVC_URL` | `http://billing-svc:3000` | topology switch (`apps/web/src/lib/services/registry.ts`, `apps/web/src/lib/api/index.ts`). **Leave unset** for the self-contained topology this runbook covers |

Notes:

- The web app does **not** read a publishable key (`NEXT_PUBLIC_STRIPE_*` /
  `STRIPE_PUBLISHABLE_KEY` appear nowhere in `apps/web/src`) — Checkout is a
  server-created redirect, not Stripe.js. If your secret manager provisions a
  publishable key anyway (the billing-svc templates do), keep its `pk_live_` /
  `pk_test_` mode consistent with the secret key; the preflight cross-checks it.
- Price ids (`price_…`) and Product ids (`prod_…`) carry **no** test/live
  prefix. A test-mode Price id does not exist in live mode — you must create
  live Prices and re-set every `STRIPE_PRICE_*` variable at cutover.
- **Platform-admin plan change never diverges from Stripe.**
  `POST /api/billing/:tenantId/plan/change` (billing-svc `seats.ts`) writes
  `subscriptions.plan` / `seat_pools.planId` only after Stripe confirms the
  price swap. It answers `404 subscription_not_found` when the tenant has no
  subscription row; `409 provider_price_required` when the tenant has a live
  Stripe subscription and the target plan has no provider price here (every
  plan except `family` with `STRIPE_PRICE_FAMILY` set — so enterprise, pro,
  premium and free); `503 provider_unconfigured` when no Stripe key is set;
  and `503 provider_update_unconfirmed` with `reconciliationRequired: true`
  when the Stripe call fails (reconcile against the Stripe dashboard before
  retrying; a retry reuses the same Stripe idempotency key). None of these
  writes a local row or a `billing.plan.changed` audit. Enterprise has no
  Stripe price and no `STRIPE_PRICE_*` variable makes it pass: it is a
  database-only contract change **only** for a tenant whose latest
  subscription row has no `stripe_subscription_id`. A Stripe-billed tenant
  cannot be moved to enterprise through this route at all — cancelling its
  Stripe subscription does not clear `stripe_subscription_id`, so the change
  stays refused; that move needs a deliberate billing-ops procedure, not this
  route.

## 2. Creating the webhook endpoint

The web app's Stripe webhook receiver is
`apps/web/src/app/api/billing/webhook/[gateway]/route.ts`. For Stripe the
production URL is:

```
POST https://<your-host>/api/billing/webhook/stripe
```

(Note: `webhook`, singular — billing-svc's endpoint is `…/webhooks/stripe`,
plural. Do not mix them up.)

In the Stripe Dashboard → **Developers → Webhooks → Add endpoint**, register
that URL and subscribe to exactly the event types the handler processes
(`parseStripeEvent` in `apps/web/src/server/services/billing/gateways.ts`):

| Event type | Handler behavior |
| --- | --- |
| `checkout.session.completed` | intent → `succeeded` (unless `payment_status` is `"unpaid"`); activates the learner's plan / tutor add-on |
| `checkout.session.async_payment_succeeded` | intent → `succeeded` (same guard) |
| `checkout.session.expired` | intent → `failed` |
| `checkout.session.async_payment_failed` | intent → `failed` |

Any other event type returns `400 WEBHOOK_REJECTED` (the parser returns `null`
— a harmless no-op), but subscribing to only these four keeps the endpoint's
delivery stats clean and avoids Stripe eventually disabling the endpoint for
persistent failures.

After creating the endpoint, copy its signing secret (`whsec_…`) into
`STRIPE_WEBHOOK_SECRET`. Signature verification (`verifyStripeSignature`,
gateways.ts) is the real Stripe scheme: HMAC-SHA256 over `"<t>.<rawBody>"`, a
300-second replay tolerance, and acceptance of multiple `v1=` signatures — so
**secret rotation is zero-downtime**: roll the secret in the Stripe dashboard,
then update the env var within Stripe's overlap window.

## 3. Test → live cutover checklist

1. **Stripe Dashboard (live mode):** create the live Products/Prices for the
   pro/premium plans; configure the Customer Portal (live mode has its own
   portal configuration). Dashboard work — nothing in the repo changes.
2. **Keys:** set `STRIPE_SECRET_KEY=sk_live_…` in the production secret store.
   Never place a live key in any non-production environment.
3. **Prices:** set `STRIPE_PRICE_PRO` / `STRIPE_PRICE_PREMIUM` and
   `STRIPE_PRICE_PRO_ANNUAL` / `STRIPE_PRICE_PREMIUM_ANNUAL` to the
   **live-mode** `price_…` ids from step 1. There is no shared fallback:
   `STRIPE_PRICE_FAMILY` is the legacy grandfathered price only.
4. **Webhook secret rotation:** create (or re-use) the **live-mode** webhook
   endpoint per section 2 — live mode has a *different* `whsec_…` than test
   mode — and set `STRIPE_WEBHOOK_SECRET` to it.
5. **Preflight:** run in the production environment (or with its env loaded):

   ```
   node scripts/check-billing-env.mjs
   ```

   Then run it again with the household discount ladder switched on, as the
   ladder rollout will configure production (the flag is dark in production
   until then, so the first run does not check the household coupons):

   ```
   AIVO_FEATURE_HOUSEHOLD_DISCOUNT_POLICY=true node scripts/check-billing-env.mjs
   ```

   Both runs must pass before the flag is flipped in production.

   It prints presence/mode/length-class only (never values) and exits non-zero
   on any P0: missing secret key or webhook signing secret in production
   (billing-svc refuses to boot without either), test-mode key in production,
   a publishable/secret mode mismatch, a missing per-plan monthly or annual
   price in production, or — while the household discount ladder is on — a
   missing household coupon. Fix every P0, review every P1 (malformed
   `whsec_`, missing Focus add-on price, missing or weak `RTDN_PUSH_TOKEN`,
   malformed ids) before cutover. `--json` is available for CI; `--selftest`
   checks the preflight's own rules against built-in fixtures.
6. **Deploy / restart** so the new env is picked up.
7. **First-live-transaction smoke test:**
   - Sign in as a parent, start an upgrade → `POST /api/billing/checkout/session`
     must return a `checkoutUrl` (not 503) and the redirect must land on a
     Stripe page **without** the "TEST MODE" banner.
   - Complete checkout with a real card (the pro/premium plans start a 30-day
     card-required trial — `subscription_data[trial_period_days]` in
     `checkout/session/route.ts` — so no immediate charge is expected).
   - Stripe Dashboard → Webhooks → the endpoint: the `checkout.session.completed`
     delivery must show **200**. A 400 here means a signature/secret mismatch.
   - Verify reconciliation: the `payment_intents` row keyed on the session id
     (`gateway_ref = cs_…`) moved from `pending` to `succeeded` and the
     learner's plan activated (spine event `BILLING_PLAN_ACTIVATED`, emitted by
     `apps/web/src/server/services/billing/checkout.ts`).
   - Open **Manage billing** → `POST /api/billing/portal/session` must return a
     live Billing-Portal URL (not 503/404).
8. **Refund path:** issue the refund/cancellation for the smoke-test
   subscription in the Stripe Dashboard. Honest scope note: the web handler
   does **not** process `charge.refunded` / `customer.subscription.deleted`
   (they are outside the four handled event types), so entitlement teardown
   after a manual refund is an operator action (or handled by billing-svc in
   the primary topology). Confirm the customer/subscription state in the
   dashboard afterwards.

## 4. How the app behaves when misconfigured (fail-loud, by design)

| Misconfiguration | Behavior (with citation) |
| --- | --- |
| `STRIPE_SECRET_KEY` unset, `NODE_ENV=production` | `StripeGateway.charge` **throws** `"STRIPE_SECRET_KEY is required in production"` (`gateways.ts`); `POST /api/billing/checkout/session` → **503 `CHECKOUT_UNCONFIGURED`**; `POST /api/billing/portal/session` → **503 `PORTAL_UNCONFIGURED`**. Never a fake success. |
| `STRIPE_SECRET_KEY` unset, non-production | Deterministic sandbox seam (`sandboxAllowed()` in `gateways.ts`) — charges "succeed" with `sbx_…` refs; the BFF checkout/portal fallbacks still 503. |
| Price unset for a purchased plan | `POST /api/billing/checkout/session` → **503 `STRIPE_PRICE_UNCONFIGURED`** with the exact env var to set. |
| Stripe API rejects session creation (bad key, bad price) | **502 `STRIPE_CHECKOUT_FAILED`**; a `failed` payment intent is persisted so the broken provider is visible in billing history. |
| `STRIPE_WEBHOOK_SECRET` unset, `NODE_ENV=production` | `parseWebhook` **fail-closes** (`gateways.ts`): every webhook is rejected → **400 `WEBHOOK_REJECTED`** and `[billing] webhook rejected: signing secret is not configured in production` is logged. Unsigned events are never trusted in production. Consequence: paid checkouts stay `pending` forever — this is why the preflight flags the missing secret. |
| Invalid / stale / tampered `Stripe-Signature` | Rejected (constant-time compare + 300 s replay tolerance, `verifyStripeSignature` in `gateways.ts`) → **400 `WEBHOOK_REJECTED`**. Covered by tests `apps/web/src/server/__tests__/billing.test.ts` (F-32 production fail-closed, F-33 signature scheme). |

## 5. Quick reference

- Preflight: `node scripts/check-billing-env.mjs` (add `--json` for CI;
  `--selftest` verifies its rules).
- Webhook URL: `https://<host>/api/billing/webhook/stripe`.
- Handled events: `checkout.session.completed`,
  `checkout.session.async_payment_succeeded`, `checkout.session.expired`,
  `checkout.session.async_payment_failed`.
- Webhook route: `apps/web/src/app/api/billing/webhook/[gateway]/route.ts` →
  `handleWebhook` (`apps/web/src/server/services/billing/checkout.ts`) →
  `StripeGateway.verifyWebhook` (`apps/web/src/server/services/billing/gateways.ts`).
