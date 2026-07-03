# Subscription webhook idempotency

How Stripe webhook events map onto internal subscription/entitlement state without duplicates, regressions, or double-sent notifications. Receiver: `services/billing-svc/src/routes/webhooks.ts` (`POST /api/billing/webhooks/stripe`).

## Defense layers

1. **Signature verification** — `stripe.webhooks.constructEvent` over the raw body with `STRIPE_WEBHOOK_SECRET`; invalid signatures 400.
2. **Event-id dedup** — every event inserts into `stripe_webhook_events` (primary key = Stripe event id) with `onConflictDoNothing`; a redelivered id is acknowledged without re-processing. `processed_at`/`error` bookkeeping lets reconciliation find stuck events.
3. **Out-of-order guard** — subscription and invoice rows carry `last_stripe_event_at` (from `event.created`); a handler skips writes older than what's already applied, so a retry-storm's stale `past_due` can't clobber a newer `active`.
4. **Handler-level natural keys** — every side effect that must happen at most once is keyed by the thing itself, so even a *processed twice* event (idempotency-row insert failure falls through by design — better to double-process than drop) converges:
   - `subscription_confirmation:{subId}` — one confirmation whether `checkout.session.completed` or `customer.subscription.created` lands first.
   - `trial_converted:{subId}` — one conversion notice per subscription.
   - `payment_failed:{invoiceId}` — one dunning notice per invoice, however many times Stripe retries delivery.
   - `cancel_scheduled:{subId}:{effectiveAt}`, `subscription_ended:{subId}`, `plan_changed:{subId}:{toPlan}:{eventCreated}`, `pm_added:{paymentMethodId}`.
   These are `billing_outbox_events.idempotency_key` unique-index inserts (`onConflictDoNothing`), and comms-svc applies the same keys again as email `dedupeKey`s and in-app-notification guards — duplicate-proof under at-least-once outbox delivery.
5. **Daily reconciliation** — `billing.daily-stripe-reconciliation` walks local subscriptions against Stripe and repairs drift if a webhook was dropped entirely.

## Event → state mapping

| Stripe event | Internal effect |
|---|---|
| `checkout.session.completed` | Linkage row (tenant ↔ customer ↔ subscription) recorded as **trialing** with consent metadata — never `active`/`paid` (nothing was charged). |
| `customer.subscription.created/updated/paused/resumed` | Upsert: plan resolved **from the billed price id first** (`getPlanForPriceId`), metadata fallback; `trial_start`/`trial_end` persisted; consent (`aivo_terms_accepted_at` + version) persisted once, never nulled by later events; `paused` maps to `PAST_DUE` (entitlements → Free floor). Transition `trialing→active` fires the conversion notice; a plan change fires the plan-changed notice; a `cancel_at_period_end` flip fires the cancellation confirmation. |
| `customer.subscription.deleted` | Status `CANCELLED`; add-ons to grace; subscription-ended notice (trial-cancel copy when it was trialing). Learner data untouched; access continues on the Free floor. |
| `invoice.paid` / `payment_succeeded` / `finalized` | Invoice mirror + cache upsert; `payment_status = paid`. |
| `invoice.payment_failed` | Invoice mirror; `payment_status = failed`; `billing.payment.failed` audit; dunning notice with update-card CTA. |
| `customer.subscription.trial_will_end` | Stamps `trial_will_end_notified_at` + refreshes `trial_ends_at` for the countdown. The reminder email itself is the daily batch's job (`trial_ending_reminder_sent_at` latch + comms `trial_ending:{subId}:{trialEnd}` dedupe). |
| `payment_method.attached` | Card brand/last4 mirrored; card-saved notice (with no-charge-until copy during trial). |

## `payment_status` semantics

`paymentStatusFor(stripeStatus)`: `trialing`/`paused`/`incomplete` → `null` (nothing charged — the old code claimed `"paid"` during trials), `past_due`/`unpaid` → `failed`, live states → `paid`.

## Tests

`services/billing-svc/tests/webhooks.test.ts` (dispatch, status/payment mapping), `tests/trial-lifecycle.test.ts` (DB-backed: trialing persistence + consent, conversion exactly-once under replay, cancel/deleted/payment-failed notices, paused mapping), `tests/subscription-confirmation.test.ts` (two entry points collapse to one email).
