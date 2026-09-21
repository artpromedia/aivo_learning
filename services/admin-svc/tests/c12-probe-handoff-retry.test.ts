/**
 * C12 verification probe — the operator's handoff retry against a row a
 * worker is holding RIGHT NOW.
 *
 * The outbox claims a row with a visibility lease (status "delivering",
 * next_attempt_at = lease expiry). An operator who clicks "retry" while the
 * lead still reads `failed` from the previous attempt must not be able to
 * flip that live claim back to `pending`: the next drain would claim it again
 * and a second CRM POST would leave concurrently with the first. The route
 * must either refuse (409) or leave the claim untouched.
 *
 * Skipped without DATABASE_URL.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import Fastify from "fastify";
import { eq, inArray } from "drizzle-orm";
import { signJWT } from "@aivo/security";
import {
  adaptiveEventOutbox,
  closeDb,
  contactSubmissions,
  createDb,
  leadHandoffIdempotencyKey,
  leadSubmissions,
  recordIntakeLead,
} from "@aivo/db";
import { requirePlatformActor } from "../src/lib/namespace-guards.js";
import { registerLeadRoutes } from "../src/routes/leads.js";

const url = process.env.DATABASE_URL;
const SKIP = !url;

test("C12 probe: handoff retry does not flip a claim a worker currently holds (delivering, lease unexpired)", { skip: SKIP }, async () => {
  const db = createDb(url!);
  const sales = Fastify({ logger: false });
  await sales.register(async (platform) => {
    platform.addHook("preHandler", requirePlatformActor);
    registerLeadRoutes(platform, db);
  });
  await sales.ready();
  const run = crypto.randomUUID().slice(0, 8);
  const auth = {
    authorization: `Bearer ${await signJWT({ sub: "c1200000-0000-4000-8000-00000000ab01", role: "SALES", email: "sales@aivo.dev" } as never)}`,
  };
  let leadId: string | undefined;
  let contactId: string | undefined;
  try {
    const r = await recordIntakeLead(db, {
      type: "demo_request",
      name: "Inflight Visitor",
      email: `inflight-${run}@district.test`,
      company: "Lease District",
      role: "district",
      idempotencyKey: `${run}-${crypto.randomUUID()}`,
    });
    assert.equal(r.outcome, "created");
    leadId = r.leadId;
    contactId = r.contactSubmissionId;
    const key = leadHandoffIdempotencyKey(leadId);

    // A previous attempt failed (lead reads `failed`), and a worker has just
    // claimed the row for the next attempt: delivering, lease 5 minutes ahead.
    await db.update(leadSubmissions).set({ handoffStatus: "failed", handoffAttempts: 1 }).where(eq(leadSubmissions.id, leadId));
    await db
      .update(adaptiveEventOutbox)
      .set({ status: "delivering", attempts: 1, nextAttemptAt: new Date(Date.now() + 5 * 60_000) })
      .where(eq(adaptiveEventOutbox.idempotencyKey, key));

    const res = await sales.inject({ method: "POST", url: `/api/admin-svc/leads/${leadId}/handoff/retry`, headers: auth });
    const [ob] = await db.select().from(adaptiveEventOutbox).where(eq(adaptiveEventOutbox.idempotencyKey, key));
    assert.ok(
      res.statusCode === 409 || ob!.status === "delivering",
      `retry answered ${res.statusCode} ${res.body} and left the live claim as "${ob!.status}" — a second drain would now double-send`,
    );
  } finally {
    if (leadId) {
      await db.delete(adaptiveEventOutbox).where(eq(adaptiveEventOutbox.idempotencyKey, leadHandoffIdempotencyKey(leadId)));
      await db.delete(leadSubmissions).where(inArray(leadSubmissions.id, [leadId]));
    }
    if (contactId) await db.delete(contactSubmissions).where(eq(contactSubmissions.id, contactId));
    await sales.close();
    await closeDb(db);
  }
});
