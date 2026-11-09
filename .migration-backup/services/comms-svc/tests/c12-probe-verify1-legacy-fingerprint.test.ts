/**
 * C12 verification probe (round 1) — the LIVE replay check against a
 * receipt written before request fingerprints existed, WITHOUT the
 * post-deploy backfill having run (fix round 1 claims the live path no
 * longer depends on it):
 *
 *   - a legacy receipt (idempotency key, no fingerprint, no lead) refuses an
 *     EDITED payload under its key with 409 + its original reference, through
 *     the real route and the real database;
 *   - the legacy row stores `company: null` / `message: null` for fields the
 *     form left empty; a replay that sends "" / omits them is the SAME
 *     request (duplicate), so the derived fingerprint and the live one
 *     normalize alike;
 *   - neither replay writes anything: still no lead for the legacy receipt
 *     (the backfill is the only thing that maps it) and still one receipt.
 *
 * Skipped without DATABASE_URL.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";

const url = process.env.DATABASE_URL;
const SKIP = !url;

test("C12 probe: legacy receipt WITHOUT backfill — edited replay 409, null-vs-empty replay duplicate, nothing written", { skip: SKIP }, async () => {
  const { createDb, closeDb, contactSubmissions, leadSubmissions } = await import("@aivo/db");
  const { eq } = await import("drizzle-orm");
  const Fastify = (await import("fastify")).default;
  const { registerNotificationRoutes } = await import("../src/routes/notifications.js");
  const db = createDb(url!);
  const app = Fastify({ logger: false });
  registerNotificationRoutes(app, db);
  await app.ready();
  const run = crypto.randomUUID().slice(0, 8);
  const key = `${run}-${crypto.randomUUID()}`;
  const id = crypto.randomUUID();
  const reference = `AIVO-${id.slice(0, 8).toUpperCase()}`;
  const email = `legacy-nobf-${run}@district.test`;
  try {
    // Exactly how the 0282-era route stored an intake with the optional fields left empty.
    await db.insert(contactSubmissions).values({
      id,
      type: "partner_enquiry",
      name: "Legacy   Partner",
      email: email.toUpperCase(),
      company: null,
      role: "foundation",
      schoolSize: null,
      message: null,
      source: "partner_enquiry_page",
      idempotencyKey: key,
      reference,
    });
    const submit = (payload: Record<string, unknown>) => app.inject({ method: "POST", url: "/api/comms/public/partner-enquiry", payload });

    const edited = await submit({ name: "Legacy Partner", email, company: "Now With A Company", role: "foundation", source: "partner_enquiry_page", idempotencyKey: key });
    assert.equal(edited.statusCode, 409, `edited replay under a legacy key must be refused: ${edited.statusCode} ${edited.body}`);
    assert.deepEqual(edited.json(), { error: "idempotency_conflict", reference, correction: "resubmit_with_new_key" });

    const same = await submit({ name: " Legacy Partner ", email, company: "", role: "foundation", message: "", source: "discovery_page", idempotencyKey: key });
    assert.equal(same.statusCode, 200, same.body);
    assert.deepEqual(same.json(), { success: true, reference, duplicate: true });

    assert.equal((await db.select().from(contactSubmissions).where(eq(contactSubmissions.idempotencyKey, key))).length, 1, "still one receipt");
    assert.equal((await db.select().from(leadSubmissions).where(eq(leadSubmissions.contactSubmissionId, id))).length, 0, "a replay never mints the legacy lead — only the backfill does");
    assert.equal((await db.select().from(leadSubmissions).where(eq(leadSubmissions.email, email))).length, 0);
  } finally {
    await db.delete(leadSubmissions).where(eq(leadSubmissions.contactSubmissionId, id));
    await db.delete(contactSubmissions).where(eq(contactSubmissions.id, id));
    await app.close();
    await closeDb(db);
  }
});
