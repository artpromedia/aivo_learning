/**
 * tutor.addon.activated / tutor.addon.deactivated → entitlement provisioning chain
 * (services/billing/tutorAddons.ts) — the 10th PRD event chain.
 *
 * Proves the production guarantees end-to-end on in-memory PGlite:
 *   1. publishTutorAddonActivated persists the event to event_log (the durable spine), and the durable
 *      consumer ("tutor-addon-provisioner") PROVISIONS the learner's entitlement (status='active')
 *      exactly once + writes a FERPA audit entry.
 *   2. publishTutorAddonDeactivated flips the SAME entitlement row to status='deactivated' and stamps
 *      gracePeriodEndsAt from the payload + audits the deprovision.
 *   3. A redelivery of the SAME event id does NOT repeat the side-effect (no duplicate rows / audits).
 *   4. The real webhook seam (checkout.ts#handleWebhook) drives this chain off a tutor-add-on payment.
 *
 * Self-contained: registers only this chain's consumer (no bootstrap import — other consumers may not
 * be wired yet). Follows assessment-baseline-chain.test.ts (createTestDb, _resetSubscribers, dispatchLocal).
 */
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { and, eq } from "drizzle-orm";
import { createTestDb, type Db } from "../db/client";
import * as s from "../db/schema";
import { EVENTS, type TutorAddonLifecyclePayload, type AivoEvent } from "../events/types";
import { dispatchLocal, _resetSubscribers } from "../events/bus";
import {
  publishTutorAddonActivated,
  publishTutorAddonDeactivated,
  registerTutorAddonConsumer,
  encodeTutorAddonPlan,
  _resetTutorAddonConsumerForTests,
} from "../services/billing/tutorAddons";
import { handleWebhook } from "../services/billing/checkout";

const T = "tenant-tutor-addon-chain";
const LEARNER = "learner-tutor-1";
const SKU = "tutor.math.algebra";

const ACTIVATE = {
  tenantId: T,
  learnerId: LEARNER,
  tutorSku: SKU,
  tutorName: "Algebra Coach",
  subscriptionId: "sub-abc",
  tier: "premium",
  effectiveAt: "2026-06-28T00:00:00.000Z",
} as const;

const GRACE_END = "2026-07-12T00:00:00.000Z";
const DEACTIVATE = {
  ...ACTIVATE,
  gracePeriodEndsAt: GRACE_END,
} as const;

let db: Db;
beforeEach(async () => {
  db = await createTestDb();
  _resetSubscribers();
  _resetTutorAddonConsumerForTests();
});
afterEach(() => {
  _resetSubscribers();
  _resetTutorAddonConsumerForTests();
});

async function entitlements() {
  return db
    .select()
    .from(s.tutorAddonEntitlements)
    .where(
      and(
        eq(s.tutorAddonEntitlements.tenantId, T),
        eq(s.tutorAddonEntitlements.learnerId, LEARNER),
        eq(s.tutorAddonEntitlements.tutorSku, SKU),
      ),
    );
}

async function auditsFor(action: string) {
  return db
    .select()
    .from(s.auditEvents)
    .where(and(eq(s.auditEvents.tenantId, T), eq(s.auditEvents.subjectId, LEARNER), eq(s.auditEvents.action, action)));
}

describe("tutor.addon.activated chain", () => {
  it("publishing persists the event to event_log", async () => {
    registerTutorAddonConsumer();
    const event = await publishTutorAddonActivated(db, { ...ACTIVATE });

    const logged = await db
      .select()
      .from(s.eventLog)
      .where(and(eq(s.eventLog.tenantId, T), eq(s.eventLog.type, EVENTS.TUTOR_ADDON_ACTIVATED)));
    expect(logged).toHaveLength(1);
    expect(logged[0].id).toBe(event.id);
    expect(logged[0].subjectId).toBe(LEARNER);
    const payload = logged[0].payload as TutorAddonLifecyclePayload;
    expect(payload.tutorSku).toBe(SKU);
    expect(payload.tier).toBe("premium");
  });

  it("the durable consumer PROVISIONS the entitlement + audits exactly once", async () => {
    registerTutorAddonConsumer();
    await publishTutorAddonActivated(db, { ...ACTIVATE });

    const rows = await entitlements();
    expect(rows).toHaveLength(1);
    expect(rows[0].status).toBe("active");
    expect(rows[0].tutorName).toBe("Algebra Coach");
    expect(rows[0].subscriptionId).toBe("sub-abc");
    expect(rows[0].tier).toBe("premium");
    expect(rows[0].gracePeriodEndsAt).toBeNull();
    expect(rows[0].effectiveAt.toISOString()).toBe("2026-06-28T00:00:00.000Z");

    // FERPA audit recorded exactly once.
    const audits = await auditsFor("tutor_addon_activated");
    expect(audits).toHaveLength(1);
    expect(audits[0].outcome).toBe("OK");
    expect((audits[0].details as { tutorSku?: string }).tutorSku).toBe(SKU);

    // The durable offset was committed for this consumer + event.
    const offsets = await db
      .select()
      .from(s.eventConsumerOffsets)
      .where(
        and(
          eq(s.eventConsumerOffsets.consumerId, "tutor-addon-provisioner"),
          eq(s.eventConsumerOffsets.eventType, EVENTS.TUTOR_ADDON_ACTIVATED),
        ),
      );
    expect(offsets).toHaveLength(1);
  });

  it("redelivery of the same activate event does NOT duplicate the entitlement or audit", async () => {
    registerTutorAddonConsumer();
    const event = await publishTutorAddonActivated(db, { ...ACTIVATE });

    await dispatchLocal(db, event as unknown as AivoEvent);
    await dispatchLocal(db, event as unknown as AivoEvent);

    expect(await entitlements()).toHaveLength(1);
    expect(await auditsFor("tutor_addon_activated")).toHaveLength(1);

    const offsets = await db
      .select()
      .from(s.eventConsumerOffsets)
      .where(eq(s.eventConsumerOffsets.consumerId, "tutor-addon-provisioner"));
    expect(offsets).toHaveLength(1);
  });
});

describe("tutor.addon.deactivated chain", () => {
  it("DEPROVISIONS the same entitlement row (status=deactivated) + stamps the grace period", async () => {
    registerTutorAddonConsumer();
    await publishTutorAddonActivated(db, { ...ACTIVATE });
    expect((await entitlements())[0].status).toBe("active");

    await publishTutorAddonDeactivated(db, { ...DEACTIVATE });

    // Still ONE row (set, not append) — now deactivated with the grace period stamped.
    const rows = await entitlements();
    expect(rows).toHaveLength(1);
    expect(rows[0].status).toBe("deactivated");
    expect(rows[0].gracePeriodEndsAt).not.toBeNull();
    expect(rows[0].gracePeriodEndsAt!.toISOString()).toBe(GRACE_END);

    // Deprovision audited exactly once, carrying the grace period.
    const audits = await auditsFor("tutor_addon_deactivated");
    expect(audits).toHaveLength(1);
    expect((audits[0].details as { gracePeriodEndsAt?: string }).gracePeriodEndsAt).toBe(GRACE_END);

    // The deactivated event was logged on the spine.
    const logged = await db
      .select()
      .from(s.eventLog)
      .where(and(eq(s.eventLog.tenantId, T), eq(s.eventLog.type, EVENTS.TUTOR_ADDON_DEACTIVATED)));
    expect(logged).toHaveLength(1);
  });

  it("redelivery of the same deactivate event is exactly-once", async () => {
    registerTutorAddonConsumer();
    await publishTutorAddonActivated(db, { ...ACTIVATE });
    const event = await publishTutorAddonDeactivated(db, { ...DEACTIVATE });

    await dispatchLocal(db, event as unknown as AivoEvent);
    await dispatchLocal(db, event as unknown as AivoEvent);

    const rows = await entitlements();
    expect(rows).toHaveLength(1);
    expect(rows[0].status).toBe("deactivated");
    expect(await auditsFor("tutor_addon_deactivated")).toHaveLength(1);
  });
});

describe("tutor add-on chain via the real webhook seam", () => {
  it("a succeeded tutor-add-on payment webhook PROVISIONS the entitlement", async () => {
    registerTutorAddonConsumer();
    const plan = encodeTutorAddonPlan({ learnerId: LEARNER, tutorSku: SKU, tier: "premium", tutorName: "Algebra Coach" });
    const [intent] = await db
      .insert(s.paymentIntents)
      .values({ tenantId: T, actorId: "ppl-1", country: "in", gateway: "razorpay", plan, amountCents: 99900, currency: "INR", status: "pending", gatewayRef: "sbx_razorpay_tutor" })
      .returning();

    const body = JSON.stringify({ gatewayRef: intent.gatewayRef, status: "succeeded" });
    const res = await handleWebhook(db, "razorpay", body, "");
    expect(res).toEqual({ ok: true, status: "succeeded" });

    const rows = await entitlements();
    expect(rows).toHaveLength(1);
    expect(rows[0].status).toBe("active");
    expect(rows[0].subscriptionId).toBe(intent.id);
  });

  it("a base-plan payment webhook does NOT create a tutor entitlement", async () => {
    registerTutorAddonConsumer();
    const [intent] = await db
      .insert(s.paymentIntents)
      .values({ tenantId: T, actorId: "ppl-1", country: "in", gateway: "razorpay", plan: "family", amountCents: 99900, currency: "INR", status: "pending", gatewayRef: "sbx_razorpay_base" })
      .returning();

    const body = JSON.stringify({ gatewayRef: intent.gatewayRef, status: "succeeded" });
    await handleWebhook(db, "razorpay", body, "");

    expect(await entitlements()).toHaveLength(0);
  });
});
