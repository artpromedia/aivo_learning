import { sql } from "drizzle-orm";
import { appendAudit, auditEvents } from "@aivo/db";
import { getStripe } from "./stripe.js";
import {
  readRecoverySubscription,
  revokePlanAccess,
} from "./subscription-recovery.js";

const rows = (r: any): any[] => (Array.isArray(r) ? r : r.rows);
export interface AdjustmentPolicy {
  fullRefund: "revoke_current_invoice" | "review";
  partialRefund: "retain" | "review";
  disputeOpened: "review";
  disputeWon: "retain_without_restore";
  disputeLost: "revoke_current_invoice" | "review";
}
export const PROPOSED_ADJUSTMENT_POLICY: AdjustmentPolicy = {
  fullRefund: "revoke_current_invoice",
  partialRefund: "retain",
  disputeOpened: "review",
  disputeWon: "retain_without_restore",
  disputeLost: "revoke_current_invoice",
};
export function validAdjustmentPolicy(value: any): value is AdjustmentPolicy {
  return (
    value &&
    ["revoke_current_invoice", "review"].includes(value.fullRefund) &&
    ["retain", "review"].includes(value.partialRefund) &&
    value.disputeOpened === "review" &&
    value.disputeWon === "retain_without_restore" &&
    ["revoke_current_invoice", "review"].includes(value.disputeLost) &&
    Object.keys(value).length === 5
  );
}
export interface AdjustmentSnapshot {
  subscriptionId: string | null;
  invoiceId: string | null;
  latestInvoiceId: string | null;
  amount: number;
  amountRefunded: number;
  disputeStatus: string | null;
}
/** Product policy is stored and independently approved, never inferred from a webhook. */
export function decideAdjustment(
  type: string,
  s: AdjustmentSnapshot,
  p: AdjustmentPolicy,
) {
  if (
    !s.subscriptionId ||
    !s.invoiceId ||
    !Number.isSafeInteger(s.amount) ||
    s.amount <= 0 ||
    !Number.isSafeInteger(s.amountRefunded) ||
    s.amountRefunded < 0 ||
    s.amountRefunded > s.amount
  )
    return "review";
  if (type === "charge.refunded") {
    if (s.amountRefunded < s.amount) return p.partialRefund;
    return s.latestInvoiceId === s.invoiceId &&
      p.fullRefund === "revoke_current_invoice"
      ? "revoke"
      : "review";
  }
  if (s.disputeStatus === "won") return "retain_without_restore";
  if (s.disputeStatus === "lost")
    return s.latestInvoiceId === s.invoiceId &&
      p.disputeLost === "revoke_current_invoice"
      ? "revoke"
      : "review";
  return "review";
}
const objectId = (v: any): string | null =>
  typeof v === "string" ? v : typeof v?.id === "string" ? v.id : null;
export async function stripeAdjustmentSnapshot(
  event: any,
): Promise<AdjustmentSnapshot> {
  const stripe = getStripe();
  const dispute = event.type.startsWith("charge.dispute.")
    ? await stripe.disputes.retrieve(
        event.data.object.id,
        {},
        { timeout: 10000 },
      )
    : null;
  const chargeId = dispute ? objectId(dispute.charge) : event.data.object.id;
  if (!chargeId) throw Error("adjustment_charge_unavailable");
  const charge = await stripe.charges.retrieve(
    chargeId,
    {},
    { timeout: 10000 },
  );
  const invoiceId = objectId(charge.invoice);
  if (!invoiceId)
    return {
      subscriptionId: null,
      invoiceId: null,
      latestInvoiceId: null,
      amount: charge.amount,
      amountRefunded: charge.amount_refunded,
      disputeStatus: dispute?.status ?? null,
    };
  const invoice = await stripe.invoices.retrieve(
    invoiceId,
    {},
    { timeout: 10000 },
  );
  const subscriptionId = objectId(invoice.subscription);
  const subscription = subscriptionId
    ? await stripe.subscriptions.retrieve(
        subscriptionId,
        {},
        { timeout: 10000 },
      )
    : null;
  return {
    subscriptionId,
    invoiceId,
    latestInvoiceId: objectId(subscription?.latest_invoice),
    amount: charge.amount,
    amountRefunded: charge.amount_refunded,
    disputeStatus: dispute?.status ?? null,
  };
}

export async function reconcileBillingAdjustment(
  db: any,
  event: any,
  snapshotFn = stripeAdjustmentSnapshot,
  cancel?: (id: string, key: string) => Promise<{ status: string }>,
) {
  if (
    !event?.id ||
    !Number.isSafeInteger(event.created) ||
    !event.data?.object?.id
  )
    throw Error("invalid_adjustment_event");
  const object = event.type.startsWith("charge.dispute.")
    ? objectId(event.data.object.charge)
    : event.data.object.id;
  if (!object) throw Error("invalid_adjustment_object");
  await db.execute(
    sql`INSERT INTO billing_adjustment_cases(event_id,provider_object_id,event_type,event_created) VALUES(${event.id},${object},${event.type},${event.created}) ON CONFLICT(event_id) DO NOTHING`,
  );
  // The advisory lock spans provider cancellation and receipt completion.
  // All provider snapshots are re-fetched, so a delayed event cannot replay
  // its stale embedded dispute/refund state.
  return db.transaction(async (tx: any) => {
    await tx.execute(
      sql`SELECT pg_advisory_xact_lock(hashtextextended(${"adjustment:" + object},0))`,
    );
    const record = rows(
      await tx.execute(
        sql`SELECT * FROM billing_adjustment_cases WHERE event_id=${event.id} FOR UPDATE`,
      ),
    )[0];
    if (
      [
        "resolved",
        "access_revoked",
        "access_retained",
        "ignored_stale",
      ].includes(record.status)
    )
      return { ...record.receipt_json, replayed: true };
    const newer = rows(
      await tx.execute(
        sql`SELECT 1 FROM billing_adjustment_cases WHERE provider_object_id=${object} AND event_created>${event.created} AND status IN ('resolved','access_revoked','access_retained') LIMIT 1`,
      ),
    );
    if (newer.length) {
      await tx.execute(
        sql`UPDATE billing_adjustment_cases SET status='ignored_stale',receipt_json='{"outcome":"ignored_stale"}',updated_at=now() WHERE id=${record.id}::uuid`,
      );
      return { outcome: "ignored_stale" };
    }
    const policy = rows(
      await tx.execute(
        sql`SELECT * FROM billing_adjustment_policies WHERE status='active' FOR SHARE`,
      ),
    )[0];
    if (!policy) {
      await tx.execute(
        sql`UPDATE billing_adjustment_cases SET status='pending_policy',updated_at=now() WHERE id=${record.id}::uuid`,
      );
      return { outcome: "pending_policy" };
    }
    const snapshot = await snapshotFn(event);
    const subscription = snapshot.subscriptionId
      ? rows(
          await tx.execute(
            sql`SELECT id,tenant_id FROM subscriptions WHERE stripe_subscription_id=${snapshot.subscriptionId}`,
          ),
        )[0]
      : null;
    const decision = validAdjustmentPolicy(policy.policy_json)
      ? decideAdjustment(event.type, snapshot, policy.policy_json)
      : "review";
    if (!subscription || decision === "review") {
      await tx.execute(
        sql`UPDATE billing_adjustment_cases SET status='needs_review',tenant_id=${subscription?.tenant_id ?? null}::uuid,subscription_id=${subscription?.id ?? null}::uuid,policy_version=${policy.version},decision_json=${JSON.stringify({ decision: "review", invoiceId: snapshot.invoiceId })}::jsonb,updated_at=now() WHERE id=${record.id}::uuid`,
      );
      return { outcome: "needs_review" };
    }
    let receipt: any = {
      outcome: "access_retained",
      restored: false,
      refundPerformed: false,
      policyVersion: policy.version,
    };
    if (decision === "revoke") {
      const current = await readRecoverySubscription(
        tx,
        subscription.tenant_id,
        subscription.id,
      );
      const expected = record.expected_version ?? current.version;
      const operationKey = "adjustment:" + event.id;
      receipt = {
        ...(await revokePlanAccess(
          tx,
          {
            tenantId: subscription.tenant_id,
            subscriptionId: subscription.id,
            actorId: null,
            expectedVersion: expected,
            operationKey,
            reason: `Approved adjustment policy ${policy.version}: ${event.id}`,
          },
          cancel ??
            (async (id, key) => {
              const stripe = getStripe();
              const sub = await stripe.subscriptions.retrieve(
                id,
                {},
                { timeout: 10000 },
              );
              return sub.status === "canceled"
                ? sub
                : stripe.subscriptions.cancel(
                    id,
                    {},
                    { idempotencyKey: key, timeout: 10000 },
                  );
            }),
        )),
        outcome: "access_revoked",
        policyVersion: policy.version,
      };
    }
    await tx.execute(
      sql`UPDATE billing_adjustment_cases SET status=${receipt.outcome},tenant_id=${subscription.tenant_id}::uuid,subscription_id=${subscription.id}::uuid,policy_version=${policy.version},decision_json=${JSON.stringify({ decision, invoiceId: snapshot.invoiceId })}::jsonb,receipt_json=${JSON.stringify(receipt)}::jsonb,updated_at=now() WHERE id=${record.id}::uuid`,
    );
    await appendAudit(tx, "audit_events", auditEvents, {
      tenantId: subscription.tenant_id,
      userId: null,
      eventType: "billing.adjustment.resolved",
      resourceType: "subscription",
      resourceId: subscription.id,
      details: {
        caseId: record.id,
        eventId: event.id,
        decision,
        policyVersion: policy.version,
      },
    });
    return receipt;
  });
}
