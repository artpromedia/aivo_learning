/**
 * S6 real payments: country→gateway factory, pricing, the persisted intent→charge→webhook→dunning
 * lifecycle, webhook idempotency + real HMAC signature verification, and the dunning schedule.
 */
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { and, eq } from "drizzle-orm";
import { createHmac } from "node:crypto";
import { createTestDb, type Db } from "../db/client";
import * as s from "../db/schema";
import { DEFAULT_TENANT_ID as T, type Actor } from "../core/rbac";
import { listAmountCentsForOffer, resolveAcquisitionOfferVersion } from "@aivo/billing-entitlements";
import { gatewayForCountry } from "../services/billing/gateways";
import {
  CheckoutUnavailableError,
  quoteFor,
  initiateCheckout,
  handleWebhook,
  nextDunningAt,
  runDunning,
} from "../services/billing/checkout";

const admin: Actor = { id: "ppl-okafor", role: "district_admin", tenantId: T };
let db: Db;
beforeEach(async () => {
  db = await createTestDb();
});
afterEach(() => {
  delete process.env.RAZORPAY_WEBHOOK_SECRET;
});

/** A sandbox Razorpay intent for webhook mechanics. BE-08: the generic checkout no longer sells on
 *  the Razorpay rail (no approved INR offer, no live order call), so tests seed the row directly. */
async function razorpayIntent(gatewayRef = `sbx_razorpay_${Math.random().toString(36).slice(2, 10)}`) {
  const [intent] = await db
    .insert(s.paymentIntents)
    .values({ tenantId: T, actorId: admin.id, country: "in", gateway: "razorpay", plan: "family", amountCents: 0, currency: "INR", status: "pending", gatewayRef })
    .returning();
  return { intentId: intent.id, reference: intent.gatewayRef };
}

const canonicalPro = () => listAmountCentsForOffer("pro", resolveAcquisitionOfferVersion(process.env));

describe("gateway factory + pricing", () => {
  it("maps country → gateway and defaults to Stripe", () => {
    expect(gatewayForCountry("us").name).toBe("stripe");
    expect(gatewayForCountry("in").name).toBe("razorpay");
    expect(gatewayForCountry("ke").name).toBe("mpesa");
    expect(gatewayForCountry("zz").name).toBe("stripe");
  });
  it("BE-08: quotes the canonical offer, never a hard-coded rail price", () => {
    const pro = quoteFor("us", "pro");
    const premium = quoteFor("us", "premium");
    expect(pro.available && pro.quote.amountCents).toBe(canonicalPro());
    expect(premium.available && premium.quote.amountCents).toBe(
      listAmountCentsForOffer("premium", resolveAcquisitionOfferVersion(process.env)),
    );
    expect(pro.available && pro.quote.amountCents).not.toBe(1900);
    expect(pro.available && pro.quote.currency).toBe("USD");
  });
  it("BE-08: rails and plans without an approved offer are unavailable", () => {
    expect(quoteFor("in", "pro")).toMatchObject({ available: false, code: "rail_unavailable" });
    expect(quoteFor("ke", "premium")).toMatchObject({ available: false, code: "rail_unavailable" });
    expect(quoteFor("us", "family")).toMatchObject({ available: false, code: "plan_not_offered" });
    expect(quoteFor("us", "free")).toMatchObject({ available: false, code: "plan_not_offered" });
  });
  it("BE-08: Razorpay / M-Pesa with live credentials fail closed instead of faking an order", async () => {
    const env = process.env as Record<string, string | undefined>;
    const input = { intentId: "i1", amountCents: 100, currency: "INR", plan: "pro", idempotencyKey: "k1" };
    try {
      env.RAZORPAY_KEY_ID = "rzp_live_example";
      env.MPESA_CONSUMER_KEY = "daraja_live_example";
      await expect(gatewayForCountry("in").charge(input)).rejects.toThrow(/not implemented/);
      await expect(gatewayForCountry("ke").charge(input)).rejects.toThrow(/not implemented/);
    } finally {
      delete env.RAZORPAY_KEY_ID;
      delete env.MPESA_CONSUMER_KEY;
    }
  });
  it("fails closed in production when gateway credentials are missing", async () => {
    const env = process.env as Record<string, string | undefined>;
    const originalEnv = env.NODE_ENV;
    const originalStripe = env.STRIPE_SECRET_KEY;
    const originalRazor = env.RAZORPAY_KEY_ID;
    const originalMpesa = env.MPESA_CONSUMER_KEY;
    try {
      env.NODE_ENV = "production";
      delete env.STRIPE_SECRET_KEY;
      delete env.RAZORPAY_KEY_ID;
      delete env.MPESA_CONSUMER_KEY;
      const input = { intentId: "i1", amountCents: 1900, currency: "USD", plan: "family", idempotencyKey: "k1" };
      await expect(gatewayForCountry("us").charge(input)).rejects.toThrow(/STRIPE_SECRET_KEY/);
      await expect(gatewayForCountry("in").charge(input)).rejects.toThrow(/RAZORPAY_KEY_ID/);
      await expect(gatewayForCountry("ke").charge(input)).rejects.toThrow(/MPESA_CONSUMER_KEY/);
    } finally {
      env.NODE_ENV = originalEnv;
      if (originalStripe !== undefined) env.STRIPE_SECRET_KEY = originalStripe;
      if (originalRazor !== undefined) env.RAZORPAY_KEY_ID = originalRazor;
      if (originalMpesa !== undefined) env.MPESA_CONSUMER_KEY = originalMpesa;
    }
  });
});

describe("initiateCheckout", () => {
  it("persists an intent + first attempt + audit; Stripe sandbox succeeds immediately", async () => {
    const r = await initiateCheckout(db, admin, "us", "pro");
    expect(r.gateway).toBe("stripe");
    expect(r.status).toBe("succeeded");
    expect(r.sandbox).toBe(true);
    const [intent] = await db.select().from(s.paymentIntents).where(eq(s.paymentIntents.id, r.intentId));
    expect(intent.amountCents).toBe(canonicalPro());
    expect(intent.currency).toBe("USD");
    const attempts = await db.select().from(s.paymentAttempts).where(eq(s.paymentAttempts.intentId, r.intentId));
    expect(attempts.length).toBe(1);
    const audit = await db.select().from(s.auditEvents).where(and(eq(s.auditEvents.tenantId, T), eq(s.auditEvents.action, "initiate_checkout")));
    expect(audit.length).toBe(1);
  });

  it("is idempotent within the day (no double charge)", async () => {
    const a = await initiateCheckout(db, admin, "us", "premium");
    const b = await initiateCheckout(db, admin, "us", "premium");
    expect(b.intentId).toBe(a.intentId);
    const intents = await db.select().from(s.paymentIntents).where(and(eq(s.paymentIntents.tenantId, T), eq(s.paymentIntents.gateway, "stripe")));
    expect(intents.length).toBe(1);
  });

  it("BE-08: an unavailable rail or plan is refused before any intent is written", async () => {
    await expect(initiateCheckout(db, admin, "in", "pro")).rejects.toMatchObject({ code: "rail_unavailable" });
    await expect(initiateCheckout(db, admin, "ke", "pro")).rejects.toBeInstanceOf(CheckoutUnavailableError);
    await expect(initiateCheckout(db, admin, "us", "family")).rejects.toMatchObject({ code: "plan_not_offered" });
    expect(await db.select().from(s.paymentIntents).where(eq(s.paymentIntents.tenantId, T))).toHaveLength(0);
  });

  it("BE-08: with a live Stripe key the generic path refuses and points to the per-learner checkout", async () => {
    const env = process.env as Record<string, string | undefined>;
    env.STRIPE_SECRET_KEY = "sk_test_be08_generic";
    try {
      await expect(initiateCheckout(db, admin, "us", "pro")).rejects.toMatchObject({
        code: "learner_checkout_required",
        message: expect.stringContaining("/api/billing/checkout/session"),
      });
      expect(await db.select().from(s.paymentIntents).where(eq(s.paymentIntents.tenantId, T))).toHaveLength(0);
    } finally {
      delete env.STRIPE_SECRET_KEY;
    }
  });
});

describe("handleWebhook", () => {
  it("moves a pending intent to succeeded, idempotent on replay", async () => {
    const r = await razorpayIntent(); // razorpay → pending
    const body = JSON.stringify({ gatewayRef: r.reference, status: "succeeded" });

    const first = await handleWebhook(db, "razorpay", body, "");
    expect(first).toEqual({ ok: true, status: "succeeded" });
    const [intent] = await db.select().from(s.paymentIntents).where(eq(s.paymentIntents.id, r.intentId));
    expect(intent.status).toBe("succeeded");

    const attemptsAfterFirst = (await db.select().from(s.paymentAttempts).where(eq(s.paymentAttempts.intentId, r.intentId))).length;
    const replay = await handleWebhook(db, "razorpay", body, "");
    expect(replay.status).toBe("succeeded");
    const attemptsAfterReplay = (await db.select().from(s.paymentAttempts).where(eq(s.paymentAttempts.intentId, r.intentId))).length;
    expect(attemptsAfterReplay).toBe(attemptsAfterFirst); // no extra attempt on replay
  });

  it("rejects an unknown payment reference", async () => {
    const res = await handleWebhook(db, "razorpay", JSON.stringify({ gatewayRef: "nope", status: "succeeded" }), "");
    expect(res.ok).toBe(false);
  });

  it("verifies a real HMAC signature when the secret is set", async () => {
    process.env.RAZORPAY_WEBHOOK_SECRET = "whsec_test";
    const r = await razorpayIntent();
    const body = JSON.stringify({ gatewayRef: r.reference, status: "succeeded" });
    const goodSig = createHmac("sha256", "whsec_test").update(body).digest("hex");

    expect((await handleWebhook(db, "razorpay", body, "deadbeef")).ok).toBe(false); // bad signature
    expect((await handleWebhook(db, "razorpay", body, goodSig)).ok).toBe(true); // valid signature
  });

  it("F-32: fails closed in production when the signing secret is unset", async () => {
    const env = process.env as Record<string, string | undefined>;
    const originalEnv = env.NODE_ENV;
    delete env.RAZORPAY_WEBHOOK_SECRET;
    const r = await razorpayIntent(); // razorpay → pending
    const body = JSON.stringify({ gatewayRef: r.reference, status: "succeeded" });
    try {
      // Non-production: an unsigned webhook is trusted (sandbox/dev seam).
      env.NODE_ENV = "test";
      expect((await handleWebhook(db, "razorpay", body, "")).ok).toBe(true);
      // Production with no secret: MUST reject (fail closed) instead of trusting.
      env.NODE_ENV = "production";
      expect((await handleWebhook(db, "razorpay", body, "")).ok).toBe(false);
    } finally {
      env.NODE_ENV = originalEnv;
    }
  });

  it("F-33: verifies a genuine Stripe t=,v1= signature and rejects tampered/stale ones", async () => {
    process.env.STRIPE_WEBHOOK_SECRET = "whsec_stripe";
    const r = await initiateCheckout(db, admin, "us", "pro"); // stripe sandbox → succeeded intent exists
    // Move the intent back to pending so the webhook has work to do.
    await db.update(s.paymentIntents).set({ status: "pending" }).where(eq(s.paymentIntents.id, r.intentId));
    const body = JSON.stringify({ gatewayRef: r.reference, status: "succeeded" });
    try {
      const ts = Math.floor(Date.now() / 1000);
      const v1 = createHmac("sha256", "whsec_stripe").update(`${ts}.${body}`).digest("hex");
      const goodHeader = `t=${ts},v1=${v1}`;

      // A bare hex HMAC (the old, wrong scheme) must NOT verify.
      const bareHmac = createHmac("sha256", "whsec_stripe").update(body).digest("hex");
      expect((await handleWebhook(db, "stripe", body, bareHmac)).ok).toBe(false);

      // A genuine Stripe header verifies.
      expect((await handleWebhook(db, "stripe", body, goodHeader)).ok).toBe(true);

      // Tampered v1 is rejected.
      await db.update(s.paymentIntents).set({ status: "pending" }).where(eq(s.paymentIntents.id, r.intentId));
      expect((await handleWebhook(db, "stripe", body, `t=${ts},v1=deadbeef`)).ok).toBe(false);

      // Stale timestamp (outside tolerance) is rejected even with a correct HMAC.
      const staleTs = ts - 10_000;
      const staleV1 = createHmac("sha256", "whsec_stripe").update(`${staleTs}.${body}`).digest("hex");
      expect((await handleWebhook(db, "stripe", body, `t=${staleTs},v1=${staleV1}`)).ok).toBe(false);
    } finally {
      delete process.env.STRIPE_WEBHOOK_SECRET;
    }
  });

  it("parses a REAL Stripe checkout.session.completed event and activates the base plan", async () => {
    const { _resetSubscribers, subscribe } = await import("../events/bus");
    const { EVENTS } = await import("../events/types");
    _resetSubscribers();
    const activated: unknown[] = [];
    subscribe(EVENTS.BILLING_PLAN_ACTIVATED, async (_db, e) => { activated.push(e); });

    // A BFF-checkout base-plan (pro) intent keyed on the Stripe Checkout Session id.
    const sessionId = "cs_test_123";
    const [intent] = await db.insert(s.paymentIntents).values({
      tenantId: T, actorId: admin.id, country: "us", gateway: "stripe", plan: "pro",
      amountCents: 3999, currency: "USD", status: "pending", gatewayRef: sessionId,
    }).returning();
    // The checkout stamped which learner this was for (real audit row, bound to THIS session — an
    // audit row without the session id is no longer evidence of who paid; BE-05).
    const { appendAudit } = await import("../core/audit");
    await appendAudit(db, { tenantId: T, actorId: admin.id, actorRole: "district_admin", action: "start_learner_checkout", resource: "billing/stripe", subjectId: "lp-payer", details: { sessionId } });

    // The REAL Stripe event shape — {type, data:{object}} — NOT our custom body.
    const stripeEvent = JSON.stringify({
      id: "evt_1", type: "checkout.session.completed",
      data: { object: { id: sessionId, payment_status: "paid" } },
    });
    // Non-production without a secret → trusted (sandbox seam), so the parser is exercised.
    const res = await handleWebhook(db, "stripe", stripeEvent, "");
    expect(res).toEqual({ ok: true, status: "succeeded" });
    const [after] = await db.select().from(s.paymentIntents).where(eq(s.paymentIntents.id, intent.id));
    expect(after.status).toBe("succeeded");
    // The base-plan activation fired on the spine with the right learner + plan.
    expect(activated.length).toBe(1);
    expect((activated[0] as { subjectId: string; payload: { planId: string } }).subjectId).toBe("lp-payer");
    expect((activated[0] as { payload: { planId: string } }).payload.planId).toBe("pro");
    _resetSubscribers();
  });
});

describe("dunning", () => {
  it("schedules immediate, +3d, +7d, +14d, then suspends", () => {
    const from = new Date("2026-06-01T00:00:00Z");
    expect(nextDunningAt(1, from)!.getTime()).toBe(from.getTime());
    expect(nextDunningAt(2, from)!.getTime()).toBe(from.getTime() + 3 * 86_400_000);
    expect(nextDunningAt(4, from)!.getTime()).toBe(from.getTime() + 14 * 86_400_000);
    expect(nextDunningAt(5, from)).toBeNull(); // exhausted → suspend
  });

  it("retries a due unpaid intent and suspends an exhausted one", async () => {
    const now = new Date();
    const old = new Date(now.getTime() - 10 * 86_400_000);
    // due intent: 1 prior attempt 10d ago → next retry (attempt 2, +3d) is overdue
    const [due] = await db.insert(s.paymentIntents).values({ tenantId: T, actorId: admin.id, country: "in", gateway: "razorpay", plan: "family", amountCents: 99900, currency: "INR", status: "pending", gatewayRef: "sbx_razorpay_due" }).returning();
    await db.insert(s.paymentAttempts).values({ tenantId: T, intentId: due.id, attempt: 1, status: "failed", attemptedAt: old });
    // exhausted intent: 4 prior attempts → next is suspend
    const [exhausted] = await db.insert(s.paymentIntents).values({ tenantId: T, actorId: admin.id, country: "ke", gateway: "mpesa", plan: "family", amountCents: 150000, currency: "KES", status: "failed", gatewayRef: "sbx_mpesa_exh" }).returning();
    for (let i = 1; i <= 4; i++) await db.insert(s.paymentAttempts).values({ tenantId: T, intentId: exhausted.id, attempt: i, status: "failed", attemptedAt: old });

    const res = await runDunning(db, admin, now);
    expect(res.retried).toBe(1);
    expect(res.suspended).toBe(1);
    const [exhaustedAfter] = await db.select().from(s.paymentIntents).where(eq(s.paymentIntents.id, exhausted.id));
    expect(exhaustedAfter.status).toBe("canceled");
  });
});
