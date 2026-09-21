/**
 * C12 fix round 1 — the operator's handoff retry decided against the durable
 * state it flips, in ONE transaction:
 *
 *   - a row a worker holds RIGHT NOW (outbox `delivering`, visibility lease
 *     unexpired) is NOT flipped: 409 in_flight, nothing changes, so the next
 *     drain cannot claim it while the first CRM POST is still out;
 *   - once the lease has expired the row is provably abandoned and the retry
 *     requeues it (200, outbox pending, lead pending);
 *   - a handoff whose OUTBOX ROW is queued (pending) or final (delivered
 *     row + delivered lead) is refused inside the same transaction
 *     (409 already_pending / already_delivered) — no state change; the row,
 *     not the lead's mirror column, is what decides (fix round 2);
 *   - a lead without any outbox row (backfill without --handoff) gets one
 *     enqueued.
 *
 * Runs the REAL mounted route behind the platform guard against the migrated
 * database (skipped without DATABASE_URL).
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import Fastify from "fastify";
import { eq, inArray } from "drizzle-orm";
import { signJWT } from "@aivo/security";
import {
  adaptiveEventOutbox,
  adminAuditLog,
  closeDb,
  contactSubmissions,
  createDb,
  leadHandoffIdempotencyKey,
  leadSubmissions,
  recordIntakeLead,
  requeueLeadHandoff,
} from "@aivo/db";
import { requirePlatformActor } from "../src/lib/namespace-guards.js";
import { registerLeadRoutes } from "../src/routes/leads.js";

const url = process.env.DATABASE_URL;
const SKIP = !url;
const SALES_SUB = "c1200000-0000-4000-8000-00000000ab11";

test("C12 handoff retry: in-flight claim untouched (409), expired lease requeued, pending/delivered refused in-tx", { skip: SKIP }, async () => {
  const db = createDb(url!);
  const sales = Fastify({ logger: false });
  await sales.register(async (platform) => {
    platform.addHook("preHandler", requirePlatformActor);
    registerLeadRoutes(platform, db);
  });
  await sales.ready();
  const run = crypto.randomUUID().slice(0, 8);
  const auth = { authorization: `Bearer ${await signJWT({ sub: SALES_SUB, role: "SALES", email: "sales@aivo.dev" } as never)}` };
  const leadIds: string[] = [];
  const contactIds: string[] = [];
  const retry = (id: string) => sales.inject({ method: "POST", url: `/api/admin-svc/leads/${id}/handoff/retry`, headers: auth });
  const outbox = async (leadId: string) =>
    (await db.select().from(adaptiveEventOutbox).where(eq(adaptiveEventOutbox.idempotencyKey, leadHandoffIdempotencyKey(leadId))))[0];
  const lead = async (id: string) => (await db.select().from(leadSubmissions).where(eq(leadSubmissions.id, id)))[0]!;
  try {
    const r = await recordIntakeLead(db, {
      type: "demo_request",
      name: "Inflight Visitor",
      email: `requeue-${run}@district.test`,
      company: "Lease District",
      role: "district",
      idempotencyKey: `${run}-${crypto.randomUUID()}`,
    });
    assert.equal(r.outcome, "created");
    const leadId = r.leadId;
    leadIds.push(leadId);
    contactIds.push(r.contactSubmissionId);
    const key = leadHandoffIdempotencyKey(leadId);
    const auditCount = async () =>
      (await db.select({ id: adminAuditLog.id }).from(adminAuditLog).where(eq(adminAuditLog.resourceId, leadId))).length;

    // Freshly recorded: the outbox row is queued → refused, nothing flips.
    let res = await retry(leadId);
    assert.equal(res.statusCode, 409, res.body);
    assert.equal(res.json().error, "already_pending");
    assert.equal(res.json().outboxStatus, "pending");

    // Attempt 1 failed; a worker has just claimed the row again: delivering, lease 5 min ahead.
    await db.update(leadSubmissions).set({ handoffStatus: "failed", handoffAttempts: 1, handoffLastError: "crm responded 503" }).where(eq(leadSubmissions.id, leadId));
    const leaseEnd = new Date(Date.now() + 5 * 60_000);
    await db.update(adaptiveEventOutbox).set({ status: "delivering", attempts: 1, nextAttemptAt: leaseEnd }).where(eq(adaptiveEventOutbox.idempotencyKey, key));
    const auditBefore = await auditCount();

    res = await retry(leadId);
    assert.equal(res.statusCode, 409, res.body);
    const body = res.json() as { error: string; handoffStatus: string; leaseExpiresAt: string };
    assert.equal(body.error, "in_flight");
    assert.equal(body.handoffStatus, "failed");
    assert.equal(Math.abs(new Date(body.leaseExpiresAt).getTime() - leaseEnd.getTime()) < 1000, true, "answers the lease expiry");
    let ob = await outbox(leadId);
    assert.equal(ob!.status, "delivering", "the live claim is untouched");
    assert.equal(Math.abs(ob!.nextAttemptAt.getTime() - leaseEnd.getTime()) < 1000, true, "the lease is untouched");
    assert.equal((await lead(leadId)).handoffStatus, "failed", "the lead's state is untouched");
    assert.equal((await lead(leadId)).handoffLastError, "crm responded 503");
    assert.equal(await auditCount(), auditBefore, "a refused retry writes no audit row");

    // Same decision through the helper directly.
    const direct = await requeueLeadHandoff(db, leadId);
    assert.equal(direct.result, "in_flight");

    // The lease expires (worker died mid-flight): now the row is provably abandoned and may be requeued.
    await db.update(adaptiveEventOutbox).set({ nextAttemptAt: new Date(Date.now() - 1000) }).where(eq(adaptiveEventOutbox.idempotencyKey, key));
    res = await retry(leadId);
    assert.equal(res.statusCode, 200, res.body);
    assert.deepEqual(res.json(), { success: true, id: leadId, handoffStatus: "pending", outbox: "requeued" });
    ob = await outbox(leadId);
    assert.equal(ob!.status, "pending");
    assert.equal(ob!.lastError, null);
    assert.equal(ob!.attempts, 1, "attempts are not reset (one more try per click)");
    assert.equal((await lead(leadId)).handoffStatus, "pending");
    assert.equal((await lead(leadId)).handoffLastError, null);
    assert.equal(await auditCount(), auditBefore + 1, "a real requeue is audited");

    // Delivered: refused inside the transaction, nothing flips.
    await db.update(leadSubmissions).set({ handoffStatus: "delivered", handoffDeliveredAt: new Date() }).where(eq(leadSubmissions.id, leadId));
    await db.update(adaptiveEventOutbox).set({ status: "delivered" }).where(eq(adaptiveEventOutbox.idempotencyKey, key));
    res = await retry(leadId);
    assert.equal(res.statusCode, 409, res.body);
    assert.equal(res.json().error, "already_delivered");
    assert.equal(res.json().outboxStatus, "delivered");
    assert.equal((await outbox(leadId))!.status, "delivered");

    // A lead that never had a handoff row (backfill without --handoff) gets one enqueued.
    const [orphan] = await db
      .insert(leadSubmissions)
      .values({ type: "partner", name: "Backfilled", email: `requeue-bf-${run}@district.test`, source: "website", handoffStatus: "not_requested" })
      .returning({ id: leadSubmissions.id });
    leadIds.push(orphan!.id);
    res = await retry(orphan!.id);
    assert.equal(res.statusCode, 200, res.body);
    assert.equal(res.json().outbox, "enqueued");
    assert.equal((await outbox(orphan!.id))!.status, "pending");
    assert.equal((await lead(orphan!.id)).handoffStatus, "pending");

    // Unknown lead → 404.
    assert.equal((await retry(crypto.randomUUID())).statusCode, 404);
  } finally {
    if (leadIds.length > 0) {
      await db.delete(adaptiveEventOutbox).where(inArray(adaptiveEventOutbox.idempotencyKey, leadIds.map(leadHandoffIdempotencyKey)));
      // admin_audit_log is append-only (hash-chained); its rows stay, as in the journey test.
      await db.delete(leadSubmissions).where(inArray(leadSubmissions.id, leadIds));
    }
    if (contactIds.length > 0) await db.delete(contactSubmissions).where(inArray(contactSubmissions.id, contactIds));
    await sales.close();
    await closeDb(db);
  }
});
