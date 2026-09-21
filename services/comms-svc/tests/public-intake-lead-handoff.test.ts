/**
 * C12 — the public intake is the sales authority: POST /api/comms/public/
 * demo-request and /partner-enquiry through the REAL route handlers commit
 * the visitor receipt, the canonical lead and the durable CRM handoff event
 * TOGETHER.
 *
 * Against the migrated database (skipped without DATABASE_URL):
 *   - one submission = one contact_submissions row + one lead_submissions row
 *     (type discovery|partner, contact_submission_id = the receipt, the same
 *     reference, handoff pending) + one adaptive_event_outbox row keyed
 *     "lead.handoff:<lead id>" for admin-svc to drain;
 *   - an exact replay answers duplicate:true and writes nothing more;
 *   - a changed payload under the same key is a 409 with the ORIGINAL
 *     reference and the correction path, and writes nothing (the whole
 *     transaction rolled back — no orphan receipt, no second lead);
 *   - the normalized fingerprint ignores whitespace/case noise, so a retry
 *     with "  Jordan Ellis " / JORDAN@… is still the same request.
 * With a fake db, the conflict branch is proven without a database.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";

const SKIP = !process.env.DATABASE_URL;

async function bootstrap(db: any) {
  const Fastify = (await import("fastify")).default;
  const { registerNotificationRoutes } = await import("../src/routes/notifications.js");
  const app = Fastify({ logger: false });
  registerNotificationRoutes(app, db);
  await app.ready();
  return app;
}

const submit = (app: any, url: string, payload: Record<string, unknown>) =>
  app.inject({ method: "POST", url, payload });

test("public intake commits receipt + canonical lead + handoff event together", { skip: SKIP }, async () => {
  const {
    provisionTestDatabase,
    contactSubmissions,
    leadSubmissions,
    adaptiveEventOutbox,
    leadHandoffIdempotencyKey,
    LEAD_HANDOFF_EVENT_TYPE,
    LEAD_HANDOFF_SOURCE_SERVICE,
  } = await import("@aivo/db");
  const { eq, inArray } = await import("drizzle-orm");
  const { db, teardown } = await provisionTestDatabase();
  const app = await bootstrap(db);
  const run = crypto.randomUUID().slice(0, 8);
  const key = `${run}-${crypto.randomUUID()}`;
  const partnerKey = `${run}-${crypto.randomUUID()}`;
  const contactIds: string[] = [];
  const leadIds: string[] = [];
  try {
    const body = {
      name: "Jordan Ellis",
      email: `jordan-${run}@district.test`,
      company: "Lincoln Unified School District",
      role: "district",
      message: "Exploring a readiness pilot.",
      source: "discovery_page",
      idempotencyKey: key,
    };
    const first = await submit(app, "/api/comms/public/demo-request", body);
    assert.equal(first.statusCode, 200, first.body);
    const { reference } = first.json();

    const [receipt] = await db.select().from(contactSubmissions).where(eq(contactSubmissions.idempotencyKey, key));
    assert.ok(receipt);
    contactIds.push(receipt.id);
    assert.equal(receipt.reference, reference);
    assert.ok(receipt.requestFingerprint);

    const leads = await db.select().from(leadSubmissions).where(eq(leadSubmissions.contactSubmissionId, receipt.id));
    assert.equal(leads.length, 1, "exactly one canonical lead");
    const lead = leads[0];
    leadIds.push(lead.id);
    assert.equal(lead.type, "discovery");
    assert.equal(lead.reference, reference);
    assert.equal(lead.requestFingerprint, receipt.requestFingerprint);
    assert.equal(lead.handoffStatus, "pending");
    assert.equal(lead.status, "new");
    assert.equal(lead.email, body.email);
    assert.equal(lead.company, body.company);

    const [handoff] = await db
      .select()
      .from(adaptiveEventOutbox)
      .where(eq(adaptiveEventOutbox.idempotencyKey, leadHandoffIdempotencyKey(lead.id)));
    assert.ok(handoff, "durable handoff event committed with the lead");
    assert.equal(handoff.status, "pending");
    assert.equal(handoff.eventType, LEAD_HANDOFF_EVENT_TYPE);
    assert.equal(handoff.sourceService, LEAD_HANDOFF_SOURCE_SERVICE);
    assert.deepEqual(
      { leadId: handoff.payload.leadId, reference: handoff.payload.reference, leadType: handoff.payload.leadType },
      { leadId: lead.id, reference, leadType: "discovery" },
    );

    // Exact replay with cosmetic noise → same request, duplicate, no new rows.
    const noisy = await submit(app, "/api/comms/public/demo-request", {
      ...body,
      name: "  Jordan   Ellis ",
      email: body.email.toUpperCase(),
    });
    assert.equal(noisy.statusCode, 200, noisy.body);
    assert.deepEqual(noisy.json(), { success: true, reference, duplicate: true });

    // Changed payload under the same key → 409, and nothing else was written.
    const changed = await submit(app, "/api/comms/public/demo-request", { ...body, company: "Another District" });
    assert.equal(changed.statusCode, 409, changed.body);
    assert.deepEqual(changed.json(), { error: "idempotency_conflict", reference, correction: "resubmit_with_new_key" });
    assert.equal((await db.select().from(contactSubmissions).where(eq(contactSubmissions.idempotencyKey, key))).length, 1);
    assert.equal((await db.select().from(leadSubmissions).where(eq(leadSubmissions.email, body.email))).length, 1);
    assert.equal((await db.select().from(leadSubmissions).where(eq(leadSubmissions.company, "Another District"))).length, 0);

    // Partner kind lands as a partner lead.
    const partner = await submit(app, "/api/comms/public/partner-enquiry", {
      name: "Priya Foundation",
      email: `priya-${run}@foundation.test`,
      company: "Bright Futures Foundation",
      role: "foundation",
      source: "partner_enquiry_page",
      idempotencyKey: partnerKey,
    });
    assert.equal(partner.statusCode, 200, partner.body);
    const [partnerReceipt] = await db.select().from(contactSubmissions).where(eq(contactSubmissions.idempotencyKey, partnerKey));
    contactIds.push(partnerReceipt.id);
    const [partnerLead] = await db.select().from(leadSubmissions).where(eq(leadSubmissions.contactSubmissionId, partnerReceipt.id));
    leadIds.push(partnerLead.id);
    assert.equal(partnerLead.type, "partner");
    assert.equal(partnerLead.reference, partner.json().reference);
  } finally {
    if (leadIds.length > 0) {
      await db.delete(adaptiveEventOutbox).where(inArray(adaptiveEventOutbox.idempotencyKey, leadIds.map(leadHandoffIdempotencyKey)));
      await db.delete(leadSubmissions).where(inArray(leadSubmissions.id, leadIds));
    }
    if (contactIds.length > 0) await db.delete(contactSubmissions).where(inArray(contactSubmissions.id, contactIds));
    await app.close();
    await teardown();
  }
});

test("public intake: a changed payload under an existing key is a 409 with the original reference (no db)", async () => {
  const { intakeRequestFingerprint } = await import("@aivo/db");
  const existing = {
    id: "5f0c1b2a-7d8e-4f90-a1b2-c3d4e5f60718",
    reference: "AIVO-5F0C1B2A",
    requestFingerprint: intakeRequestFingerprint({
      type: "partner_enquiry",
      name: "Jordan Ellis",
      email: "jordan-fake@district.test",
      company: "Lincoln Unified School District",
      role: "district",
      message: "the ORIGINAL message",
    }),
  };
  const calls: string[] = [];
  const fakeDb: any = {
    transaction: (fn: (tx: any) => Promise<unknown>) => fn(fakeDb),
    insert: () => ({
      values: async () => {
        calls.push("insert");
        throw Object.assign(new Error("duplicate key value violates unique constraint"), { code: "23505" });
      },
    }),
    select: () => ({
      from: () => ({
        where: () => ({
          limit: async () => {
            calls.push("select");
            return [existing];
          },
        }),
      }),
    }),
  };
  const app = await bootstrap(fakeDb);
  try {
    const res = await submit(app, "/api/comms/public/partner-enquiry", {
      name: "Jordan Ellis",
      email: "jordan-fake@district.test",
      company: "Lincoln Unified School District",
      role: "district",
      message: "an EDITED message",
      source: "partner_enquiry_page",
      idempotencyKey: "fake-1234-abcd",
    });
    assert.equal(res.statusCode, 409, res.body);
    assert.deepEqual(res.json(), { error: "idempotency_conflict", reference: "AIVO-5F0C1B2A", correction: "resubmit_with_new_key" });
    assert.deepEqual(calls, ["insert", "select"]);
  } finally {
    await app.close();
  }
});

test("public intake: a receipt written before fingerprints (request_fingerprint NULL) is compared through its stored payload — edited replay 409, exact replay duplicate (no db)", async () => {
  // Exactly the row shape migrations 0282-0285 left behind: key + reference, no fingerprint.
  const stored = {
    id: "5f0c1b2a-7d8e-4f90-a1b2-c3d4e5f60718",
    reference: "AIVO-5F0C1B2A",
    requestFingerprint: null,
    name: "Jordan Ellis",
    email: "Jordan-Legacy@district.test",
    company: "Lincoln Unified School District",
    role: "district",
    schoolSize: null,
    message: "the ORIGINAL message",
  };
  const fakeDb: any = {
    transaction: (fn: (tx: any) => Promise<unknown>) => fn(fakeDb),
    insert: () => ({
      values: async () => {
        throw Object.assign(new Error("duplicate key value violates unique constraint"), { code: "23505" });
      },
    }),
    select: () => ({ from: () => ({ where: () => ({ limit: async () => [stored] }) }) }),
  };
  const app = await bootstrap(fakeDb);
  try {
    const base = {
      name: "Jordan Ellis",
      email: "jordan-legacy@district.test",
      company: "Lincoln Unified School District",
      role: "district",
      source: "partner_enquiry_page",
      idempotencyKey: "legacy-1234-abcd",
    };
    const edited = await submit(app, "/api/comms/public/partner-enquiry", { ...base, message: "an EDITED message" });
    assert.equal(edited.statusCode, 409, edited.body);
    assert.deepEqual(edited.json(), { error: "idempotency_conflict", reference: "AIVO-5F0C1B2A", correction: "resubmit_with_new_key" });

    const same = await submit(app, "/api/comms/public/partner-enquiry", { ...base, message: "  the ORIGINAL   message " });
    assert.equal(same.statusCode, 200, same.body);
    assert.deepEqual(same.json(), { success: true, reference: "AIVO-5F0C1B2A", duplicate: true });
  } finally {
    await app.close();
  }
});
