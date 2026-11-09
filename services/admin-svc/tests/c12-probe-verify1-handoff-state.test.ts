/**
 * C12 verification probes (round 1) — the operator's handoff retry against
 * the durable state under real lock contention, and the one state the lead
 * row cannot describe on its own.
 *
 *   1. A drain's CLAIM transaction is still open (outbox row locked FOR
 *      UPDATE, about to become `delivering` with a lease) when the operator
 *      clicks retry: the retry must wait for that lock and then answer
 *      409 in_flight — never decide on a pre-claim snapshot and flip the row
 *      behind the worker's back.
 *   2. Two operators click retry at the same instant on a `failed` lead:
 *      exactly one requeue happens (one 200, one 409 already_pending), one
 *      audit row.
 *   3. A poisoned handoff — the outbox row is `dead_letter` while the lead
 *      still reads `pending`. Reachable through an ordinary rollout: a NEW
 *      comms-svc writes lead.handoff.requested rows while the OLD admin-svc
 *      still drains them, and its deliverer dead-letters an unknown event
 *      type at once (retryable: false) without touching the lead. The same
 *      state follows a handler that throws on every attempt. The operator
 *      must still be able to reach it — either the retry route requeues it,
 *      or the dead-letter view lists it. (Documents the gap if neither holds.)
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
  drainAdaptiveOutboxOnce,
  leadHandoffIdempotencyKey,
  leadSubmissions,
  recordIntakeLead,
  type OutboxDeliveryResult,
  type OutboxDeliveryRow,
} from "@aivo/db";
import { requirePlatformActor } from "../src/lib/namespace-guards.js";
import { registerLeadRoutes } from "../src/routes/leads.js";
import { ADMIN_SVC_SOURCE, createAdminOutboxDeliver } from "../src/lib/operations.js";

const url = process.env.DATABASE_URL;
const SKIP = !url;
const SALES_SUB = "c1200000-0000-4000-8000-00000000ab21";

async function boot(db: unknown) {
  const sales = Fastify({ logger: false });
  await sales.register(async (platform) => {
    platform.addHook("preHandler", requirePlatformActor);
    registerLeadRoutes(platform, db);
  });
  await sales.ready();
  const auth = { authorization: `Bearer ${await signJWT({ sub: SALES_SUB, role: "SALES", email: "sales@aivo.dev" } as never)}` };
  return { sales, auth };
}

test("C12 probe: retry during an OPEN drain claim waits for the lock and then answers in_flight", { skip: SKIP }, async () => {
  const db = createDb(url!);
  const { sales, auth } = await boot(db);
  const run = crypto.randomUUID().slice(0, 8);
  const leadIds: string[] = [];
  const contactIds: string[] = [];
  try {
    const r = await recordIntakeLead(db, {
      type: "demo_request",
      name: "Lock Visitor",
      email: `lock-${run}@district.test`,
      company: "Claim District",
      role: "district",
      idempotencyKey: `${run}-${crypto.randomUUID()}`,
    });
    assert.equal(r.outcome, "created");
    leadIds.push(r.leadId);
    contactIds.push(r.contactSubmissionId);
    const key = leadHandoffIdempotencyKey(r.leadId);
    // Attempt 1 failed; the row is due again.
    await db.update(leadSubmissions).set({ handoffStatus: "failed", handoffAttempts: 1, handoffLastError: "crm responded 503" }).where(eq(leadSubmissions.id, r.leadId));
    await db.update(adaptiveEventOutbox).set({ status: "failed", attempts: 1, nextAttemptAt: new Date(Date.now() - 1000) }).where(eq(adaptiveEventOutbox.idempotencyKey, key));

    // A drain claims the row exactly as drainAdaptiveOutboxOnce does — and the claim tx stays OPEN.
    let releaseClaim!: () => void;
    const claimHeld = new Promise<void>((resolve) => (releaseClaim = resolve));
    let claimed!: () => void;
    const claimReady = new Promise<void>((resolve) => (claimed = resolve));
    const leaseEnd = new Date(Date.now() + 5 * 60_000);
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const claimTx = (db as any).transaction(async (tx: any) => {
      const rows = await tx
        .select({ id: adaptiveEventOutbox.id })
        .from(adaptiveEventOutbox)
        .where(eq(adaptiveEventOutbox.idempotencyKey, key))
        .for("update", { skipLocked: true });
      assert.equal(rows.length, 1, "the drain claims the due row");
      await tx.update(adaptiveEventOutbox).set({ status: "delivering", nextAttemptAt: leaseEnd }).where(eq(adaptiveEventOutbox.id, rows[0].id));
      claimed();
      await claimHeld;
    });
    await claimReady;

    const retryP = sales.inject({ method: "POST", url: `/api/admin-svc/leads/${r.leadId}/handoff/retry`, headers: auth });
    const first = await Promise.race([
      retryP.then(() => "retry-answered" as const),
      new Promise<"still-waiting">((resolve) => setTimeout(() => resolve("still-waiting"), 700)),
    ]);
    assert.equal(first, "still-waiting", "the retry waits on the row lock instead of deciding on a pre-claim read");
    releaseClaim();
    await claimTx;
    const res = await retryP;
    assert.equal(res.statusCode, 409, res.body);
    assert.equal(res.json().error, "in_flight");
    const [ob] = await db.select().from(adaptiveEventOutbox).where(eq(adaptiveEventOutbox.idempotencyKey, key));
    assert.equal(ob!.status, "delivering", "the worker's claim survives the operator's click");
    assert.equal((await db.select().from(leadSubmissions).where(eq(leadSubmissions.id, r.leadId)))[0]!.handoffStatus, "failed");
  } finally {
    if (leadIds.length > 0) {
      await db.delete(adaptiveEventOutbox).where(inArray(adaptiveEventOutbox.idempotencyKey, leadIds.map(leadHandoffIdempotencyKey)));
      await db.delete(leadSubmissions).where(inArray(leadSubmissions.id, leadIds));
    }
    if (contactIds.length > 0) await db.delete(contactSubmissions).where(inArray(contactSubmissions.id, contactIds));
    await sales.close();
    await closeDb(db);
  }
});

test("C12 probe: two simultaneous operator retries on a failed lead → exactly one requeue, one audit row", { skip: SKIP }, async () => {
  const db = createDb(url!);
  const { sales, auth } = await boot(db);
  const run = crypto.randomUUID().slice(0, 8);
  const leadIds: string[] = [];
  const contactIds: string[] = [];
  try {
    const r = await recordIntakeLead(db, {
      type: "partner_enquiry",
      name: "Twin Click",
      email: `twin-${run}@partner.test`,
      company: "Double Co",
      role: "partner",
      idempotencyKey: `${run}-${crypto.randomUUID()}`,
    });
    assert.equal(r.outcome, "created");
    leadIds.push(r.leadId);
    contactIds.push(r.contactSubmissionId);
    const key = leadHandoffIdempotencyKey(r.leadId);
    await db.update(leadSubmissions).set({ handoffStatus: "dead_letter", handoffAttempts: 8 }).where(eq(leadSubmissions.id, r.leadId));
    await db.update(adaptiveEventOutbox).set({ status: "dead_letter", attempts: 8 }).where(eq(adaptiveEventOutbox.idempotencyKey, key));
    const auditBefore = (await db.select({ id: adminAuditLog.id }).from(adminAuditLog).where(eq(adminAuditLog.resourceId, r.leadId))).length;

    const answers = await Promise.all(
      Array.from({ length: 4 }, () => sales.inject({ method: "POST", url: `/api/admin-svc/leads/${r.leadId}/handoff/retry`, headers: auth })),
    );
    const codes = answers.map((a) => a.statusCode).sort();
    assert.deepEqual(codes, [200, 409, 409, 409], answers.map((a) => a.body).join(" | "));
    for (const a of answers) if (a.statusCode === 409) assert.equal(a.json().error, "already_pending");
    const [ob] = await db.select().from(adaptiveEventOutbox).where(eq(adaptiveEventOutbox.idempotencyKey, key));
    assert.equal(ob!.status, "pending");
    assert.equal(ob!.attempts, 8, "attempts are not reset");
    const auditAfter = (await db.select({ id: adminAuditLog.id }).from(adminAuditLog).where(eq(adminAuditLog.resourceId, r.leadId))).length;
    assert.equal(auditAfter, auditBefore + 1, "exactly one requeue was audited");
  } finally {
    if (leadIds.length > 0) {
      await db.delete(adaptiveEventOutbox).where(inArray(adaptiveEventOutbox.idempotencyKey, leadIds.map(leadHandoffIdempotencyKey)));
      await db.delete(leadSubmissions).where(inArray(leadSubmissions.id, leadIds));
    }
    if (contactIds.length > 0) await db.delete(contactSubmissions).where(inArray(contactSubmissions.id, contactIds));
    await sales.close();
    await closeDb(db);
  }
});

test("C12 probe: a poisoned handoff (outbox dead_letter, lead still pending) stays reachable by the operator", { skip: SKIP }, async () => {
  const db = createDb(url!);
  const { sales, auth } = await boot(db);
  const run = crypto.randomUUID().slice(0, 8);
  const leadIds: string[] = [];
  const contactIds: string[] = [];
  try {
    const r = await recordIntakeLead(db, {
      type: "demo_request",
      name: "Poison Visitor",
      email: `poison-${run}@district.test`,
      company: "Thrown District",
      role: "district",
      idempotencyKey: `${run}-${crypto.randomUUID()}`,
    });
    assert.equal(r.outcome, "created");
    leadIds.push(r.leadId);
    contactIds.push(r.contactSubmissionId);
    const key = leadHandoffIdempotencyKey(r.leadId);
    // Rollout window: a NEW comms-svc already writes lead.handoff.requested rows while the
    // admin-svc that drains them is still the OLD build — createAdminOutboxDeliver's default
    // branch answers `{ ok: false, retryable: false }` for an event type it does not know, so
    // the REAL drain dead-letters the ROW at once and nothing ever touches the LEAD (still
    // `pending`). The same state follows any handler that throws on every attempt.
    const real = createAdminOutboxDeliver(db, { warn() {} });
    const oldAdminSvcDeliver = async (row: OutboxDeliveryRow): Promise<OutboxDeliveryResult> =>
      row.idempotencyKey === key
        ? { ok: false, error: `no handler for ${row.eventType}`, retryable: false }
        : real(row);
    const stats = await drainAdaptiveOutboxOnce(db, {
      sourceService: ADMIN_SVC_SOURCE,
      claimLeaseMs: 5 * 60_000,
      batchSize: 200,
      deliver: oldAdminSvcDeliver,
      log: { info() {}, warn() {} },
      // Fix round 2: scoped to this row — the C12 files run in parallel on one queue.
      idempotencyKeys: [key],
    });
    assert.ok(stats.deadLettered >= 1, JSON.stringify(stats));
    assert.equal((await db.select().from(adaptiveEventOutbox).where(eq(adaptiveEventOutbox.idempotencyKey, key)))[0]!.status, "dead_letter");
    assert.equal((await db.select().from(leadSubmissions).where(eq(leadSubmissions.id, r.leadId)))[0]!.handoffStatus, "pending");

    const res = await sales.inject({ method: "POST", url: `/api/admin-svc/leads/${r.leadId}/handoff/retry`, headers: auth });
    const listed = (await sales.inject({ method: "GET", url: `/api/admin-svc/leads?handoff=dead_letter&search=poison-${run}`, headers: auth })).json() as { total: number };
    const [ob] = await db.select().from(adaptiveEventOutbox).where(eq(adaptiveEventOutbox.idempotencyKey, key));
    const reachable = res.statusCode === 200 && ob!.status === "pending";
    const visible = listed.total === 1;
    assert.ok(
      reachable || visible,
      `outbox row is dead_letter but the retry answered ${res.statusCode} ${res.body} and the dead_letter view lists ${listed.total} — the operator cannot see or replay this handoff`,
    );
  } finally {
    if (leadIds.length > 0) {
      await db.delete(adaptiveEventOutbox).where(inArray(adaptiveEventOutbox.idempotencyKey, leadIds.map(leadHandoffIdempotencyKey)));
      await db.delete(leadSubmissions).where(inArray(leadSubmissions.id, leadIds));
    }
    if (contactIds.length > 0) await db.delete(contactSubmissions).where(inArray(contactSubmissions.id, contactIds));
    await sales.close();
    await closeDb(db);
  }
});
