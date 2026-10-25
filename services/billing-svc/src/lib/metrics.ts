/**
 * Prometheus-compatible counters for billing-svc. The shared
 * `@aivo/observability` package exposes a tiny in-process registry that
 * `exportMetrics()` serializes for the `/metrics` scrape endpoint.
 *
 * Counter naming follows the `<service>_<noun>_<verb>_total` convention.
 * Labels are kept low-cardinality (event types come from a fixed Stripe
 * set; outcomes are bounded; SKUs would explode, so we don't label them).
 */
import { createCounter } from "@aivo/observability";

export const webhookEventsReceived = createCounter("billing_webhook_events_received_total", [
  "type",
]);

export const webhookEventsDuplicate = createCounter("billing_webhook_events_duplicate_total", [
  "type",
]);

export const webhookEventsStale = createCounter("billing_webhook_events_stale_total", ["type"]);

export const webhookEventsProcessed = createCounter("billing_webhook_events_processed_total", [
  "type",
  "outcome",
]);

export const checkoutSessionsCreated = createCounter("billing_checkout_sessions_created_total", [
  "plan",
]);

export const portalSessionsCreated = createCounter("billing_portal_sessions_created_total");

export const subscriptionStateTransitions = createCounter(
  "billing_subscription_state_transitions_total",
  ["from", "to"],
);

export const tutorEntitlementChanges = createCounter(
  "billing_tutor_entitlement_changes_total",
  ["action"], // grant, revoke, grace
);

// Apple App Store IAP rail. `outcome` is bounded (verified, duplicate,
// rejected, conflict, error); notification `type` comes from Apple's fixed
// NotificationTypeV2 enum.
export const appleVerifications = createCounter("billing_apple_verifications_total", ["outcome"]);

export const appleNotificationsReceived = createCounter(
  "billing_apple_notifications_received_total",
  ["type", "outcome"], // outcome: applied, duplicate, unknown_type, unattributed, error
);

// Google Play Billing rail. `outcome` is bounded (verified, duplicate,
// rejected, conflict, cross_tenant_replay, pending, error); RTDN `type`
// comes from Play's fixed notificationType set (plus "voided"/"test").
export const googleVerifications = createCounter("billing_google_verifications_total", [
  "outcome",
]);

export const googleRtdnReceived = createCounter(
  "billing_google_rtdn_received_total",
  ["type", "outcome"], // outcome: applied, duplicate, revoked, unattributed, unknown_type, error
);

// Server-side acknowledgement of Play purchases (3-day revocation cliff).
// outcome: acked (first attempt), retried (job succeeded later), exhausted
// (cliff passed unacked → ops-alert), error (attempt failed, will retry).
export const googleAcknowledgements = createCounter(
  "billing_google_acknowledgements_total",
  ["outcome"],
);

// AIVO Focus add-on lifecycle log appends. `event` is bounded
// (activated, deactivated, lifecycle_changed).
export const focusAddonLifecycleChanges = createCounter(
  "billing_focus_addon_lifecycle_changes_total",
  ["event"],
);

// Canonical lifecycle enum transitions (all rails). Both `from` and `to`
// come from SUBSCRIPTION_LIFECYCLE_STATUSES — a bounded set.
export const lifecycleTransitions = createCounter(
  "billing_subscription_lifecycle_transitions_total",
  ["from", "to"],
);

export const reconciliationRuns = createCounter("billing_reconciliation_runs_total", ["outcome"]);

export const reconciliationDrift = createCounter(
  "billing_reconciliation_drift_total",
  ["kind"], // status, period_end, payment_method, tutor_item
);

// Coupon lifecycle. `type` is the coupon_type (DISCOUNT, SUBSCRIPTION,
// PROVISIONING) — a fixed, low-cardinality set.
export const couponsCreated = createCounter("billing_coupons_created_total", ["type"]);

export const couponsRedeemed = createCounter("billing_coupons_redeemed_total", ["type"]);

// B15 — request-time ops alerts (kind is the bounded BillingOpsAlertKind set).
export const opsAlertsRaised = createCounter("billing_ops_alerts_raised_total", [
  "kind",
  "severity",
]);

// B15 — plan revocations outside the provider lifecycle. `reason` is
// refunded | dispute_lost | fraud | support; `source` is webhook | admin.
export const planRevocations = createCounter("billing_plan_revocations_total", [
  "reason",
  "source",
]);

// B15 — tutor add-on rows flipped grace_period → expired by the daily job.
export const tutorAddonGraceExpired = createCounter("billing_tutor_addon_grace_expired_total");
