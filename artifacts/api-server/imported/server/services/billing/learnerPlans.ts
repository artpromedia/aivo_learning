/**
 * billing.plan.activated / billing.plan.deactivated — the base consumer-plan (pro/premium)
 * entitlement chain for the self-contained topology.
 *
 * The BFF checkout fallback (app/api/billing/checkout/session) takes a REAL Stripe payment; the
 * signed Stripe webhook (services/billing/checkout.ts#handleWebhook) settles the payment_intent and
 * announces the lifecycle on the spine. Before this consumer existed the event had NO subscriber, so
 * a parent could pay and receive nothing. Now the durable "learner-plan-provisioner":
 *
 *   • ACTIVATED  → upserts the learner's `learner_plan_assignments` row (status='active', plan +
 *     Pro subject selections from the checkout metadata) — the durable entitlement every web-local
 *     read (learner plan/subjects routes, tutor unlock derivation, learner seat caps) resolves from.
 *     Also raises the tenant's `tenants.plan` so tenant-level policy (learner seat caps in
 *     app/api/parent/learners) reflects the paid plan.
 *   • DEACTIVATED → cancels the assignment ONLY when it was granted by the same payment intent
 *     (a failed/expired checkout must never revoke an entitlement granted by a different, live
 *     subscription), then recomputes the tenant plan from the remaining active assignments.
 *
 * Exactly-once via event_consumer_offsets; the underlying upsert/set is keyed on the unique
 * (tenant, learner) index, so a stray redelivery off the durable path is still a safe no-op.
 * Every effect writes a FERPA audit entry.
 */
import { and, eq } from "drizzle-orm";
import { withEnrollmentTransaction } from "@aivo/billing-entitlements/qualification";
import type { Db } from "../../db/client";
import * as s from "../../db/schema";
import { appendAudit } from "../../core/audit";
import { subscribeDurable } from "../../events/durable";
import { EVENTS, type AivoEvent, type BillingPlanLifecyclePayload } from "../../events/types";
import { isConsumerPlanId, PLAN_RANK, type ConsumerPlanId } from "./localPlanCatalog";

const CONSUMER_ID = "learner-plan-provisioner";

function payloadOf(event: AivoEvent): BillingPlanLifecyclePayload {
  return event.payload as unknown as BillingPlanLifecyclePayload;
}

/**
 * Raise (never silently downgrade) the tenant's plan to match a newly activated
 * consumer plan. The tenant row backs tenant-level policy such as the learner
 * seat cap, so a paid Pro/Premium checkout must be visible there too. If the
 * tenant row does not exist yet (self-serve family without a provisioning
 * step), it is created as a family tenant on the purchased plan.
 */
async function raiseTenantPlan(db: Db, tenantId: string, planId: ConsumerPlanId): Promise<void> {
  const [tenant] = await db.select().from(s.tenants).where(eq(s.tenants.id, tenantId)).limit(1);
  if (!tenant) {
    await db
      .insert(s.tenants)
      .values({ id: tenantId, name: "Family", type: "family", plan: planId })
      .onConflictDoNothing();
    return;
  }
  const current = isConsumerPlanId(tenant.plan) ? PLAN_RANK[tenant.plan] : null;
  // Non-consumer plans (e.g. "district" contracts) are managed elsewhere — leave them alone.
  if (current === null && tenant.plan !== "family" && tenant.plan !== "") return;
  if (current !== null && current >= PLAN_RANK[planId]) return;
  await db.update(s.tenants).set({ plan: planId }).where(eq(s.tenants.id, tenantId));
}

/** Recompute the tenant plan from the remaining ACTIVE assignments after a deactivation. */
async function settleTenantPlan(db: Db, tenantId: string): Promise<void> {
  const [tenant] = await db.select().from(s.tenants).where(eq(s.tenants.id, tenantId)).limit(1);
  if (!tenant) return;
  // Only consumer-plan tenants are managed by this chain.
  if (!isConsumerPlanId(tenant.plan)) return;
  const active = await db
    .select({ planId: s.learnerPlanAssignments.planId })
    .from(s.learnerPlanAssignments)
    .where(and(eq(s.learnerPlanAssignments.tenantId, tenantId), eq(s.learnerPlanAssignments.status, "active")));
  let best: ConsumerPlanId = "free";
  for (const row of active) {
    if (isConsumerPlanId(row.planId) && PLAN_RANK[row.planId] > PLAN_RANK[best]) best = row.planId;
  }
  if (tenant.plan !== best) {
    await db.update(s.tenants).set({ plan: best }).where(eq(s.tenants.id, tenantId));
  }
}

/** PROVISION: grant (or refresh) the learner's base plan. Idempotent upsert on (tenant, learner). */
async function activateLearnerPlan(db: Db, event: AivoEvent): Promise<void> {
  const p = payloadOf(event);
  const learnerId = (p.learnerId || event.subjectId || "").trim();
  const planId = String(p.planId ?? "");
  if (!isConsumerPlanId(planId)) return; // not a consumer base plan — nothing to grant here
  if (!learnerId) {
    // Fail LOUD: without a learner there is nothing to grant. Throwing sends the event through the
    // durable retry → dead-letter path so a paid activation is queryable + replayable, never lost.
    throw new Error(
      `billing.plan.activated for tenant ${event.tenantId} carries no learnerId (intent ${p.intentId}) — cannot grant entitlement`,
    );
  }
  const selectedSubjects = Array.isArray(p.selectedSubjects)
    ? p.selectedSubjects.filter((v): v is string => typeof v === "string" && v.length > 0)
    : [];
  const now = new Date();
  await withEnrollmentTransaction(db, { operation: "provider-assignment", tenantId: event.tenantId, learnerId, planId, subjects: selectedSubjects }, async (tx) => {
  await tx
    .insert(s.learnerPlanAssignments)
    .values({
      tenantId: event.tenantId,
      learnerId,
      planId,
      status: "active",
      subscriptionId: p.intentId ?? "",
      gatewayRef: p.gatewayRef ?? "",
      selectedSubjects,
      source: p.source ?? event.source ?? "billing",
      effectiveAt: now,
      canceledAt: null,
    })
    .onConflictDoUpdate({
      target: [s.learnerPlanAssignments.tenantId, s.learnerPlanAssignments.learnerId],
      set: {
        planId,
        status: "active",
        subscriptionId: p.intentId ?? "",
        gatewayRef: p.gatewayRef ?? "",
        // Keep existing selections when the checkout carried none (e.g. Premium needs none).
        ...(selectedSubjects.length > 0 ? { selectedSubjects } : {}),
        source: p.source ?? event.source ?? "billing",
        effectiveAt: now,
        canceledAt: null,
        updatedAt: now,
      },
    });

  await raiseTenantPlan(tx, event.tenantId, planId);

  await appendAudit(tx, {
    tenantId: event.tenantId,
    actorId: CONSUMER_ID,
    actorRole: "system",
    action: "billing_plan_activated",
    resource: `billing/plan/${planId}`,
    subjectId: learnerId,
    outcome: "OK",
    details: { planId, intentId: p.intentId ?? "", gatewayRef: p.gatewayRef ?? "", selectedSubjects },
  });
  });
}

/**
 * DEPROVISION: cancel the learner's assignment, but ONLY when the failure/cancellation belongs to
 * the SAME payment intent that granted it — an expired retry checkout must not revoke a live plan.
 */
async function deactivateLearnerPlan(db: Db, event: AivoEvent): Promise<void> {
  const p = payloadOf(event);
  const learnerId = (p.learnerId || event.subjectId || "").trim();
  if (!learnerId) return; // nothing was ever granted to an unattributed failure
  const [existing] = await db
    .select()
    .from(s.learnerPlanAssignments)
    .where(and(eq(s.learnerPlanAssignments.tenantId, event.tenantId), eq(s.learnerPlanAssignments.learnerId, learnerId)))
    .limit(1);
  if (!existing) return;
  if (existing.status !== "active") return; // already canceled — idempotent
  if (p.intentId && existing.subscriptionId && existing.subscriptionId !== p.intentId) return; // different subscription

  const now = new Date();
  await db
    .update(s.learnerPlanAssignments)
    .set({ status: "canceled", canceledAt: now, updatedAt: now })
    .where(eq(s.learnerPlanAssignments.id, existing.id));

  await settleTenantPlan(db, event.tenantId);

  await appendAudit(db, {
    tenantId: event.tenantId,
    actorId: CONSUMER_ID,
    actorRole: "system",
    action: "billing_plan_deactivated",
    resource: `billing/plan/${existing.planId}`,
    subjectId: learnerId,
    outcome: "OK",
    details: { planId: existing.planId, intentId: p.intentId ?? "" },
  });
}

let registered = false;
/**
 * Wire the base-plan lifecycle subscriber on BOTH events. Durable + idempotent: a redelivered or
 * replayed activate/deactivate never double-provisions or double-audits — event_consumer_offsets
 * dedups the side-effect, and the upsert/set is replay-safe even off the durable path. Idempotent
 * registration; called from bootstrap.
 */
export function registerLearnerPlanConsumer(): void {
  if (registered) return;
  registered = true;
  subscribeDurable(EVENTS.BILLING_PLAN_ACTIVATED, CONSUMER_ID, activateLearnerPlan);
  subscribeDurable(EVENTS.BILLING_PLAN_DEACTIVATED, CONSUMER_ID, deactivateLearnerPlan);
}

/** Test-only: clear the registration guard so a fresh subscriber can be wired after _resetSubscribers. */
export function _resetLearnerPlanConsumerForTests(): void {
  registered = false;
}
