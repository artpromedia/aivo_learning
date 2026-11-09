import { createHash } from "node:crypto";
import { sql } from "drizzle-orm";
import { appendAudit, auditEvents } from "@aivo/db";

export class RecoveryError extends Error {
  constructor(public statusCode: number, public code: string) { super(code); }
}

export async function readRecoverySubscription(db: any, tenantId: string, subscriptionId: string) {
  const result = await db.execute(sql`SELECT id, tenant_id, status, stripe_status, provider, stripe_subscription_id, md5(row_to_json(s)::text) AS version FROM subscriptions s WHERE tenant_id = ${tenantId}::uuid AND id = ${subscriptionId}::uuid`);
  return (Array.isArray(result) ? result : result.rows)[0] ?? null;
}

/** Immediate access cancellation, NOT a refund. Provider cancellation is
 * retried idempotently if the DB commit/audit fails after the provider call.
 */
export async function revokePlanAccess(
  db: any,
  input: { tenantId: string; subscriptionId: string; actorId: string | null; expectedVersion: string; operationKey: string; reason: string },
  cancelStripe: (id: string, operationKey: string) => Promise<{ status: string }>,
) {
  const hash = createHash("sha256").update(JSON.stringify(input)).digest("hex");
  return db.transaction(async (tx: any) => {
    const result = await tx.execute(sql`SELECT *, md5(row_to_json(s)::text) AS version FROM subscriptions s WHERE tenant_id = ${input.tenantId}::uuid AND id = ${input.subscriptionId}::uuid FOR UPDATE`);
    const row = (Array.isArray(result) ? result : result.rows)[0];
    if (!row) throw new RecoveryError(404, "subscription_not_found");
    const prior = row.metadata?.recoveryOperation;
    if (prior?.key === input.operationKey) {
      if (prior.hash !== hash) throw new RecoveryError(409, "idempotency_conflict");
      return { ...prior.receipt, replayed: true };
    }
    if (row.version !== input.expectedVersion) throw new RecoveryError(409, "subscription_version_conflict");
    if (row.provider === "apple" || row.provider === "google") throw new RecoveryError(409, "store_managed_subscription");
    if (row.stripe_subscription_id) {
      // A household/provider subscription may fund multiple learners. Refuse
      // ambiguous ownership rather than cancel access belonging to another
      // subscription or tenant.
      const shared = await tx.execute(sql`SELECT 1 FROM subscriptions WHERE stripe_subscription_id = ${row.stripe_subscription_id} AND id <> ${row.id}::uuid UNION ALL SELECT 1 FROM learner_subscriptions ls JOIN learners l ON l.id = ls.learner_id WHERE ls.provider = 'stripe' AND ls.provider_subscription_id = ${row.stripe_subscription_id} AND (l.tenant_id <> ${input.tenantId}::uuid OR NOT EXISTS (SELECT 1 FROM learner_plan_assignments a WHERE a.learner_id = ls.learner_id AND a.subscription_id = ${row.id}::uuid AND a.tenant_id = ${input.tenantId}::uuid)) LIMIT 1`);
      if ((Array.isArray(shared) ? shared : shared.rows).length) throw new RecoveryError(409, "ambiguous_provider_scope");
      const cancelled = await cancelStripe(row.stripe_subscription_id, input.operationKey);
      if (cancelled.status !== "canceled") throw new RecoveryError(503, "provider_cancellation_pending");
    }
    const receipt = { subscriptionId: row.id, tenantId: row.tenant_id, status: "revoked", providerCancelled: !!row.stripe_subscription_id, refundPerformed: false };
    const metadata = { ...(row.metadata ?? {}), recoveryOperation: { key: input.operationKey, hash, receipt } };
    await tx.execute(sql`UPDATE subscriptions SET status = 'CANCELLED', stripe_status = 'canceled', lifecycle_status = 'revoked', current_period_end = now(), cancel_at_period_end = false, last_stripe_event_at = now(), metadata = ${JSON.stringify(metadata)}::jsonb, updated_at = now() WHERE id = ${row.id}::uuid`);
    await tx.execute(sql`UPDATE learner_plan_assignments SET status = 'revoked', current_period_end = now(), updated_at = now() WHERE tenant_id = ${input.tenantId}::uuid AND subscription_id = ${row.id}::uuid`);
    if (row.stripe_subscription_id) {
      await tx.execute(sql`UPDATE learner_subscriptions SET status = 'canceled', updated_at = now() WHERE provider = 'stripe' AND provider_subscription_id = ${row.stripe_subscription_id} AND learner_id IN (SELECT learner_id FROM learner_plan_assignments WHERE tenant_id = ${input.tenantId}::uuid AND subscription_id = ${row.id}::uuid)`);
    }
    await appendAudit(tx, "audit_events", auditEvents, {
      tenantId: input.tenantId, userId: input.actorId, eventType: "billing.entitlement.revoked", resourceType: "subscription", resourceId: row.id,
      details: { reason: input.reason, operationKey: input.operationKey, refundPerformed: false },
    });
    return { ...receipt, replayed: false };
  });
}
