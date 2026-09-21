/**
 * C12 verification probes — the public intake as the sales authority under
 * the conditions the audit named: duplicate clicks that race, edits after an
 * ambiguous failure, and receipts written BEFORE request fingerprints existed.
 *
 * Against the migrated database (skipped without DATABASE_URL):
 *   - N concurrent submissions under one key land exactly ONE receipt, ONE
 *     canonical lead and ONE handoff row; every loser answers the winner's
 *     reference as duplicate (23505 blocks on the winner's commit, so the
 *     check-then-act is decided by the unique index, not by a read);
 *   - concurrent submissions under one key with MIXED payloads: one wins, the
 *     same-payload losers are duplicates, the changed-payload losers are 409s
 *     with the winner's reference — still one lead, carrying the winner's data;
 *   - a receipt written between migrations 0282 and 0286 (idempotency key, no
 *     fingerprint) still answers a same-payload replay with its original
 *     reference, and — after the post-deploy backfill — refuses a CHANGED
 *     payload under its key: the stored columns ARE the payload, so "cannot be
 *     compared" is not true for historical rows either.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";

const url = process.env.DATABASE_URL;
const SKIP = !url;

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

const DEMO = "/api/comms/public/demo-request";

async function cleanup(db: any, contactIds: string[]) {
  const { contactSubmissions, leadSubmissions, adaptiveEventOutbox, leadHandoffIdempotencyKey } = await import("@aivo/db");
  const { inArray } = await import("drizzle-orm");
  if (contactIds.length === 0) return;
  const leads = await db
    .select({ id: leadSubmissions.id })
    .from(leadSubmissions)
    .where(inArray(leadSubmissions.contactSubmissionId, contactIds));
  const leadIds = leads.map((l: { id: string }) => l.id);
  if (leadIds.length > 0) {
    await db.delete(adaptiveEventOutbox).where(inArray(adaptiveEventOutbox.idempotencyKey, leadIds.map(leadHandoffIdempotencyKey)));
    await db.delete(leadSubmissions).where(inArray(leadSubmissions.id, leadIds));
  }
  await db.delete(contactSubmissions).where(inArray(contactSubmissions.id, contactIds));
}

test("C12 probe: concurrent same-key submissions land exactly one receipt, one lead, one handoff", { skip: SKIP }, async () => {
  const { createDb, closeDb, contactSubmissions, leadSubmissions, adaptiveEventOutbox, leadHandoffIdempotencyKey } = await import("@aivo/db");
  const { eq } = await import("drizzle-orm");
  const db = createDb(url!);
  const app = await bootstrap(db);
  const run = crypto.randomUUID().slice(0, 8);
  const key = `${run}-${crypto.randomUUID()}`;
  const contactIds: string[] = [];
  try {
    const body = {
      name: "Race Visitor",
      email: `race-${run}@district.test`,
      company: "Concurrent Unified",
      role: "district",
      message: "Six clicks, one request.",
      source: "discovery_page",
      idempotencyKey: key,
    };
    const results = await Promise.all(Array.from({ length: 6 }, () => submit(app, DEMO, body)));
    const jsons = results.map((r: any) => ({ status: r.statusCode, ...r.json() }));
    for (const j of jsons) assert.equal(j.status, 200, JSON.stringify(j));
    assert.equal(jsons.filter((j) => j.duplicate === false).length, 1, `exactly one winner: ${JSON.stringify(jsons)}`);
    assert.equal(new Set(jsons.map((j) => j.reference)).size, 1, "every answer carries the same reference");

    const receipts = await db.select().from(contactSubmissions).where(eq(contactSubmissions.idempotencyKey, key));
    assert.equal(receipts.length, 1, "one receipt");
    contactIds.push(receipts[0].id);
    const leads = await db.select().from(leadSubmissions).where(eq(leadSubmissions.contactSubmissionId, receipts[0].id));
    assert.equal(leads.length, 1, "one canonical lead");
    const handoffs = await db
      .select()
      .from(adaptiveEventOutbox)
      .where(eq(adaptiveEventOutbox.idempotencyKey, leadHandoffIdempotencyKey(leads[0].id)));
    assert.equal(handoffs.length, 1, "one handoff row");
  } finally {
    await cleanup(db, contactIds);
    await app.close();
    await closeDb(db);
  }
});

test("C12 probe: concurrent same-key submissions with mixed payloads — one wins, same-payload = duplicate, changed = 409, still one lead", { skip: SKIP }, async () => {
  const { createDb, closeDb, contactSubmissions, leadSubmissions } = await import("@aivo/db");
  const { eq } = await import("drizzle-orm");
  const db = createDb(url!);
  const app = await bootstrap(db);
  const run = crypto.randomUUID().slice(0, 8);
  const key = `${run}-${crypto.randomUUID()}`;
  const contactIds: string[] = [];
  try {
    const base = {
      name: "Edit Visitor",
      email: `edit-${run}@district.test`,
      company: "Mixed Unified",
      role: "district",
      source: "discovery_page",
      idempotencyKey: key,
    };
    const A = { ...base, message: "scope A" };
    const B = { ...base, message: "scope B" };
    const sent = [A, B, A, B, A, B];
    const results = await Promise.all(sent.map((p) => submit(app, DEMO, p)));
    const answers = results.map((r: any, i: number) => ({ payload: sent[i]!.message, status: r.statusCode, ...r.json() }));
    const winners = answers.filter((a) => a.status === 200 && a.duplicate === false);
    assert.equal(winners.length, 1, `exactly one winner: ${JSON.stringify(answers)}`);
    const winner = winners[0]!;
    for (const a of answers) {
      if (a === winner) continue;
      if (a.payload === winner.payload) {
        assert.equal(a.status, 200, JSON.stringify(a));
        assert.equal(a.duplicate, true, JSON.stringify(a));
        assert.equal(a.reference, winner.reference);
      } else {
        assert.equal(a.status, 409, JSON.stringify(a));
        assert.equal(a.error, "idempotency_conflict");
        assert.equal(a.reference, winner.reference, "the 409 names the ORIGINAL reference");
        assert.equal(a.correction, "resubmit_with_new_key");
      }
    }
    const receipts = await db.select().from(contactSubmissions).where(eq(contactSubmissions.idempotencyKey, key));
    assert.equal(receipts.length, 1);
    contactIds.push(receipts[0].id);
    assert.equal(receipts[0].message, winner.payload, "the receipt holds the winner's payload");
    const leads = await db.select().from(leadSubmissions).where(eq(leadSubmissions.contactSubmissionId, receipts[0].id));
    assert.equal(leads.length, 1, "one lead");
    assert.equal(leads[0].message, winner.payload, "the queue holds the winner's payload, never a silent mix");
  } finally {
    await cleanup(db, contactIds);
    await app.close();
    await closeDb(db);
  }
});

test("C12 probe: a pre-fingerprint (legacy) receipt answers a same-payload replay with its reference", { skip: SKIP }, async () => {
  const { createDb, closeDb, contactSubmissions } = await import("@aivo/db");
  const db = createDb(url!);
  const app = await bootstrap(db);
  const run = crypto.randomUUID().slice(0, 8);
  const key = `${run}-${crypto.randomUUID()}`;
  const id = crypto.randomUUID();
  const reference = `AIVO-${id.slice(0, 8).toUpperCase()}`;
  const contactIds = [id];
  try {
    // Exactly how rows were written between 0282 and 0286: key + reference, no fingerprint, no lead.
    await db.insert(contactSubmissions).values({
      id,
      type: "demo_request",
      name: "Legacy Visitor",
      email: `legacy-same-${run}@district.test`,
      company: "Old District",
      role: "district",
      message: "original scope",
      source: "discovery_page",
      idempotencyKey: key,
      reference,
    });
    const same = await submit(app, DEMO, {
      name: "Legacy Visitor",
      email: `legacy-same-${run}@district.test`,
      company: "Old District",
      role: "district",
      message: "original scope",
      source: "discovery_page",
      idempotencyKey: key,
    });
    assert.equal(same.statusCode, 200, same.body);
    assert.deepEqual(same.json(), { success: true, reference, duplicate: true });
  } finally {
    await cleanup(db, contactIds);
    await app.close();
    await closeDb(db);
  }
});

test("C12 probe: after the post-deploy backfill, a legacy receipt refuses a CHANGED payload under its key (409, original reference)", { skip: SKIP }, async () => {
  const { createDb, closeDb, contactSubmissions, leadSubmissions, backfillIntakeLeads } = await import("@aivo/db");
  const { eq } = await import("drizzle-orm");
  const db = createDb(url!);
  const app = await bootstrap(db);
  const run = crypto.randomUUID().slice(0, 8);
  const key = `${run}-${crypto.randomUUID()}`;
  const id = crypto.randomUUID();
  const reference = `AIVO-${id.slice(0, 8).toUpperCase()}`;
  const contactIds = [id];
  try {
    await db.insert(contactSubmissions).values({
      id,
      type: "demo_request",
      name: "Legacy Visitor",
      email: `legacy-changed-${run}@district.test`,
      company: "Old District",
      role: "district",
      message: "original scope",
      source: "discovery_page",
      idempotencyKey: key,
      reference,
    });
    // Deploy runbook: run the idempotent backfill once after the migration.
    await backfillIntakeLeads(db, { batchSize: 50 });
    const [mapped] = await db.select().from(leadSubmissions).where(eq(leadSubmissions.contactSubmissionId, id));
    assert.ok(mapped, "the legacy receipt maps to one lead");
    assert.equal(mapped.message, "original scope");

    // The visitor edits after an ambiguous failure and retries with the SAME key.
    const changed = await submit(app, DEMO, {
      name: "Legacy Visitor",
      email: `legacy-changed-${run}@district.test`,
      company: "Old District",
      role: "district",
      message: "EDITED scope",
      source: "discovery_page",
      idempotencyKey: key,
    });
    assert.equal(
      changed.statusCode,
      409,
      `a changed payload under a legacy key must be refused, not answered with the old submission: ${changed.statusCode} ${changed.body}`,
    );
    assert.deepEqual(changed.json(), { error: "idempotency_conflict", reference, correction: "resubmit_with_new_key" });
    // And the queue still holds the original, unedited request.
    const [after] = await db.select().from(leadSubmissions).where(eq(leadSubmissions.contactSubmissionId, id));
    assert.equal(after.message, "original scope");
  } finally {
    await cleanup(db, contactIds);
    await app.close();
    await closeDb(db);
  }
});
