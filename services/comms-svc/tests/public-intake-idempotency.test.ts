/**
 * Public intake idempotency (M05): POST /api/comms/public/demo-request and
 * /api/comms/public/partner-enquiry through the REAL route handlers.
 *
 * Against the migrated database (skipped without DATABASE_URL, like the
 * sibling DB-backed suites):
 *   - a submission stores ONE row whose reference is "AIVO-" + the first eight
 *     hex chars of its id, uppercased, and echoes it with duplicate:false;
 *   - the same idempotencyKey replayed with the same payload answers
 *     duplicate:true with the SAME reference, and the table still holds one
 *     row for (type, key); a changed payload under that key is a 409 with the
 *     original reference and a correction path (C12);
 *   - the same key under the other type is a separate lead (the index is per type);
 *   - no key means no dedupe (two rows), and a malformed key is a schema 400.
 * With a fake db that raises the unique-violation code, so the replay branch
 * is proven even where no database is available.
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

/**
 * Since C12 the route commits receipt + canonical lead + handoff outbox row
 * together, so cleanup must remove all three (the lead FK is ON DELETE SET
 * NULL — deleting receipts alone would leave unbound orphan leads and pending
 * handoff rows behind for admin-svc's drain to pick up).
 */
async function deleteIntake(db: any, contactIds: string[]) {
  const { contactSubmissions, leadSubmissions, adaptiveEventOutbox, leadHandoffIdempotencyKey } = await import("@aivo/db");
  const { inArray } = await import("drizzle-orm");
  if (contactIds.length === 0) return;
  const leads: Array<{ id: string }> = await db
    .select({ id: leadSubmissions.id })
    .from(leadSubmissions)
    .where(inArray(leadSubmissions.contactSubmissionId, contactIds));
  const leadIds = leads.map((l) => l.id);
  if (leadIds.length > 0) {
    await db.delete(adaptiveEventOutbox).where(inArray(adaptiveEventOutbox.idempotencyKey, leadIds.map(leadHandoffIdempotencyKey)));
    await db.delete(leadSubmissions).where(inArray(leadSubmissions.id, leadIds));
  }
  await db.delete(contactSubmissions).where(inArray(contactSubmissions.id, contactIds));
}

const lead = (run: string, over: Record<string, unknown> = {}) => ({
  name: "Jordan Ellis",
  email: `jordan-${run}@district.test`,
  company: "Lincoln Unified School District",
  role: "district",
  message: "Exploring a readiness pilot.",
  source: "discovery_page",
  ...over,
});

test("public intake: one row per idempotency key, replay answers the original reference", { skip: SKIP }, async () => {
  const { provisionTestDatabase, contactSubmissions } = await import("@aivo/db");
  const { and, eq, inArray, or } = await import("drizzle-orm");
  const { db, teardown } = await provisionTestDatabase();
  const app = await bootstrap(db);
  const run = crypto.randomUUID().slice(0, 8);
  const key = `${run}-${crypto.randomUUID()}`;
  const keys = [key];
  const noKeyEmail = `nokey-${run}@district.test`;
  try {
    const first = await submit(app, "/api/comms/public/demo-request", lead(run, { idempotencyKey: key }));
    assert.equal(first.statusCode, 200, first.body);
    const a = first.json();
    assert.equal(a.success, true);
    assert.equal(a.duplicate, false);
    assert.match(a.reference, /^AIVO-[0-9A-F]{8}$/);

    // Replay with the same key and the same payload (a retry after a lost
    // response / duplicate click): same reference, duplicate:true, still one row.
    const again = await submit(app, "/api/comms/public/demo-request", lead(run, { idempotencyKey: key }));
    assert.equal(again.statusCode, 200, again.body);
    const b = again.json();
    assert.equal(b.duplicate, true);
    assert.equal(b.reference, a.reference);

    // C12: the same key with a CHANGED payload is refused with the original
    // reference and a correction path — never silently answered as the old
    // submission, never a second lead.
    const changed = await submit(app, "/api/comms/public/demo-request", lead(run, { idempotencyKey: key, message: "edited after a lost response" }));
    assert.equal(changed.statusCode, 409, changed.body);
    assert.deepEqual(changed.json(), {
      error: "idempotency_conflict",
      reference: a.reference,
      correction: "resubmit_with_new_key",
    });

    const rows = await db
      .select()
      .from(contactSubmissions)
      .where(and(eq(contactSubmissions.type, "demo_request"), eq(contactSubmissions.idempotencyKey, key)));
    assert.equal(rows.length, 1);
    assert.equal(rows[0].reference, a.reference);
    assert.equal(rows[0].reference, `AIVO-${rows[0].id.slice(0, 8).toUpperCase()}`);
    assert.equal(rows[0].message, "Exploring a readiness pilot."); // the original wins
    assert.equal(rows[0].source, "discovery_page");

    // The same key under the other type is a separate lead — the index is per type.
    const partner = await submit(app, "/api/comms/public/partner-enquiry", lead(run, { idempotencyKey: key, role: "foundation", source: "partner_enquiry_page" }));
    assert.equal(partner.statusCode, 200, partner.body);
    const c = partner.json();
    assert.equal(c.duplicate, false);
    assert.notEqual(c.reference, a.reference);
    const partnerRows = await db
      .select({ type: contactSubmissions.type, role: contactSubmissions.role })
      .from(contactSubmissions)
      .where(and(eq(contactSubmissions.type, "partner_enquiry"), eq(contactSubmissions.idempotencyKey, key)));
    assert.deepEqual(partnerRows, [{ type: "partner_enquiry", role: "foundation" }]);

    // No key: no dedupe, two rows.
    const email = noKeyEmail;
    for (let i = 0; i < 2; i++) {
      const res = await submit(app, "/api/comms/public/demo-request", lead(run, { email }));
      assert.equal(res.statusCode, 200, res.body);
      assert.equal(res.json().duplicate, false);
    }
    const noKey = await db.select({ id: contactSubmissions.id }).from(contactSubmissions).where(eq(contactSubmissions.email, email));
    assert.equal(noKey.length, 2);

    // A malformed key never reaches the table.
    const bad = await submit(app, "/api/comms/public/demo-request", lead(run, { idempotencyKey: "nope!" }));
    assert.equal(bad.statusCode, 400);
  } finally {
    const mine: Array<{ id: string }> = await db
      .select({ id: contactSubmissions.id })
      .from(contactSubmissions)
      .where(or(inArray(contactSubmissions.idempotencyKey, keys), eq(contactSubmissions.email, noKeyEmail)));
    await deleteIntake(db, mine.map((r) => r.id));
    await app.close();
    await teardown();
  }
});

test("public intake: a unique violation on insert is answered from the existing row, never a 500", async () => {
  // The existing receipt as the database holds it: a row written before
  // fingerprints were persisted (request_fingerprint NULL) — its stored
  // columns are the payload the replay is compared against.
  const existing = {
    id: "5f0c1b2a-7d8e-4f90-a1b2-c3d4e5f60718",
    reference: "AIVO-5F0C1B2A",
    requestFingerprint: null,
    ...lead("fake"),
    schoolSize: null,
  };
  const calls: string[] = [];
  const fakeDb: any = {
    // C12: the intake writes receipt + lead + handoff in one transaction; the
    // fake's transaction hands the same stub back so the FIRST insert (the
    // receipt) still raises the unique violation the replay branch answers.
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
    const res = await submit(app, "/api/comms/public/partner-enquiry", lead("fake", { idempotencyKey: "fake-1234-abcd" }));
    assert.equal(res.statusCode, 200, res.body);
    assert.deepEqual(res.json(), { success: true, reference: existing.reference, duplicate: true });
    assert.deepEqual(calls, ["insert", "select"]);
  } finally {
    await app.close();
  }
});

test("public intake: without an idempotency key a unique violation is still a plain failure", async () => {
  const fakeDb: any = {
    transaction: (fn: (tx: any) => Promise<unknown>) => fn(fakeDb),
    insert: () => ({
      values: async () => {
        throw Object.assign(new Error("boom"), { code: "23505" });
      },
    }),
    select: () => {
      throw new Error("select must not run without a key");
    },
  };
  const app = await bootstrap(fakeDb);
  try {
    const res = await submit(app, "/api/comms/public/demo-request", lead("fake"));
    assert.equal(res.statusCode, 500);
    assert.equal(res.json().error, "Failed to submit request");
  } finally {
    await app.close();
  }
});
