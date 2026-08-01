# AIVO Focus add-on — billing domain (server)

AIVO Focus is a **per-learner add-on** ($9.99/learner/month, `ADDON_CATALOG`
in `@aivo/billing-entitlements` — the only place the price lives). It is
**never a plan**: `focus` is not a `PlanId`, never appears in
`subscriptions` / `learner_plan_assignments`, and never changes tutors,
subjects, weekly minutes, collaboration seats, or learner creation.
Cancelling Focus never cancels Pro/Premium and vice versa.

## Canonical state

`focus_addon_subscriptions` (packages/db `focus-billing.ts`,
drizzle/0193) — one row per add-on subscription, all three rails converge:

| Rail   | Identity column (replay-unique)  | Out-of-order guard        |
|--------|----------------------------------|---------------------------|
| Stripe | `stripe_subscription_id`         | `last_stripe_event_at`    |
| Apple  | `apple_original_transaction_id`  | `last_apple_signed_date`  |
| Google | `google_purchase_token`          | `last_google_event_time`  |

Cross-rail invariant: partial unique `focus_addon_subs_live_unique` — at
most **one live row per (tenant, learner, add_on_id)** (live = pending,
active, grace, billing_retry, on_hold, paused). Purchasing on rail B while
rail A holds a live row answers 409
`ADDON_ALREADY_ACTIVE_OTHER_ORIGIN` + `managedOn` ("managed on <origin>").

Statuses are `@aivo/focus-contract` `AddOnSubscriptionStatus`. Granting =
`ADDON_GRANTING_STATUSES` (active, grace, billing_retry) — grace/retry
never punish the learner; pending/on_hold/paused hold the slot but **never
grant** (and pending never enables enforcement claims). `cancel_at_period_end`
is a flag, not a status: access continues to period end. Refund/revoke turn
the entitlement off immediately.

## Rails (services/billing-svc)

- **Stripe** — `POST /api/billing/learners/:learnerId/addons/focus/checkout`
  (parent/admin/tenant scope, `termsAccepted` required, idempotency key
  `checkout:addon:{tenant}:{addOn}:{user}:{learner}`, metadata
  `aivo_tenant_id` / `aivo_learner_id` / `aivo_addon_id=focus` /
  `aivo_purchase_kind=addon` / `aivo_catalog_version`; `STRIPE_PRICE_FOCUS`
  from env — 503 fail-closed when unset, no fallback to any plan price).
  Webhooks (`routes/webhooks.ts`) detect add-on subscriptions by price id →
  `getAddOnForPriceId` (metadata fallback) and project them onto the add-on
  domain **before** the plan pipeline — the `plan: "family"` fallback can
  never mint a plan from an add-on. `invoice.payment_failed` → billing_retry
  (kept granted); `invoice.paid` → active; `charge.refunded` → refunded;
  `customer.subscription.deleted` → expired (period end) / canceled (early).
  `/cancel`, `/resume`, `/portal` are Stripe-origin only (409 + `managedOn`
  otherwise — manage on the owning rail, design F7).
- **Apple** — `POST /api/billing/apple/verify|restore` accept `addOnId`
  (mutually exclusive with `planId`; `learnerId` required — validated against
  the tenant). `aivo.focus.monthly` resolves through
  `entitlementForStoreProductId` / `appleProductIdForAddOn`
  (`@aivo/mobile-store-contract`, override `APPLE_PRODUCT_FOCUS`). ASN
  notifications for add-on products route to the add-on handler (attribution
  strictly from the purchase-time binding; `notificationUUID` dedup shared
  with the plan rail). Restore re-links the SAME origin only and never
  invents a learner mapping.
- **Google** — `POST /api/billing/google/verify|restore` accept `addOnId`
  symmetrically (`GOOGLE_PRODUCT_FOCUS` override). Server acknowledges AFTER
  the durable entitlement write; ack failure never fails the request — ack
  bookkeeping lives on the focus row (`ack_state` …) and
  `billing.google-ack-retry` scans it with the same 3-day cliff + paging as
  the plan ledger. RTDN tokens bound in the add-on domain route to the
  add-on handler (verify-then-write, REVOKED/VOIDED overrides).

## Resolver

`GET /api/billing/learners/:learnerId/addons/focus` (learner-billing
`scopeLearner` role model; learners can read, never purchase/cancel) returns
`FocusEntitlementResolution` (`@aivo/focus-contract`):

1. consumer live row in a granting status → `consumer_active` /
   `consumer_grace`, `source` = rail, `validUntil` = grace end ?? period end;
2. **explicit** enterprise inclusion → `enterprise_contract` / `contract`.
   Inclusion is an `enterprise_contract_entitlements` row with
   `entitlement_type='addon'` + `add_on_id='focus'` on a live contract the
   learner holds a seat on (seat assignment or enterprise plan assignment).
   `plan=enterprise` alone grants **nothing**; provision via
   `POST/DELETE /api/internal/focus-addons/contract-entitlements`
   (INTERNAL_SERVICE_TOKEN);
3. else the `FOCUS_ENTITLEMENT_DENIED` shape (fail closed).

`device_included` (Aivo Pad) is resolved by the web device domain ON TOP of
this result — never a fabricated subscription row here.

## Event publication seam (decision)

billing-svc does not share the web BFF's in-process event spine, so
`focus.addon.activated` / `deactivated` / `lifecycle_changed`
(`FOCUS_DOMAIN_EVENTS`) are published as an **append-only table +
cursor poll API**: every real state change appends `focus_addon_events`
(monotone `seq`), and the web BFF projector polls
`GET /api/internal/focus-addons/events?afterSeq=N&limit=…`
(INTERNAL_SERVICE_TOKEN) to project `focus_addon_entitlements` exactly-once
by cursor. Webhook redelivery is deduped upstream
(`stripe_webhook_events` / `apple_notification_events` /
`google_play_notification_events`) and out-of-order rail events never
append, so the log carries only real transitions.

## Env / deploy

`STRIPE_PRICE_FOCUS`, `APPLE_PRODUCT_FOCUS`, `GOOGLE_PRODUCT_FOCUS` —
billing-svc `.env.example`, `infra/helm/aivo-service/values-{staging,production}.yaml`,
`scripts/check-billing-env.mjs` (P1 in production when Stripe is configured
but the Focus price is not — the rail simply stays off, fail-closed).
Store identity is pinned in `@aivo/mobile-store-contract`
(`aivo.focus.monthly`, own App Store subscription group, Play base plan
`monthly`) and audited by `scripts/check-mobile-store-identity.mjs`.

## Tests

`services/billing-svc/tests/focus-addons.test.ts` (routes, all rails,
cross-rail, replay, lifecycle, resolver, base-plan independence) and
`tests/focus-addon-schema.test.ts` (DB-backed constraint proof).
