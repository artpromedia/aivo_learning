/**
 * Parent 30-day trial lifecycle (DB-backed).
 *
 * Proves, against real webhook dispatch + the billing outbox:
 *   1. a trialing subscription.created persists TRIALING with trial window +
 *      the durable auto-conversion consent from Stripe metadata, and the
 *      confirmation enqueue carries the trial terms (isTrial/trialEndsAt) —
 *      with paymentStatus NULL (nothing has been charged);
 *   2. trialing → active (conversion) enqueues parent.trial_converted
 *      exactly once, replay-safe;
 *   3. scheduling cancel-at-period-end during the trial enqueues
 *      parent.cancel_scheduled with the trial end as the effective date;
 *   4. customer.subscription.deleted enqueues parent.subscription_ended;
 *   5. invoice.payment_failed flips payment_status and enqueues
 *      parent.payment_failed (idempotent per invoice);
 *   6. the Stripe "paused" state (trial ended, no card) maps to PAST_DUE,
 *      never ACTIVE.
 *
 * Skipped when DATABASE_URL is unset.
 */
import { test } from "node:test";
import assert from "node:assert/strict";

const SKIP = !process.env.DATABASE_URL;
const silentLog = { info: () => {}, warn: () => {}, error: () => {} };

async function ctx() {
  const { createDb } = await import("@aivo/db");
  const { dispatchStripeEvent } = await import("../src/routes/webhooks.js");
  const db = createDb(process.env.DATABASE_URL!);
  return { db, dispatchStripeEvent };
}

async function teardown(db: any) {
  const { closeDb } = await import("@aivo/db");
  await closeDb(db);
}

async function seed(db: any): Promise<{ tenantId: string; userId: string }> {
  const { tenants, users } = await import("@aivo/db");
  const stamp = `${Date.now()}-${Math.random().toString(16).slice(2, 8)}`;
  const [t] = await db
    .insert(tenants)
    .values({ name: `trial-${stamp}`, type: "B2C_FAMILY" } as any)
    .returning();
  const [u] = await db
    .insert(users)
    .values({
      tenantId: t.id,
      name: "Trial Parent",
      role: "PARENT",
      email: `trial-${stamp}@test.local`,
    } as any)
    .returning();
  return { tenantId: t.id as string, userId: u.id as string };
}

const NOW_SEC = 1_700_000_000;
const CONSENT_AT = "2026-07-01T12:00:00.000Z";

function trialingSubEvent(opts: {
  subId: string;
  eventId: string;
  tenantId: string;
  userId: string;
  status?: string;
  type?: string;
  cancelAtPeriodEnd?: boolean;
  createdOffsetSec?: number;
}): any {
  const created = NOW_SEC + (opts.createdOffsetSec ?? 0);
  return {
    id: opts.eventId,
    type: opts.type ?? "customer.subscription.created",
    created,
    data: {
      object: {
        id: opts.subId,
        object: "subscription",
        customer: "cus_trial_1",
        status: opts.status ?? "trialing",
        cancel_at_period_end: opts.cancelAtPeriodEnd ?? false,
        current_period_start: NOW_SEC,
        current_period_end: NOW_SEC + 30 * 86400,
        canceled_at: null,
        trial_start: NOW_SEC,
        trial_end: NOW_SEC + 30 * 86400,
        items: { data: [{ id: "si_trial", price: { id: "price_trial_pro" } }] },
        metadata: {
          aivo_tenant_id: opts.tenantId,
          userId: opts.userId,
          aivo_plan_id: "pro",
          aivo_terms_accepted_at: CONSENT_AT,
          aivo_terms_version: "2026-06-25.1",
        },
      },
    },
  };
}

async function outboxRows(db: any, eventType: string, aggregateId: string): Promise<any[]> {
  const { sql } = await import("drizzle-orm");
  const rows: any = await db.execute(
    sql`SELECT id, payload FROM billing_outbox_events
        WHERE event_type = ${eventType} AND aggregate_id = ${aggregateId}`,
  );
  return Array.isArray(rows) ? rows : rows.rows;
}

async function loadSub(db: any, subId: string): Promise<any> {
  const { subscriptions } = await import("@aivo/db");
  const { eq } = await import("drizzle-orm");
  const [row] = await db
    .select()
    .from(subscriptions)
    .where(eq(subscriptions.stripeSubscriptionId, subId))
    .limit(1);
  return row ?? null;
}

test("trialing creation persists trial window + consent; confirmation carries trial terms", { skip: SKIP }, async () => {
  const { db, dispatchStripeEvent } = await ctx();
  try {
    const { tenantId, userId } = await seed(db);
    const subId = `sub_trial_${Date.now()}_a`;
    await dispatchStripeEvent(
      db,
      trialingSubEvent({ subId, eventId: `evt_${subId}_1`, tenantId, userId }),
      silentLog,
    );
    const row = await loadSub(db, subId);
    assert.ok(row, "subscription row created");
    assert.equal(row.status, "TRIALING");
    assert.equal(row.stripeStatus, "trialing");
    // No charge has happened: payment_status must not claim "paid".
    assert.equal(row.paymentStatus, null);
    assert.ok(row.trialEndsAt instanceof Date);
    assert.ok(row.trialStartedAt instanceof Date);
    // Durable auto-conversion consent from checkout metadata.
    assert.ok(row.trialConsentedAt instanceof Date);
    assert.equal(row.trialConsentedAt.toISOString(), CONSENT_AT);
    assert.equal(row.trialConsentTermsVersion, "2026-06-25.1");

    const confirmations = await outboxRows(db, "parent.subscription_confirmation", subId);
    assert.equal(confirmations.length, 1);
    const payload = confirmations[0].payload;
    assert.equal(payload.isTrial, true);
    assert.ok(payload.trialEndsAt, "trial end date travels to comms");
  } finally {
    await teardown(db);
  }
});

test("trialing → active conversion enqueues parent.trial_converted exactly once", { skip: SKIP }, async () => {
  const { db, dispatchStripeEvent } = await ctx();
  try {
    const { tenantId, userId } = await seed(db);
    const subId = `sub_trial_${Date.now()}_b`;
    await dispatchStripeEvent(
      db,
      trialingSubEvent({ subId, eventId: `evt_${subId}_1`, tenantId, userId }),
      silentLog,
    );
    const convert = trialingSubEvent({
      subId,
      eventId: `evt_${subId}_2`,
      tenantId,
      userId,
      status: "active",
      type: "customer.subscription.updated",
      createdOffsetSec: 30 * 86400,
    });
    await dispatchStripeEvent(db, convert, silentLog);
    // Replay the SAME conversion (Stripe redelivery) — must not double-enqueue.
    await dispatchStripeEvent(
      db,
      { ...convert, id: `evt_${subId}_3` },
      silentLog,
    );
    const row = await loadSub(db, subId);
    assert.equal(row.stripeStatus, "active");
    assert.equal(row.paymentStatus, "paid");
    const converted = await outboxRows(db, "parent.trial_converted", subId);
    assert.equal(converted.length, 1);
  } finally {
    await teardown(db);
  }
});

test("cancel-at-period-end during trial enqueues parent.cancel_scheduled (trial end = effective date)", { skip: SKIP }, async () => {
  const { db, dispatchStripeEvent } = await ctx();
  try {
    const { tenantId, userId } = await seed(db);
    const subId = `sub_trial_${Date.now()}_c`;
    await dispatchStripeEvent(
      db,
      trialingSubEvent({ subId, eventId: `evt_${subId}_1`, tenantId, userId }),
      silentLog,
    );
    await dispatchStripeEvent(
      db,
      trialingSubEvent({
        subId,
        eventId: `evt_${subId}_2`,
        tenantId,
        userId,
        type: "customer.subscription.updated",
        cancelAtPeriodEnd: true,
        createdOffsetSec: 100,
      }),
      silentLog,
    );
    const scheduled = await outboxRows(db, "parent.cancel_scheduled", subId);
    assert.equal(scheduled.length, 1);
    assert.equal(scheduled[0].payload.wasTrialing, true);
    assert.ok(scheduled[0].payload.effectiveAt, "effective date present");
  } finally {
    await teardown(db);
  }
});

test("subscription.deleted enqueues parent.subscription_ended (trial cancel case)", { skip: SKIP }, async () => {
  const { db, dispatchStripeEvent } = await ctx();
  try {
    const { tenantId, userId } = await seed(db);
    const subId = `sub_trial_${Date.now()}_d`;
    await dispatchStripeEvent(
      db,
      trialingSubEvent({ subId, eventId: `evt_${subId}_1`, tenantId, userId }),
      silentLog,
    );
    await dispatchStripeEvent(
      db,
      {
        id: `evt_${subId}_2`,
        type: "customer.subscription.deleted",
        created: NOW_SEC + 200,
        data: {
          object: {
            id: subId,
            object: "subscription",
            customer: "cus_trial_1",
            status: "canceled",
            canceled_at: NOW_SEC + 200,
            metadata: { aivo_tenant_id: tenantId, userId },
          },
        },
      } as any,
      silentLog,
    );
    const row = await loadSub(db, subId);
    assert.equal(row.status, "CANCELLED");
    const ended = await outboxRows(db, "parent.subscription_ended", subId);
    assert.equal(ended.length, 1);
    assert.equal(ended[0].payload.wasTrialing, true);
  } finally {
    await teardown(db);
  }
});

test("invoice.payment_failed marks payment failed and enqueues dunning once per invoice", { skip: SKIP }, async () => {
  const { db, dispatchStripeEvent } = await ctx();
  try {
    const { tenantId, userId } = await seed(db);
    const subId = `sub_trial_${Date.now()}_e`;
    await dispatchStripeEvent(
      db,
      trialingSubEvent({ subId, eventId: `evt_${subId}_1`, tenantId, userId }),
      silentLog,
    );
    const invoiceId = `in_${subId}`;
    const failEvent = (eventId: string): any => ({
      id: eventId,
      type: "invoice.payment_failed",
      created: NOW_SEC + 30 * 86400 + 60,
      data: {
        object: {
          id: invoiceId,
          object: "invoice",
          customer: "cus_trial_1",
          subscription: subId,
          status: "open",
          amount_due: 3999,
          amount_paid: 0,
          currency: "usd",
          number: "INV-0001",
          hosted_invoice_url: "https://invoice.stripe.test/i/abc",
          invoice_pdf: null,
          period_start: NOW_SEC,
          period_end: NOW_SEC + 30 * 86400,
          status_transitions: {},
          metadata: {},
        },
      },
    });
    await dispatchStripeEvent(db, failEvent(`evt_${subId}_2`), silentLog);
    await dispatchStripeEvent(db, failEvent(`evt_${subId}_3`), silentLog);
    const row = await loadSub(db, subId);
    assert.equal(row.paymentStatus, "failed");
    const dunning = await outboxRows(db, "parent.payment_failed", invoiceId);
    assert.equal(dunning.length, 1);
    assert.equal(dunning[0].payload.amountDueCents, 3999);
    assert.ok(dunning[0].payload.hostedInvoiceUrl);
  } finally {
    await teardown(db);
  }
});

test("stripe 'paused' (trial ended, no card) maps to PAST_DUE, never ACTIVE", { skip: SKIP }, async () => {
  const { db, dispatchStripeEvent } = await ctx();
  try {
    const { tenantId, userId } = await seed(db);
    const subId = `sub_trial_${Date.now()}_f`;
    await dispatchStripeEvent(
      db,
      trialingSubEvent({ subId, eventId: `evt_${subId}_1`, tenantId, userId }),
      silentLog,
    );
    await dispatchStripeEvent(
      db,
      trialingSubEvent({
        subId,
        eventId: `evt_${subId}_2`,
        tenantId,
        userId,
        status: "paused",
        type: "customer.subscription.paused",
        createdOffsetSec: 30 * 86400,
      }),
      silentLog,
    );
    const row = await loadSub(db, subId);
    assert.equal(row.stripeStatus, "paused");
    assert.equal(row.status, "PAST_DUE");
    assert.equal(row.paymentStatus, null);
  } finally {
    await teardown(db);
  }
});
