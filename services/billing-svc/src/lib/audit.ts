/**
 * Billing-svc audit-event emitter. Wraps `appendAudit` so every
 * lifecycle change writes a row into the hash-chained `audit_events`
 * stream and surfaces in admin audit dashboards alongside other
 * tenant-scoped activity.
 *
 * The emitter is fire-and-forget at the call site: errors are logged
 * but never propagate, because losing the audit trail is preferable to
 * failing a real customer-facing operation. Reconciliation will pick
 * up state drift either way.
 */
import { auditEvents } from "@aivo/db";
import { appendAudit } from "@aivo/db";
import type { Logger } from "@aivo/observability";

export type BillingAuditEventType =
  | "family.trial_started"
  | "billing.subscription.created"
  | "billing.subscription.updated"
  | "billing.subscription.canceled"
  | "billing.subscription.cancel_scheduled"
  | "billing.subscription.resumed"
  | "billing.subscription.trial_will_end"
  | "billing.checkout.created"
  | "billing.checkout.completed"
  | "billing.portal.created"
  | "billing.plan.changed"
  | "billing.addon.attached"
  | "billing.addon.detached"
  | "billing.payment.method_attached"
  | "billing.payment.failed"
  | "billing.payment.recovered"
  | "billing.invoice.paid"
  // The invoice mirror was updated by an event that is not a payment or a
  // payment failure (invoice.finalized, or an event whose invoice state
  // contradicts its name). No payment or entitlement state changed.
  | "billing.invoice.finalized"
  | "billing.invoice.failed"
  | "billing.entitlement.granted"
  | "billing.entitlement.revoked"
  | "billing.reconciliation.drift"
  | "billing.seats.allocated"
  | "billing.seats.allocation_superseded"
  | "billing.seats.allocation_inconsistent"
  // RT-08: a commercially authorized sales order minted the pool capacity.
  | "billing.seats.pool_provisioned"
  // J1: per-learner enterprise/sponsor seat lifecycle, seat requests & vouchers.
  | "billing.seats.learner_assigned"
  | "billing.seats.learner_revoked"
  | "billing.seat_request.approved"
  | "billing.seat_request.denied"
  | "billing.sponsor.vouchers_issued"
  | "billing.sponsor.voucher_redeemed"
  | "billing.sponsor.renewal_requested"
  | "billing.overage"
  | "billing.coupon.created"
  | "billing.coupon.disabled"
  | "billing.coupon.redeemed"
  | "billing.coupon.reserved"
  | "billing.coupon.consumed"
  | "billing.coupon.released"
  | "billing.pilot.provisioned"
  | "billing.subscription.plan_changed_demo"
  | "billing.subscription.payment_method_updated_demo"
  // Parent trial lifecycle (30-day trial, consented auto-conversion).
  | "billing.subscription.trial_converted"
  | "billing.subscription.plan_changed"
  | "billing.subscription.plan_change_requested"
  | "billing.free.activated"
  // F6 — full service cost (finance-only period ledger; no learner data).
  | "billing.service_cost.policy_declared"
  | "billing.service_cost.provider_record_imported"
  | "billing.service_cost.period_created"
  | "billing.service_cost.components_recorded"
  | "billing.service_cost.period_closed"
  // Apple App Store IAP rail (Workstream 4 / PR3-P1-03).
  | "billing.apple.transaction_verified"
  | "billing.apple.transaction_restored"
  | "billing.apple.notification_applied"
  | "billing.apple.entitlement_revoked"
  // Google Play Billing rail (Workstream 4, Android store release).
  | "billing.google.transaction_verified"
  | "billing.google.transaction_restored"
  | "billing.google.notification_applied"
  | "billing.google.entitlement_revoked"
  | "billing.google.replay_blocked"
  | "billing.google.acknowledged"
  | "billing.google.ack_retry_exhausted"
  // AIVO Focus per-learner add-on (all three rails converge on
  // focus_addon_subscriptions; never the plan pipeline).
  | "billing.focus.checkout_created"
  | "billing.focus.addon_verified"
  | "billing.focus.addon_restored"
  | "billing.focus.notification_applied"
  | "billing.focus.addon_revoked"
  | "billing.focus.cancel_scheduled"
  | "billing.focus.resumed"
  | "billing.focus.portal_opened"
  | "billing.focus.cross_origin_blocked"
  | "billing.focus.replay_blocked"
  | "billing.focus.acknowledged"
  | "billing.focus.contract_entitlement_provisioned"
  | "billing.focus.contract_entitlement_removed"
  // Per-learner subscription model (canonical 4-plan).
  | "learner.plan_assigned"
  | "learner.plan_upgraded"
  | "learner.plan_downgrade_scheduled"
  | "learner.sponsor_sharing_consented"
  | "learner.sponsor_sharing_revoked"
  // A paid assignment's unregistered plan_version was restamped from its
  // purchase record (routes/offers.ts reconciliation backfill).
  | "learner.plan_version_reconciled"
  | "learner.subject_selected"
  | "learner.subject_removed"
  | "learner.upgrade_requested"
  | "parent.upgrade_email_enqueued"
  | "enterprise.lead_created"
  | "enterprise.entitlement_assigned"
  // Household multi-learner billing (graduated additional-learner discount).
  | "billing.household.preview_issued"
  | "billing.household.checkout_created"
  | "billing.household.checkout_failed_closed"
  | "billing.household.rebalanced"
  | "billing.household.cancel_scheduled"
  | "billing.household.cancel_restored"
  | "billing.household.provider_transition"
  | "billing.household.verified"
  // Round 2 / R: the district's coverage of a released learner ended.
  | "billing.learner.district_coverage_ended"
  // Operator recovery console (R15/D06): manual provider-inbox replay.
  | "billing.recovery.replay_dispatched"
  // G-049: the daily job ended tutor add-on grace periods (one per tenant).
  | "billing.addon.grace_expired"
  // O21: the operator backfill gave legacy NULL-end grace rows an end date
  // (one per tenant; scripts/backfill-legacy-grace-ends-at.ts --apply).
  | "billing.addon.grace_backfilled"
  // X27: a PLATFORM_ADMIN / SUPPORT read of another tenant's billing under a
  // stated x-support-reason (TUTOR_ / COMMS_SUPPORT_ACCESS_READ's peer).
  | "BILLING_SUPPORT_ACCESS_READ";

export interface EmitArgs {
  strict?: boolean;
  eventType: BillingAuditEventType;
  tenantId?: string | null;
  userId?: string | null;
  resourceId?: string | null;
  details?: Record<string, unknown>;
}

export interface EmitBillingAuditResult {
  delivered: boolean;
  error?: string;
}

export async function emitBillingAudit(db: any, log: Logger, args: EmitArgs): Promise<EmitBillingAuditResult> {
  try {
    await appendAudit(db, "audit_events", auditEvents, {
      tenantId: args.tenantId ?? null,
      userId: args.userId ?? null,
      eventType: args.eventType,
      resourceType: "billing",
      resourceId: args.resourceId ?? null,
      details: args.details ?? {},
    } as any);
    return { delivered: true };
  } catch (err: any) {
    if (args.strict) throw err;
    const msg = err?.message ?? String(err);
    log.warn("billing audit append failed", {
      err: msg,
      eventType: args.eventType,
      tenantId: args.tenantId,
    });
    return { delivered: false, error: msg };
  }
}
