/**
 * billing.plan.activated / billing.plan.deactivated → learner plan entitlement chain
 * (services/billing/learnerPlans.ts) — the P0 "paid checkout must produce a working
 * entitlement" guarantee for the BFF checkout fallback.
 *
 * Proves end-to-end on in-memory PGlite:
 *   1. A REAL Stripe checkout.session.completed webhook settles the payment_intent AND persists
 *      the learner's `learner_plan_assignments` row (status='active', plan + Pro subjects from the
 *      checkout metadata) + raises tenants.plan + writes a FERPA audit entry.
 *   2. A webhook RETRY (same Stripe event body) is a no-op: no duplicate assignment/audit/event.
 *   3. A redelivered spine event (same event id through dispatchLocal) does not repeat side-effects.
 *   4. Attribution comes from the webhook METADATA, not the tenant's most recent checkout audit —
 *      concurrent checkouts cannot cross wires.
 *   5. Legacy sessions without metadata fall back to the audit row MATCHED BY session id.
 *   6. Deactivation only cancels the assignment granted by the SAME payment intent.
 *
 * Self-contained: registers only this chain's consumer (no bootstrap import). Follows
 * tutor-addon-chain.test.ts (createTestDb, _resetSubscribers, dispatchLocal).
 */
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { and, eq } from "drizzle-orm";
import { createTestDb, type Db } from "../db/client";
import * as s from "../db/schema";
import { EVENTS, type AivoEvent } from "../events/types";
import { dispatchLocal, _resetSubscribers } from "../events/bus";
import { appendAudit } from "../core/audit";
import { handleWebhook } from "../services/billing/checkout";
import {
  registerLearnerPlanConsumer,
  _resetLearnerPlanConsumerForTests,
} from "../services/billing/learnerPlans";

const T = "tenant-plan-chain";

let db: Db;
beforeEach(async () => {
  db = await createTestDb();
  _resetSubscribers();
  _resetLearnerPlanConsumerForTests();
  registerLearnerPlanConsumer();
});
afterEach(() => {
  _resetSubscribers();
  _resetLearnerPlanConsumerForTests();
});

async function insertIntent(overrides: Partial<typeof s.paymentIntents.$inferInsert> = {}) {
  const [intent] = await db
    .insert(s.paymentIntents)
    .values({
      tenantId: T,
      actorId: "parent-1",
      country: "us",
      gateway: "stripe",
      plan: "pro",
      amountCents: 3999,
      currency: "USD",
      status: "pending",
      gatewayRef: "cs_test_A",
      ...overrides,
    })
    .returning();
  return intent;
}

function stripeCheckoutCompleted(sessionId: string, metadata?: Record<string, string>) {
  return JSON.stringify({
    id: `evt_${sessionId}`,
    type: "checkout.session.completed",
    data: { object: { id: sessionId, payment_status: "paid", ...(metadata ? { metadata } : {}) } },
  });
}

async function assignments(learnerId?: string) {
  const conds = [eq(s.learnerPlanAssignments.tenantId, T)];
  if (learnerId) conds.push(eq(s.learnerPlanAssignments.learnerId, learnerId));
  return db.select().from(s.learnerPlanAssignments).where(and(...conds));
}

async function activationAudits() {
  return db
    .select()
    .from(s.auditEvents)
    .where(and(eq(s.auditEvents.tenantId, T), eq(s.auditEvents.action, "billing_plan_activated")));
}

describe("paid checkout → entitlement (billing.plan.activated chain)", () => {
  it("a settled Stripe webhook persists the learner's plan assignment + tenant plan + audit", async () => {
    await insertIntent();
    const body = stripeCheckoutCompleted("cs_test_A", {
      aivo_tenant_id: T,
      aivo_plan_id: "pro",
      aivo_learner_id: "learner-A",
      aivo_selected_subjects: "science,art",
      userId: "parent-1",
    });

    const res = await handleWebhook(db, "stripe", body, "");
    expect(res).toEqual({ ok: true, status: "succeeded" });

    // The durable entitlement the rest of the web reads.
    const rows = await assignments("learner-A");
    expect(rows).toHaveLength(1);
    expect(rows[0].planId).toBe("pro");
    expect(rows[0].status).toBe("active");
    expect(rows[0].selectedSubjects).toEqual(["science", "art"]);
    expect(rows[0].gatewayRef).toBe("cs_test_A");

    // Tenant-level plan raised so seat caps etc. reflect the purchase.
    const [tenant] = await db.select().from(s.tenants).where(eq(s.tenants.id, T));
    expect(tenant?.plan).toBe("pro");

    // FERPA audit recorded exactly once.
    const audits = await activationAudits();
    expect(audits).toHaveLength(1);
    expect(audits[0].subjectId).toBe("learner-A");

    // Durable offset committed for the consumer.
    const offsets = await db
      .select()
      .from(s.eventConsumerOffsets)
      .where(
        and(
          eq(s.eventConsumerOffsets.consumerId, "learner-plan-provisioner"),
          eq(s.eventConsumerOffsets.eventType, EVENTS.BILLING_PLAN_ACTIVATED),
        ),
      );
    expect(offsets).toHaveLength(1);
  });

  it("a webhook RETRY (same Stripe event) does not double-activate", async () => {
    await insertIntent();
    const body = stripeCheckoutCompleted("cs_test_A", {
      aivo_learner_id: "learner-A",
      aivo_plan_id: "pro",
    });

    expect((await handleWebhook(db, "stripe", body, "")).status).toBe("succeeded");
    // Stripe retries the delivery — the intent is already terminal, so nothing re-fires.
    expect((await handleWebhook(db, "stripe", body, "")).status).toBe("succeeded");

    expect(await assignments("learner-A")).toHaveLength(1);
    expect(await activationAudits()).toHaveLength(1);
    const events = await db
      .select()
      .from(s.eventLog)
      .where(and(eq(s.eventLog.tenantId, T), eq(s.eventLog.type, EVENTS.BILLING_PLAN_ACTIVATED)));
    expect(events).toHaveLength(1); // published once, not per retry
  });

  it("a redelivered spine event (same id) does not repeat the side-effect", async () => {
    await insertIntent();
    await handleWebhook(
      db,
      "stripe",
      stripeCheckoutCompleted("cs_test_A", { aivo_learner_id: "learner-A", aivo_plan_id: "pro" }),
      "",
    );
    const [logged] = await db
      .select()
      .from(s.eventLog)
      .where(and(eq(s.eventLog.tenantId, T), eq(s.eventLog.type, EVENTS.BILLING_PLAN_ACTIVATED)));
    const event: AivoEvent = {
      id: logged.id,
      type: EVENTS.BILLING_PLAN_ACTIVATED,
      tenantId: logged.tenantId,
      subjectId: logged.subjectId,
      source: logged.source,
      payload: logged.payload as Record<string, unknown>,
      occurredAt: logged.occurredAt,
    };

    await dispatchLocal(db, event);
    await dispatchLocal(db, event);

    expect(await assignments("learner-A")).toHaveLength(1);
    expect(await activationAudits()).toHaveLength(1);
  });

  it("attributes the payment from webhook metadata, not the most recent checkout audit", async () => {
    // Two concurrent checkouts: learner-B's session is cs_test_B; learner-C's audit
    // is MORE RECENT. Metadata must win — no cross-wiring.
    await insertIntent({ gatewayRef: "cs_test_B", idempotencyKey: "k-b" });
    await appendAudit(db, {
      tenantId: T, actorId: "parent-1", actorRole: "parent", action: "start_learner_checkout",
      resource: "billing/stripe", subjectId: "learner-B", details: { sessionId: "cs_test_B" },
    });
    await appendAudit(db, {
      tenantId: T, actorId: "parent-1", actorRole: "parent", action: "start_learner_checkout",
      resource: "billing/stripe", subjectId: "learner-C", details: { sessionId: "cs_test_C" },
    });

    await handleWebhook(
      db,
      "stripe",
      stripeCheckoutCompleted("cs_test_B", { aivo_learner_id: "learner-B", aivo_plan_id: "pro" }),
      "",
    );

    expect(await assignments("learner-B")).toHaveLength(1);
    expect(await assignments("learner-C")).toHaveLength(0);
  });

  it("legacy sessions without metadata fall back to the audit row matched by session id", async () => {
    await insertIntent({ gatewayRef: "cs_test_L", idempotencyKey: "k-l" });
    await appendAudit(db, {
      tenantId: T, actorId: "parent-1", actorRole: "parent", action: "start_learner_checkout",
      resource: "billing/stripe", subjectId: "learner-L", details: { sessionId: "cs_test_L", selectedSubjects: ["coding"] },
    });
    // A newer, unrelated checkout audit that must NOT steal the attribution.
    await appendAudit(db, {
      tenantId: T, actorId: "parent-1", actorRole: "parent", action: "start_learner_checkout",
      resource: "billing/stripe", subjectId: "learner-M", details: { sessionId: "cs_test_M" },
    });

    await handleWebhook(db, "stripe", stripeCheckoutCompleted("cs_test_L"), "");

    const rows = await assignments("learner-L");
    expect(rows).toHaveLength(1);
    expect(rows[0].selectedSubjects).toEqual(["coding"]);
    expect(await assignments("learner-M")).toHaveLength(0);
  });

  it("deactivation cancels only the assignment granted by the SAME payment intent", async () => {
    // Grant via intent 1.
    const intent1 = await insertIntent({ gatewayRef: "cs_grant", idempotencyKey: "k-grant" });
    await handleWebhook(
      db,
      "stripe",
      stripeCheckoutCompleted("cs_grant", { aivo_learner_id: "learner-A", aivo_plan_id: "pro" }),
      "",
    );
    expect((await assignments("learner-A"))[0].status).toBe("active");

    // A DIFFERENT intent (e.g. an abandoned re-checkout) expires → must NOT revoke.
    await insertIntent({ gatewayRef: "cs_other", idempotencyKey: "k-other" });
    await handleWebhook(
      db,
      "stripe",
      JSON.stringify({
        id: "evt_exp_other",
        type: "checkout.session.expired",
        data: { object: { id: "cs_other", metadata: { aivo_learner_id: "learner-A", aivo_plan_id: "pro" } } },
      }),
      "",
    );
    expect((await assignments("learner-A"))[0].status).toBe("active");

    // The granting subscription itself fails terminally → cancel + tenant plan resettles.
    await db.update(s.paymentIntents).set({ status: "pending" }).where(eq(s.paymentIntents.id, intent1.id));
    await handleWebhook(
      db,
      "stripe",
      JSON.stringify({
        id: "evt_fail_grant",
        type: "checkout.session.async_payment_failed",
        data: { object: { id: "cs_grant", metadata: { aivo_learner_id: "learner-A", aivo_plan_id: "pro" } } },
      }),
      "",
    );
    const after = await assignments("learner-A");
    expect(after[0].status).toBe("canceled");
    const [tenant] = await db.select().from(s.tenants).where(eq(s.tenants.id, T));
    expect(tenant?.plan).toBe("free"); // no other active assignments remain
  });
});

describe("BE-05: a payment is bound to exactly one learner and settles durably", () => {
  async function reconciliationAudits() {
    return db
      .select()
      .from(s.auditEvents)
      .where(and(eq(s.auditEvents.tenantId, T), eq(s.auditEvents.action, "payment_learner_reconciliation_required")));
  }

  it("two interleaved checkouts in one household each grant only their own child", async () => {
    await insertIntent({ gatewayRef: "cs_two_A", idempotencyKey: "k-two-a" });
    await insertIntent({ gatewayRef: "cs_two_B", idempotencyKey: "k-two-b", plan: "premium" });
    await appendAudit(db, {
      tenantId: T, actorId: "parent-1", actorRole: "parent", action: "start_learner_checkout",
      resource: "billing/stripe", subjectId: "child-A", details: { sessionId: "cs_two_A" },
    });
    await appendAudit(db, {
      tenantId: T, actorId: "parent-1", actorRole: "parent", action: "start_learner_checkout",
      resource: "billing/stripe", subjectId: "child-B", details: { sessionId: "cs_two_B" },
    });

    // B settles first, then A — neither may borrow the other's checkout.
    await handleWebhook(db, "stripe", stripeCheckoutCompleted("cs_two_B"), "");
    await handleWebhook(db, "stripe", stripeCheckoutCompleted("cs_two_A"), "");

    const a = await assignments("child-A");
    const b = await assignments("child-B");
    expect(a).toHaveLength(1);
    expect(b).toHaveLength(1);
    expect(a[0].planId).toBe("pro");
    expect(b[0].planId).toBe("premium");
    expect(a[0].gatewayRef).toBe("cs_two_A");
    expect(b[0].gatewayRef).toBe("cs_two_B");
  });

  it("never grants the tenant's most recent unrelated checkout; opens a reconciliation case instead", async () => {
    await insertIntent({ gatewayRef: "cs_orphan", idempotencyKey: "k-orphan" });
    // The only checkout audit belongs to a DIFFERENT session (the sibling's).
    await appendAudit(db, {
      tenantId: T, actorId: "parent-1", actorRole: "parent", action: "start_learner_checkout",
      resource: "billing/stripe", subjectId: "sibling", details: { sessionId: "cs_sibling" },
    });

    const res = await handleWebhook(db, "stripe", stripeCheckoutCompleted("cs_orphan"), "");
    expect(res).toEqual({ ok: true, status: "succeeded" });
    expect(await assignments("sibling")).toHaveLength(0);
    expect(await assignments()).toHaveLength(0);
    const cases = await reconciliationAudits();
    expect(cases).toHaveLength(1);
    expect((cases[0].details as { reason?: string }).reason).toBe("no_bound_checkout");
  });

  it("metadata that contradicts the session's own checkout record is reconciled, not granted", async () => {
    await insertIntent({ gatewayRef: "cs_conflict", idempotencyKey: "k-conflict" });
    await appendAudit(db, {
      tenantId: T, actorId: "parent-1", actorRole: "parent", action: "start_learner_checkout",
      resource: "billing/stripe", subjectId: "child-X", details: { sessionId: "cs_conflict" },
    });

    await handleWebhook(
      db,
      "stripe",
      stripeCheckoutCompleted("cs_conflict", { aivo_learner_id: "child-Y", aivo_plan_id: "pro" }),
      "",
    );
    expect(await assignments("child-X")).toHaveLength(0);
    expect(await assignments("child-Y")).toHaveLength(0);
    const cases = await reconciliationAudits();
    expect(cases).toHaveLength(1);
    expect((cases[0].details as { reason?: string }).reason).toBe("metadata_audit_conflict");
  });

  it("an interrupted settlement rolls back and the redelivery grants exactly once", async () => {
    const intent = await insertIntent({ gatewayRef: "cs_crash", idempotencyKey: "k-crash" });
    const body = stripeCheckoutCompleted("cs_crash", { aivo_learner_id: "learner-Z", aivo_plan_id: "pro" });

    // Crash after the intent status moved but before the activation event was written.
    const passThrough = (target: object) => (t: object, p: string | symbol, r: unknown) => {
      const v = Reflect.get(t, p, r);
      return typeof v === "function" ? v.bind(target) : v;
    };
    const crashing = new Proxy(db, {
      get(target, prop, receiver) {
        if (prop === "transaction") {
          return (cb: (tx: unknown) => Promise<unknown>) =>
            target.transaction((tx) =>
              cb(
                new Proxy(tx, {
                  get(t, p, r) {
                    if (p === "insert") {
                      return (table: unknown) => {
                        if (table === s.eventLog) throw new Error("simulated crash before publish");
                        return t.insert(table as typeof s.eventLog);
                      };
                    }
                    return passThrough(t)(t, p, r);
                  },
                }),
              ),
            );
        }
        return passThrough(target)(target, prop, receiver);
      },
    }) as Db;

    await expect(handleWebhook(crashing, "stripe", body, "")).rejects.toThrow(/simulated crash/);
    const [stillPending] = await db.select().from(s.paymentIntents).where(eq(s.paymentIntents.id, intent.id));
    expect(stillPending.status).toBe("pending"); // NOT stranded as a paid-but-ungranted terminal intent
    expect(await assignments("learner-Z")).toHaveLength(0);

    // The gateway redelivers: the settlement now completes and grants once.
    expect(await handleWebhook(db, "stripe", body, "")).toEqual({ ok: true, status: "succeeded" });
    expect(await assignments("learner-Z")).toHaveLength(1);

    // A duplicate redelivery is a no-op.
    expect(await handleWebhook(db, "stripe", body, "")).toEqual({ ok: true, status: "succeeded" });
    expect(await assignments("learner-Z")).toHaveLength(1);
    expect(await activationAudits()).toHaveLength(1);
  });
});
