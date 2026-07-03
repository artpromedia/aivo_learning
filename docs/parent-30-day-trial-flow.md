# Parent 30-day trial flow

The lifecycle of a paid-plan trial, from Checkout to conversion, cancellation, plan change, or payment failure. Provider mechanics: `docs/payment-provider-trial-integration.md`; webhook/state mapping: `docs/subscription-webhook-idempotency.md`; entry UX: `docs/parent-signup-plan-selection.md`.

## States

Internal truth is `subscriptions.stripe_status` (lowercase Stripe mirror) plus `payment_status`; the legacy enum (`TRIALING`/`ACTIVE`/`PAST_DUE`/`CANCELLED`) is kept consistent. The product-level states map as:

| Product state | Internal representation |
|---|---|
| plan_selected | Free: audit event only. Paid: Checkout session created (no row yet). |
| trialing | `stripe_status = trialing`, `trial_started_at`/`trial_ends_at` set, `payment_status = NULL` (nothing charged), `trial_consented_at` recorded |
| trial_cancelled | `cancel_at_period_end = true` while trialing (ends at trial end, never invoiced) → `canceled` |
| trial_expired (no card) | `stripe_status = paused` → enum `PAST_DUE`; entitlements = Free floor |
| active | `stripe_status = active`, `payment_status = paid` (after the consented first charge) |
| past_due / payment_failed | `stripe_status = past_due` / `payment_status = failed`; access continues through the dunning grace window (`AIVO_PAST_DUE_GRACE_POLICY`) |
| cancelled / expired | `canceled`; entitlements = Free floor |
| downgraded_to_free | Any lapsed consumer state — the resolver returns the Free plan with `downgradedFromPlanId` set |
| grace_period | past_due within the grace policy; tutor add-ons also carry a 7-day grace on cancellation |

## During the trial

- **Full plan access**: entitlements resolve from the trialing subscription exactly as active (trialing is an active status for access).
- **Not charged**: `payment_status` stays NULL; the dashboard shows "Free until {trial end}" and "First charge {date}", never a fabricated payment state.
- **Visible**: the parent dashboard billing tab shows the trial badge, end date, card on file (brand/last4 with the no-charge-until note), cancel CTA ("Cancel before {date} and you won't be charged"), and change-plan controls. `GET /api/billing/subscription/:tenantId` carries `trialEndsAt`, `trialStartedAt`, `trialConsentedAt`.
- **Reminder**: the daily `billing.daily-trial-ending-reminders` batch emails once within 3 days of trial end (latched + comms-deduped).
- **Cancel** (`POST …/cancel`) → confirmation email with the effective date and "you will not be charged"; resumable until then (`POST …/resume`).
- **Change plan** (`POST …/plan-change`, consent required) → Pro⇄Premium switch preserving the trial clock; plan-changed email on the webhook confirmation.
- **Limits enforced**: learner caps and (on Free) tutor/minute limits are the selected plan's, never inherited from another tier.

## At trial end

1. **Card + consent present** (the only way a trial starts today): Stripe invoices automatically → `trialing → active` → `parent.trial_converted` email ("your first charge has been made"), `billing.subscription.trial_converted` audit.
2. **Charge fails**: `invoice.payment_failed` → `payment_status = failed`, `billing.payment.failed` audit, dunning email with update-card CTA; Stripe retries per its schedule; access follows the grace policy; terminal failure lands on the Free floor.
3. **No card** (defensive; paused end-behavior): subscription pauses → `PAST_DUE` → Free floor + "add a payment method" recovery via the portal.
4. **Cancelled beforehand**: ends at trial end with no invoice; `parent.subscription_ended` (trial copy) confirms; the family continues on Free.

**In every exit path, learners, progress, brain state, assessments, and IEP data are untouched** — only entitlement resolution changes, and never below the Free floor for consumer tenants.

## Abuse guards

One 30-day trial per tenant (any prior Stripe subscription suppresses `trial_period_days` on re-checkout); per-learner checkout idempotency; consent required and durable; webhook replay/ordering protection per `docs/subscription-webhook-idempotency.md`.

## Tests

`services/billing-svc/tests/trial-lifecycle.test.ts` (trial persistence + consent, conversion exactly-once, cancel/ended/payment-failed notices, paused mapping), `trial-ending-reminder.test.ts`, `subscription-confirmation.test.ts`, `plans-rbac.test.ts`, `packages/billing-entitlements/tests` (downgrade floor), `e2e/tests/billing-trial-free-plan.spec.ts`.
