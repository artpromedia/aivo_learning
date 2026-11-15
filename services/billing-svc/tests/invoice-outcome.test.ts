/**
 * Invoice outcome — what a Stripe invoice event means for money.
 *
 * Three rules, proved on the pure decision and then against real webhook
 * dispatch + Postgres:
 *
 *   1. `invoice.finalized` is not a payment. It updates the invoice mirror
 *      and changes no payment or entitlement state.
 *   2. "Paid" requires the invoice to BE paid: `invoice.paid` /
 *      `invoice.payment_succeeded` only count when the invoice says so, and
 *      `paid_at` is Stripe's own timestamp, never the receiver's clock.
 *   3. A paid invoice is never un-paid: a late or out-of-order event whose
 *      snapshot predates the payment changes nothing — not the mirror, not
 *      the subscription's payment status, and no dunning email goes out.
 *
 * The DB-backed cases skip when DATABASE_URL is unset. Every fixture is
 * synthetic (a tenant and a parent created per case).
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { actualPaidAt, invoiceIsSettled, invoiceOutcome, recordedPaidAt } from "../src/domain/invoice-outcome.js";

const SKIP = !process.env.DATABASE_URL;
const silentLog = { info: () => {}, warn: () => {}, error: () => {} };

test("D7 recordedPaidAt: Stripe's paid_at, else the paid row's, else the payment event's event.created", () => {
  const event = new Date("2026-11-01T10:00:30Z");
  const stripeSec = Date.parse("2026-11-01T10:00:00Z") / 1000;
  const earlier = new Date("2026-10-31T09:00:00Z");
  const paid = { status: "paid", paid: true };
  // 1. Stripe's own timestamp wins over everything.
  assert.equal(
    recordedPaidAt({
      invoice: { ...paid, status_transitions: { paid_at: stripeSec } },
      outcome: "paid",
      eventCreated: event,
      previous: { status: "paid", paidAt: earlier },
    })?.toISOString(),
    "2026-11-01T10:00:00.000Z",
  );
  // 2. A paid row keeps the time it already has.
  assert.equal(
    recordedPaidAt({ invoice: paid, outcome: "paid", eventCreated: event, previous: { status: "paid", paidAt: earlier } }),
    earlier,
  );
  // 3. A payment without a timestamp records the event's own time — the old
  //    behaviour stored NULL, and a receiver-clock stamp on an OPEN row is
  //    never carried over.
  assert.equal(recordedPaidAt({ invoice: paid, outcome: "paid", eventCreated: event }), event);
  assert.equal(
    recordedPaidAt({ invoice: paid, outcome: "paid", eventCreated: event, previous: { status: "open", paidAt: earlier } }),
    event,
  );
  // Not a payment, or not settled: no time is invented.
  assert.equal(recordedPaidAt({ invoice: paid, outcome: "finalized", eventCreated: event }), null);
  assert.equal(recordedPaidAt({ invoice: { status: "open", paid: false }, outcome: "payment_failed", eventCreated: event }), null);
  assert.equal(
    recordedPaidAt({ invoice: { status: "paid", paid: false }, outcome: "finalized", eventCreated: event, previous: { status: "paid", paidAt: earlier } }),
    null,
  );
});

// ── Pure decision ────────────────────────────────────────────────────────────

test("invoiceOutcome: finalization and unsettled 'paid' events are never a payment", () => {
  // invoice.finalized is a mirror update whatever the invoice says.
  assert.equal(invoiceOutcome("invoice.finalized", { status: "open", paid: false }), "finalized");
  assert.equal(invoiceOutcome("invoice.finalized", { status: "draft" }), "finalized");
  assert.equal(invoiceOutcome("invoice.finalized", { status: "paid", paid: true }), "finalized");
  assert.equal(invoiceOutcome("invoice.finalized", {}), "finalized");

  // A payment event needs a settled invoice.
  for (const type of ["invoice.paid", "invoice.payment_succeeded"]) {
    assert.equal(invoiceOutcome(type, { status: "paid", paid: true }), "paid", type);
    assert.equal(invoiceOutcome(type, { status: "open", paid: false }), "finalized", type);
    assert.equal(invoiceOutcome(type, { status: "draft" }), "finalized", type);
    assert.equal(invoiceOutcome(type, { status: "void", paid: false }), "finalized", type);
    assert.equal(invoiceOutcome(type, { status: "uncollectible", paid: false }), "finalized", type);
    assert.equal(invoiceOutcome(type, { status: null }), "finalized", type);
    assert.equal(invoiceOutcome(type, {}), "finalized", type);
    // Contradictory payloads are refused, not believed.
    assert.equal(invoiceOutcome(type, { status: "paid", paid: false }), "finalized", type);
    assert.equal(invoiceOutcome(type, { status: "open", paid: true }), "finalized", type);
    assert.equal(invoiceOutcome(type, { paid: true }), "finalized", type);
  }
});

test("invoiceOutcome: status is authoritative when the legacy `paid` boolean is absent", () => {
  // Stripe removed Invoice.paid in API version 2025-03-31.basil; the payload
  // shape follows the webhook endpoint's version, not the SDK pin.
  assert.equal(invoiceIsSettled({ status: "paid" }), true);
  assert.equal(invoiceIsSettled({ status: "paid", paid: null }), true);
  assert.equal(invoiceIsSettled({ status: "paid", paid: true }), true);
  assert.equal(invoiceIsSettled({ status: "paid", paid: false }), false);
  assert.equal(invoiceIsSettled({ status: "open" }), false);
  assert.equal(invoiceIsSettled({ status: "open", paid: true }), false);
  assert.equal(invoiceIsSettled({}), false);
  assert.equal(invoiceOutcome("invoice.paid", { status: "paid" }), "paid");
  assert.equal(invoiceOutcome("invoice.payment_succeeded", { status: "paid" }), "paid");
});

test("invoiceOutcome: a failure only counts while the invoice is not paid", () => {
  assert.equal(invoiceOutcome("invoice.payment_failed", { status: "open", paid: false }), "payment_failed");
  assert.equal(invoiceOutcome("invoice.payment_failed", { status: "uncollectible" }), "payment_failed");
  assert.equal(invoiceOutcome("invoice.payment_failed", {}), "payment_failed");
  // The invoice has been paid since: this is not a failure any more.
  assert.equal(invoiceOutcome("invoice.payment_failed", { status: "paid", paid: true }), "finalized");
  assert.equal(invoiceOutcome("invoice.payment_failed", { status: "paid" }), "finalized");
  // Unknown event names never become a payment or a failure.
  assert.equal(invoiceOutcome("invoice.updated", { status: "paid", paid: true }), "finalized");
  assert.equal(invoiceOutcome("", { status: "paid", paid: true }), "finalized");
});

test("actualPaidAt: Stripe's timestamp or nothing", () => {
  assert.equal(actualPaidAt({}), null);
  assert.equal(actualPaidAt({ status_transitions: null }), null);
  assert.equal(actualPaidAt({ status_transitions: {} }), null);
  assert.equal(actualPaidAt({ status_transitions: { paid_at: null } }), null);
  assert.equal(actualPaidAt({ status_transitions: { paid_at: 0 } }), null);
  assert.equal(actualPaidAt({ status_transitions: { paid_at: -5 } }), null);
  assert.equal(actualPaidAt({ status_transitions: { paid_at: Number.NaN } }), null);
  assert.equal(actualPaidAt({ status_transitions: { paid_at: "1000" as unknown as number } }), null);
  assert.equal(
    actualPaidAt({ status_transitions: { paid_at: 1000 } })?.toISOString(),
    "1970-01-01T00:16:40.000Z",
  );
});

// ── Real dispatch + Postgres ────────────────────────────────────────────────

const NOW_SEC = 1_700_000_000;
const PAID_AT_SEC = NOW_SEC + 30 * 86400 + 90;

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

/** A synthetic family tenant + parent with a TRIALING plan subscription (payment_status NULL). */
async function seedTrialingSubscription(
  db: any,
  dispatchStripeEvent: any,
): Promise<{ tenantId: string; userId: string; subId: string }> {
  const { tenants, users } = await import("@aivo/db");
  const stamp = `${Date.now()}-${Math.random().toString(16).slice(2, 10)}`;
  const [t] = await db
    .insert(tenants)
    .values({ name: `invoice-outcome-${stamp}`, type: "B2C_FAMILY" } as any)
    .returning();
  const [u] = await db
    .insert(users)
    .values({
      tenantId: t.id,
      name: "Synthetic Parent",
      role: "PARENT",
      email: `invoice-outcome-${stamp}@test.local`,
    } as any)
    .returning();
  const subId = `sub_invoice_outcome_${stamp}`;
  await dispatchStripeEvent(
    db,
    {
      id: `evt_${subId}_created`,
      type: "customer.subscription.created",
      created: NOW_SEC,
      data: {
        object: {
          id: subId,
          object: "subscription",
          customer: "cus_invoice_outcome",
          status: "trialing",
          cancel_at_period_end: false,
          current_period_start: NOW_SEC,
          current_period_end: NOW_SEC + 30 * 86400,
          canceled_at: null,
          trial_start: NOW_SEC,
          trial_end: NOW_SEC + 30 * 86400,
          items: { data: [{ id: "si_invoice_outcome", price: { id: "price_invoice_outcome_pro" } }] },
          metadata: {
            aivo_tenant_id: t.id,
            userId: u.id,
            aivo_plan_id: "pro",
            aivo_terms_accepted_at: "2026-07-01T12:00:00.000Z",
            aivo_terms_version: "2026-06-25.1",
          },
        },
      },
    },
    silentLog,
  );
  return { tenantId: t.id as string, userId: u.id as string, subId };
}

interface InvoiceEventOpts {
  type: string;
  invoiceId: string;
  subId: string;
  /** Seconds after the first-charge moment (trial end + 60s). */
  createdOffsetSec?: number;
  status: string;
  /** `undefined` omits the legacy boolean altogether. */
  paid?: boolean;
  amountDue?: number;
  amountPaid?: number;
  /** Stripe's status_transitions.paid_at; `undefined` omits status_transitions. */
  paidAtSec?: number | null;
}

let eventSeq = 0;
function invoiceEvent(opts: InvoiceEventOpts): any {
  const object: Record<string, unknown> = {
    id: opts.invoiceId,
    object: "invoice",
    customer: "cus_invoice_outcome",
    subscription: opts.subId,
    status: opts.status,
    amount_due: opts.amountDue ?? 3999,
    amount_paid: opts.amountPaid ?? 0,
    currency: "usd",
    number: "INV-OUTCOME-1",
    hosted_invoice_url: "https://invoice.stripe.test/i/outcome",
    invoice_pdf: null,
    period_start: NOW_SEC + 30 * 86400,
    period_end: NOW_SEC + 60 * 86400,
    metadata: {},
  };
  if (opts.paid !== undefined) object.paid = opts.paid;
  if (opts.paidAtSec !== undefined) object.status_transitions = { paid_at: opts.paidAtSec };
  eventSeq += 1;
  return {
    id: `evt_${opts.invoiceId}_${eventSeq}`,
    type: opts.type,
    created: NOW_SEC + 30 * 86400 + 60 + (opts.createdOffsetSec ?? 0),
    data: { object },
  };
}

const paidInvoice = (o: Pick<InvoiceEventOpts, "invoiceId" | "subId"> & Partial<InvoiceEventOpts>): any =>
  invoiceEvent({
    type: "invoice.paid",
    status: "paid",
    paid: true,
    amountPaid: o.amountDue ?? 3999,
    paidAtSec: PAID_AT_SEC,
    ...o,
  });

const openInvoice = (o: Pick<InvoiceEventOpts, "invoiceId" | "subId" | "type"> & Partial<InvoiceEventOpts>): any =>
  invoiceEvent({ status: "open", paid: false, amountPaid: 0, paidAtSec: null, ...o });

/** The stored facts an invoice event may or may not change. */
async function facts(db: any, subId: string, invoiceId: string) {
  const { subscriptions, invoices, invoicesCache, auditEvents } = await import("@aivo/db");
  const { asc, eq, sql } = await import("drizzle-orm");
  const [sub] = await db
    .select({ paymentStatus: subscriptions.paymentStatus })
    .from(subscriptions)
    .where(eq(subscriptions.stripeSubscriptionId, subId));
  const [mirror] = await db
    .select({ status: invoices.status, paidAt: invoices.paidAt, amountPaid: invoices.amountPaid })
    .from(invoices)
    .where(eq(invoices.stripeInvoiceId, invoiceId));
  const [cache] = await db
    .select({ status: invoicesCache.status, amountPaid: invoicesCache.amountPaid })
    .from(invoicesCache)
    .where(eq(invoicesCache.stripeInvoiceId, invoiceId));
  const audit = await db
    .select({ eventType: auditEvents.eventType })
    .from(auditEvents)
    .where(eq(auditEvents.resourceId, invoiceId))
    .orderBy(asc(auditEvents.seq));
  const dunning: any = await db.execute(
    sql`SELECT id FROM billing_outbox_events
        WHERE event_type = 'parent.payment_failed' AND aggregate_id = ${invoiceId}`,
  );
  return {
    paymentStatus: (sub?.paymentStatus ?? null) as string | null,
    mirror: mirror
      ? {
          status: mirror.status as string,
          paidAt: mirror.paidAt ? (mirror.paidAt as Date).toISOString() : null,
          amountPaid: mirror.amountPaid as number,
        }
      : null,
    cache: cache ? { status: cache.status as string, amountPaid: cache.amountPaid as number } : null,
    audit: audit.map((a: any) => a.eventType as string),
    dunning: (Array.isArray(dunning) ? dunning : dunning.rows).length as number,
  };
}

const PAID_AT_ISO = new Date(PAID_AT_SEC * 1000).toISOString();

test("invoice.finalized mirrors the invoice and is not a payment; invoice.paid is", { skip: SKIP }, async () => {
  const { db, dispatchStripeEvent } = await ctx();
  try {
    const { subId } = await seedTrialingSubscription(db, dispatchStripeEvent);
    const invoiceId = `in_${subId}`;
    assert.equal((await facts(db, subId, invoiceId)).paymentStatus, null, "nothing charged during the trial");

    await dispatchStripeEvent(db, openInvoice({ type: "invoice.finalized", invoiceId, subId }), silentLog);
    const finalized = await facts(db, subId, invoiceId);
    // The mirror reflects Stripe: an open invoice, nothing collected.
    assert.deepEqual(finalized.mirror, { status: "open", paidAt: null, amountPaid: 0 });
    assert.deepEqual(finalized.cache, { status: "open", amountPaid: 0 });
    // No payment happened, so nothing may claim one.
    assert.equal(finalized.paymentStatus, null, "finalization must not mark the subscription paid");
    assert.deepEqual(finalized.audit, ["billing.invoice.finalized"]);
    assert.equal(finalized.dunning, 0);

    await dispatchStripeEvent(db, paidInvoice({ invoiceId, subId, createdOffsetSec: 30 }), silentLog);
    const paid = await facts(db, subId, invoiceId);
    assert.deepEqual(paid.mirror, { status: "paid", paidAt: PAID_AT_ISO, amountPaid: 3999 });
    assert.deepEqual(paid.cache, { status: "paid", amountPaid: 3999 });
    assert.equal(paid.paymentStatus, "paid");
    assert.deepEqual(paid.audit, ["billing.invoice.finalized", "billing.invoice.paid"]);
  } finally {
    await teardown(db);
  }
});

test("a payment event for an invoice that is not paid changes no payment state", { skip: SKIP }, async () => {
  const { db, dispatchStripeEvent } = await ctx();
  try {
    const { subId } = await seedTrialingSubscription(db, dispatchStripeEvent);
    const invoiceId = `in_${subId}`;
    let offset = 0;
    for (const type of ["invoice.paid", "invoice.payment_succeeded"]) {
      for (const state of [
        { status: "open", paid: false },
        { status: "paid", paid: false }, // contradictory
        { status: "open", paid: true }, // contradictory
      ]) {
        offset += 1;
        await dispatchStripeEvent(
          db,
          invoiceEvent({ type, invoiceId, subId, createdOffsetSec: offset, paidAtSec: PAID_AT_SEC, ...state }),
          silentLog,
        );
        const after = await facts(db, subId, invoiceId);
        assert.equal(after.paymentStatus, null, `${type} ${JSON.stringify(state)} must not mark the subscription paid`);
        assert.ok(!after.audit.includes("billing.invoice.paid"), `${type} ${JSON.stringify(state)} is not audited as paid`);
        assert.equal(after.dunning, 0);
      }
    }
  } finally {
    await teardown(db);
  }
});

test("a paid invoice is never un-paid by a late or out-of-order event", { skip: SKIP }, async () => {
  const { db, dispatchStripeEvent } = await ctx();
  try {
    const { subId } = await seedTrialingSubscription(db, dispatchStripeEvent);
    const invoiceId = `in_${subId}`;
    await dispatchStripeEvent(db, paidInvoice({ invoiceId, subId, createdOffsetSec: 30 }), silentLog);
    const paid = await facts(db, subId, invoiceId);
    assert.deepEqual(paid.mirror, { status: "paid", paidAt: PAID_AT_ISO, amountPaid: 3999 });
    assert.equal(paid.paymentStatus, "paid");

    // Each of these carries a snapshot from BEFORE the payment. None is
    // older by event time than the paid event's second, or is even newer —
    // so the timestamp guard alone would have applied them.
    const late = [
      // invoice.finalized created in the same second as invoice.paid, delivered after it.
      openInvoice({ type: "invoice.finalized", invoiceId, subId, createdOffsetSec: 30 }),
      // A failure notice delivered after the retry that paid the invoice.
      openInvoice({ type: "invoice.payment_failed", invoiceId, subId, createdOffsetSec: 30 }),
      openInvoice({ type: "invoice.payment_failed", invoiceId, subId, createdOffsetSec: 600 }),
      // A "paid" event whose invoice snapshot is not paid.
      openInvoice({ type: "invoice.paid", invoiceId, subId, createdOffsetSec: 700 }),
      // And one that IS older by event time (the pre-existing stale guard).
      openInvoice({ type: "invoice.payment_failed", invoiceId, subId, createdOffsetSec: 1 }),
    ];
    for (const event of late) {
      await dispatchStripeEvent(db, event, silentLog);
      assert.deepEqual(
        await facts(db, subId, invoiceId),
        paid,
        `${event.type} (created +${event.created - (NOW_SEC + 30 * 86400 + 60)}s) must change nothing on a paid invoice`,
      );
    }
    // Spelled out, since the deepEqual above compares against a snapshot:
    const end = await facts(db, subId, invoiceId);
    assert.equal(end.mirror?.status, "paid");
    assert.equal(end.cache?.status, "paid");
    assert.equal(end.paymentStatus, "paid", "the subscription was not flipped to failed");
    assert.equal(end.dunning, 0, "no dunning email for money that was collected");
    assert.deepEqual(end.audit, ["billing.invoice.paid"]);
  } finally {
    await teardown(db);
  }
});

test("a paid invoice is not rewritten by a payload that contradicts itself (status paid, paid false)", { skip: SKIP }, async () => {
  const { db, dispatchStripeEvent } = await ctx();
  try {
    const { subId } = await seedTrialingSubscription(db, dispatchStripeEvent);
    const invoiceId = `in_${subId}`;
    await dispatchStripeEvent(db, paidInvoice({ invoiceId, subId, createdOffsetSec: 30 }), silentLog);
    const paid = await facts(db, subId, invoiceId);
    assert.deepEqual(paid.mirror, { status: "paid", paidAt: PAID_AT_ISO, amountPaid: 3999 });

    // The settlement rule refuses `status: "paid", paid: false`. The un-pay
    // guard has to refuse it too: a bare status compare let it through, and
    // the row kept its "paid" status while losing paid_at and amount_paid —
    // the two facts revenue reporting reads.
    for (const type of ["invoice.paid", "invoice.payment_succeeded", "invoice.finalized", "invoice.payment_failed"]) {
      await dispatchStripeEvent(
        db,
        invoiceEvent({ type, invoiceId, subId, createdOffsetSec: 40, status: "paid", paid: false, amountPaid: 0 }),
        silentLog,
      );
      assert.deepEqual(
        await facts(db, subId, invoiceId),
        paid,
        `${type} with status paid / paid false must change nothing on a paid invoice`,
      );
    }
  } finally {
    await teardown(db);
  }
});

test("a receiver-clock paid_at left on an OPEN invoice by the old handler is never kept as the payment time", { skip: SKIP }, async () => {
  const { db, dispatchStripeEvent } = await ctx();
  try {
    const { invoices } = await import("@aivo/db");
    const { tenantId, subId } = await seedTrialingSubscription(db, dispatchStripeEvent);
    const invoiceId = `in_${subId}`;
    // What the pre-rule handler wrote for `invoice.finalized`: an open
    // invoice stamped with the time the webhook happened to arrive.
    const receiverClock = new Date((NOW_SEC + 30 * 86400 + 61) * 1000);
    await db.insert(invoices).values({
      tenantId,
      stripeInvoiceId: invoiceId,
      stripeCustomerId: "cus_invoice_outcome",
      stripeSubscriptionId: subId,
      status: "open",
      amountDue: 3999,
      amountPaid: 0,
      currency: "usd",
      paidAt: receiverClock,
      lastStripeEventAt: new Date((NOW_SEC + 30 * 86400 + 60) * 1000),
    } as any);

    // The payment arrives without status_transitions.paid_at: the payment
    // counts, and paid_at is the payment event's own event.created (D7) —
    // never the receiver's old stamp.
    const paidEvent = paidInvoice({ invoiceId, subId, createdOffsetSec: 30, paidAtSec: undefined });
    await dispatchStripeEvent(db, paidEvent, silentLog);
    const noTimestamp = await facts(db, subId, invoiceId);
    assert.deepEqual(noTimestamp.mirror, {
      status: "paid",
      paidAt: new Date(paidEvent.created * 1000).toISOString(),
      amountPaid: 3999,
    });
    assert.notEqual(noTimestamp.mirror?.paidAt, receiverClock.toISOString());
    assert.equal(noTimestamp.paymentStatus, "paid");

    // Stripe's own timestamp is recorded when an event carries it, and from
    // then on it is kept.
    await dispatchStripeEvent(
      db,
      paidInvoice({ type: "invoice.payment_succeeded", invoiceId, subId, createdOffsetSec: 31 }),
      silentLog,
    );
    await dispatchStripeEvent(
      db,
      paidInvoice({ invoiceId, subId, createdOffsetSec: 32, paidAtSec: undefined }),
      silentLog,
    );
    assert.equal((await facts(db, subId, invoiceId)).mirror?.paidAt, PAID_AT_ISO);
  } finally {
    await teardown(db);
  }
});

test("paid_at is Stripe's payment time, never the receiver's clock, and is not erased", { skip: SKIP }, async () => {
  const { db, dispatchStripeEvent } = await ctx();
  try {
    const { subId } = await seedTrialingSubscription(db, dispatchStripeEvent);
    const invoiceId = `in_${subId}`;

    // Paid, but the payload carries no status_transitions.paid_at: the
    // payment event's own event.created (Stripe's clock, the same on every
    // redelivery) is recorded, so the payment is not lost from revenue
    // windows (D7).
    const paidEvent = paidInvoice({ invoiceId, subId, createdOffsetSec: 30, paidAtSec: undefined });
    await dispatchStripeEvent(db, paidEvent, silentLog);
    const noTimestamp = await facts(db, subId, invoiceId);
    assert.deepEqual(
      noTimestamp.mirror,
      { status: "paid", paidAt: new Date(paidEvent.created * 1000).toISOString(), amountPaid: 3999 },
      "the event time, not the receiver's clock",
    );
    assert.equal(noTimestamp.paymentStatus, "paid", "the payment itself still counts");

    // The companion event carries Stripe's timestamp: it is recorded as sent.
    await dispatchStripeEvent(
      db,
      paidInvoice({ type: "invoice.payment_succeeded", invoiceId, subId, createdOffsetSec: 31 }),
      silentLog,
    );
    assert.equal((await facts(db, subId, invoiceId)).mirror?.paidAt, PAID_AT_ISO);

    // A later snapshot of the same paid invoice without the timestamp —
    // including a finalized event that already shows it paid — keeps it.
    await dispatchStripeEvent(
      db,
      paidInvoice({ invoiceId, subId, createdOffsetSec: 32, paidAtSec: undefined }),
      silentLog,
    );
    await dispatchStripeEvent(
      db,
      paidInvoice({ type: "invoice.finalized", invoiceId, subId, createdOffsetSec: 33, paidAtSec: null }),
      silentLog,
    );
    const end = await facts(db, subId, invoiceId);
    assert.deepEqual(end.mirror, { status: "paid", paidAt: PAID_AT_ISO, amountPaid: 3999 });
    assert.equal(end.paymentStatus, "paid");
  } finally {
    await teardown(db);
  }
});

test("a zero-total paid invoice is a payment; so is one without the legacy `paid` boolean", { skip: SKIP }, async () => {
  const { db, dispatchStripeEvent } = await ctx();
  try {
    const zero = await seedTrialingSubscription(db, dispatchStripeEvent);
    const zeroInvoice = `in_${zero.subId}`;
    await dispatchStripeEvent(
      db,
      paidInvoice({ invoiceId: zeroInvoice, subId: zero.subId, amountDue: 0, amountPaid: 0 }),
      silentLog,
    );
    const zeroFacts = await facts(db, zero.subId, zeroInvoice);
    assert.deepEqual(zeroFacts.mirror, { status: "paid", paidAt: PAID_AT_ISO, amountPaid: 0 });
    assert.equal(zeroFacts.paymentStatus, "paid");
    assert.deepEqual(zeroFacts.audit, ["billing.invoice.paid"]);

    const basil = await seedTrialingSubscription(db, dispatchStripeEvent);
    const basilInvoice = `in_${basil.subId}`;
    await dispatchStripeEvent(
      db,
      paidInvoice({ invoiceId: basilInvoice, subId: basil.subId, paid: undefined }),
      silentLog,
    );
    const basilFacts = await facts(db, basil.subId, basilInvoice);
    assert.deepEqual(basilFacts.mirror, { status: "paid", paidAt: PAID_AT_ISO, amountPaid: 3999 });
    assert.equal(basilFacts.paymentStatus, "paid");
  } finally {
    await teardown(db);
  }
});

test("a failed charge still fails, duns once, and a later payment recovers it", { skip: SKIP }, async () => {
  const { db, dispatchStripeEvent } = await ctx();
  try {
    const { subId } = await seedTrialingSubscription(db, dispatchStripeEvent);
    const invoiceId = `in_${subId}`;

    await dispatchStripeEvent(db, openInvoice({ type: "invoice.finalized", invoiceId, subId }), silentLog);
    await dispatchStripeEvent(
      db,
      openInvoice({ type: "invoice.payment_failed", invoiceId, subId, createdOffsetSec: 5 }),
      silentLog,
    );
    // Stripe's automatic retry fails again: still one dunning email.
    await dispatchStripeEvent(
      db,
      openInvoice({ type: "invoice.payment_failed", invoiceId, subId, createdOffsetSec: 86400 }),
      silentLog,
    );
    const failed = await facts(db, subId, invoiceId);
    assert.equal(failed.paymentStatus, "failed");
    assert.equal(failed.dunning, 1);
    assert.deepEqual(failed.mirror, { status: "open", paidAt: null, amountPaid: 0 });
    assert.ok(failed.audit.includes("billing.invoice.failed"));
    assert.ok(failed.audit.includes("billing.payment.failed"));

    // The parent updates the card and the retry succeeds.
    await dispatchStripeEvent(db, paidInvoice({ invoiceId, subId, createdOffsetSec: 2 * 86400 }), silentLog);
    const recovered = await facts(db, subId, invoiceId);
    assert.equal(recovered.paymentStatus, "paid");
    assert.deepEqual(recovered.mirror, { status: "paid", paidAt: PAID_AT_ISO, amountPaid: 3999 });
    assert.equal(recovered.dunning, 1);
  } finally {
    await teardown(db);
  }
});

test("a failure notice for an invoice that is already paid is not a failure", { skip: SKIP }, async () => {
  const { db, dispatchStripeEvent } = await ctx();
  try {
    // No mirror row yet: the first thing this service hears about the
    // invoice is a payment_failed event whose invoice is settled.
    const { subId } = await seedTrialingSubscription(db, dispatchStripeEvent);
    const invoiceId = `in_${subId}`;
    await dispatchStripeEvent(
      db,
      paidInvoice({ type: "invoice.payment_failed", invoiceId, subId }),
      silentLog,
    );
    const after = await facts(db, subId, invoiceId);
    assert.equal(after.mirror?.status, "paid", "the mirror still records Stripe's state");
    assert.notEqual(after.paymentStatus, "failed");
    assert.equal(after.dunning, 0);
    assert.ok(!after.audit.includes("billing.invoice.failed"));
    assert.ok(!after.audit.includes("billing.payment.failed"));
  } finally {
    await teardown(db);
  }
});
