/**
 * C12 verification probes (round 3) — fix round 3 made
 * `reconcileLeadHandoffMirrors` lock lead AND outbox row of every candidate
 * (`SELECT … FOR UPDATE OF lead_submissions, adaptive_event_outbox`) before
 * writing. Round 2's probe covers the reconcile blocked behind an operator
 * retry; fix round 3's own suite covers the retry blocked behind the
 * reconcile and a mixed batch. These probes try the two interleavings still
 * untested, both of which exist in production:
 *
 *   1. SEVERAL admin-svc replicas each run `admin.outbox-drain`, so several
 *      reconciles race over the same poisoned set. Same statement, same lock
 *      order — none may reject (a lock-order cycle is a 40P01), every lead is
 *      healed, and each lead is healed by EXACTLY ONE of them (the losers must
 *      re-check the lead's committed version — already `dead_letter` — and
 *      drop the candidate instead of re-writing it).
 *   2. The reconcile blocks behind a LIVE DRAIN CLAIM on a `failed` row that
 *      is due: the claim (SKIP LOCKED + UPDATE … 'delivering' with a lease)
 *      commits while the reconcile waits on the row lock. The reconcile must
 *      re-check the row's committed version (`delivering`) and drop out — it
 *      must NOT write `failed` onto a lead whose handoff a worker is delivering
 *      right now. The lead's mirror stays `pending` for the handler to write.
 *   3. (no db) the rendered lock clause names BOTH relations, lead first —
 *      the order `requeueLeadHandoff` locks in — so the two cannot deadlock.
 *
 * REAL reconcile, REAL drain and mounted routes against the migrated
 * database (skipped without DATABASE_URL).
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import { and, eq, inArray, sql } from "drizzle-orm";
import {
  LEAD_HANDOFF_KEY_PREFIX,
  adaptiveEventOutbox,
  closeDb,
  contactSubmissions,
  createDb,
  drainAdaptiveOutboxOnce,
  leadHandoffIdempotencyKey,
  leadSubmissions,
  reconcileLeadHandoffMirrors,
  recordIntakeLead,
  requeueStaleDeliveries,
} from "@aivo/db";
import { ADMIN_SVC_SOURCE, createAdminOutboxDeliver } from "../src/lib/operations.js";

const url = process.env.DATABASE_URL;
const SKIP = !url;
const quiet = { info() {}, warn() {} };

type Db = ReturnType<typeof createDb>;

async function poisonedLead(db: Db, run: string, n: number, rowStatus: "dead_letter" | "failed", nextAttemptAt?: Date) {
  const r = await recordIntakeLead(db, {
    type: n % 2 === 0 ? "demo_request" : "partner_enquiry",
    name: `Replica Race ${n}`,
    email: `replica-race-${n}-${run}@district.test`,
    company: "Interleaved District",
    role: n % 2 === 0 ? "district" : "partner",
    idempotencyKey: `${run}-${n}-${crypto.randomUUID()}`,
  });
  assert.equal(r.outcome, "created");
  await db
    .update(adaptiveEventOutbox)
    .set({
      status: rowStatus,
      attempts: 1,
      lastError: rowStatus === "dead_letter" ? "no handler for lead.handoff.requested" : "crm responded 503",
      ...(nextAttemptAt ? { nextAttemptAt } : {}),
    })
    .where(eq(adaptiveEventOutbox.idempotencyKey, leadHandoffIdempotencyKey(r.leadId)));
  return r;
}

const withCrmDisabled = () => {
  const saved = { url: process.env.CRM_WEBHOOK_URL, secret: process.env.CRM_WEBHOOK_SECRET };
  delete process.env.CRM_WEBHOOK_URL;
  delete process.env.CRM_WEBHOOK_SECRET;
  return () => {
    if (saved.url !== undefined) process.env.CRM_WEBHOOK_URL = saved.url;
    if (saved.secret !== undefined) process.env.CRM_WEBHOOK_SECRET = saved.secret;
  };
};

async function cleanup(db: Db, leadIds: string[], contactIds: string[]) {
  if (leadIds.length > 0) {
    await db.delete(adaptiveEventOutbox).where(inArray(adaptiveEventOutbox.idempotencyKey, leadIds.map(leadHandoffIdempotencyKey)));
    await db.delete(leadSubmissions).where(inArray(leadSubmissions.id, leadIds));
  }
  if (contactIds.length > 0) await db.delete(contactSubmissions).where(inArray(contactSubmissions.id, contactIds));
}

test("C12 probe (r3): three reconcile replicas race over one poisoned set — no rejection, every lead healed exactly once", { skip: SKIP }, async () => {
  const db = createDb(url!);
  const run = crypto.randomUUID().slice(0, 8);
  const leadIds: string[] = [];
  const contactIds: string[] = [];
  try {
    const batch = await Promise.all(Array.from({ length: 6 }, (_, n) => poisonedLead(db, run, n, "dead_letter")));
    leadIds.push(...batch.map((b) => b.leadId));
    contactIds.push(...batch.map((b) => b.contactSubmissionId));

    // Three replicas' drain cycles reconcile at once. A lock-order cycle rejects here (40P01).
    // Each is scoped to this probe's leads (production runs them unscoped over the
    // same set): the C12 files share one queue and run in parallel, so an
    // unscoped reconcile in another suite would heal some of these first.
    const replica = () => reconcileLeadHandoffMirrors(db, { log: quiet.warn, leadIds });
    const results = await Promise.all([replica(), replica(), replica()]);
    const healedIds = results.flat().map((h) => h.leadId).filter((id) => leadIds.includes(id));
    assert.deepEqual(
      [...healedIds].sort(),
      [...leadIds].sort(),
      `each lead must be healed by exactly one replica; observed per-replica counts ${JSON.stringify(results.map((r) => r.length))}`,
    );
    for (const h of results.flat()) if (leadIds.includes(h.leadId)) assert.equal(h.handoffStatus, "dead_letter");

    const leads = await db.select().from(leadSubmissions).where(inArray(leadSubmissions.id, leadIds));
    assert.equal(leads.length, 6);
    for (const lead of leads) {
      assert.equal(lead.handoffStatus, "dead_letter", lead.id);
      assert.equal(lead.handoffAttempts, 1, "attempts = GREATEST(lead 0, row 1) — written once, not incremented per replica");
      assert.equal(lead.handoffLastError, "no handler for lead.handoff.requested");
    }
    // Idempotent afterwards.
    assert.equal((await reconcileLeadHandoffMirrors(db, { log: quiet.warn, leadIds })).filter((h) => leadIds.includes(h.leadId)).length, 0);
  } finally {
    await cleanup(db, leadIds, contactIds);
    await closeDb(db);
  }
});

test("C12 probe (r3): reconcile blocked behind a live drain claim drops the candidate instead of marking a delivering handoff failed", { skip: SKIP }, async () => {
  const db = createDb(url!);
  const run = crypto.randomUUID().slice(0, 8);
  const leadIds: string[] = [];
  const contactIds: string[] = [];
  const restore = withCrmDisabled();
  const leadRow = async (id: string) => (await db.select().from(leadSubmissions).where(eq(leadSubmissions.id, id)))[0]!;
  const outboxRow = async (id: string) =>
    (await db.select().from(adaptiveEventOutbox).where(eq(adaptiveEventOutbox.idempotencyKey, leadHandoffIdempotencyKey(id))))[0]!;
  try {
    // A row the drain marked failed (503) whose lead mirror was never written, and whose retry is DUE now.
    const r = await poisonedLead(db, run, 0, "failed", new Date(Date.now() - 1000));
    leadIds.push(r.leadId);
    contactIds.push(r.contactSubmissionId);
    const key = leadHandoffIdempotencyKey(r.leadId);
    assert.equal((await leadRow(r.leadId)).handoffStatus, "pending");

    // T0 = the drain's claim transaction exactly as drainAdaptiveOutboxOnce runs it
    // (FOR UPDATE SKIP LOCKED, then status → delivering with a 5-minute lease), held open.
    const lease = new Date(Date.now() + 5 * 60_000);
    let release!: () => void;
    const held = new Promise<void>((resolve) => (release = resolve));
    let claimed!: () => void;
    const claimedP = new Promise<void>((resolve) => (claimed = resolve));
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const t0 = (db as any).transaction(async (tx: any) => {
      const rows = await tx
        .select({ id: adaptiveEventOutbox.id })
        .from(adaptiveEventOutbox)
        .where(and(eq(adaptiveEventOutbox.sourceService, ADMIN_SVC_SOURCE), eq(adaptiveEventOutbox.idempotencyKey, key)))
        .for("update", { skipLocked: true });
      assert.equal(rows.length, 1);
      await tx.update(adaptiveEventOutbox).set({ status: "delivering", nextAttemptAt: lease }).where(eq(adaptiveEventOutbox.id, rows[0].id));
      claimed();
      await held;
    });
    await claimedP;

    // The reconcile of another replica starts now: it sees (lead pending, row failed) in its
    // snapshot, locks the lead, then blocks on the row the claim holds.
    // Scoped to this probe's lead: the C12 files share one queue and run in parallel.
    const reconcileP = reconcileLeadHandoffMirrors(db, { log: quiet.warn, leadIds: [r.leadId] });
    const first = await Promise.race([
      reconcileP.then(() => "reconciled" as const),
      new Promise<"waiting">((resolve) => setTimeout(() => resolve("waiting"), 600)),
    ]);
    assert.equal(first, "waiting", "the reconcile waits on the row lock the claim holds");
    release();
    await t0;
    const healed = await reconcileP;

    const lead = await leadRow(r.leadId);
    const row = await outboxRow(r.leadId);
    assert.equal(row.status, "delivering", "the claim committed");
    assert.deepEqual(
      healed.filter((h) => h.leadId === r.leadId),
      [],
      `reconcile wrote a stale row status onto a lead a worker is delivering: lead=${lead.handoffStatus}`,
    );
    assert.equal(lead.handoffStatus, "pending", "the mirror is left for the handler's outcome");
    assert.equal(lead.handoffAttempts, 0);

    // The worker then dies mid-flight: lease expiry → requeue → the real drain delivers (CRM off → skipped).
    // (Same clock for both, as in the cron: the requeue keeps nextAttemptAt = the expired lease.)
    const afterLease = () => new Date(lease.getTime() + 1000);
    const requeued = await requeueStaleDeliveries(db, ADMIN_SVC_SOURCE, {
      log: quiet,
      idempotencyKeys: [key],
      now: afterLease,
    });
    assert.equal(requeued, 1);
    const stats = await drainAdaptiveOutboxOnce(db, {
      sourceService: ADMIN_SVC_SOURCE,
      claimLeaseMs: 5 * 60_000,
      batchSize: 50,
      log: quiet,
      idempotencyKeys: [key],
      now: afterLease,
      deliver: createAdminOutboxDeliver(db, quiet),
    });
    assert.equal(stats.delivered, 1, JSON.stringify(stats));
    assert.equal((await leadRow(r.leadId)).handoffStatus, "skipped");
    assert.equal((await outboxRow(r.leadId)).status, "delivered");
  } finally {
    restore();
    await cleanup(db, leadIds, contactIds);
    await closeDb(db);
  }
});

test("C12 reconcile scope: `leadIds` heals only the named poisoned leads and leaves every other suite's alone", { skip: SKIP }, async () => {
  const db = createDb(url!);
  const run = crypto.randomUUID().slice(0, 8);
  const leadIds: string[] = [];
  const contactIds: string[] = [];
  try {
    const [mine, theirs] = await Promise.all([poisonedLead(db, run, 0, "dead_letter"), poisonedLead(db, run, 1, "dead_letter")]);
    leadIds.push(mine.leadId, theirs.leadId);
    contactIds.push(mine.contactSubmissionId, theirs.contactSubmissionId);
    const healed = await reconcileLeadHandoffMirrors(db, { log: quiet.warn, leadIds: [mine.leadId] });
    assert.deepEqual(healed.map((h) => h.leadId), [mine.leadId], "nothing outside the scope is healed");
    const status = async (id: string) =>
      (await db.select({ s: leadSubmissions.handoffStatus }).from(leadSubmissions).where(eq(leadSubmissions.id, id)))[0]!.s;
    assert.equal(await status(mine.leadId), "dead_letter");
    assert.equal(await status(theirs.leadId), "pending", "the unscoped lead is left for its owner (or the drain cycle)");
    assert.deepEqual(await reconcileLeadHandoffMirrors(db, { log: quiet.warn, leadIds: [] }), [], "an empty scope heals nothing");
    assert.equal(await status(theirs.leadId), "pending");
  } finally {
    await cleanup(db, leadIds, contactIds);
    await closeDb(db);
  }
});

test("C12 probe (r3): the reconcile lock clause names both relations, lead first (the retry's lock order)", () => {
  // Drizzle renders `for("update", { of: [a, b] })` in array order; this pins
  // the order the reconcile relies on (see reconcileLeadHandoffMirrors).
  const q = (createDb as unknown as (u: string) => any)("postgres://x:y@127.0.0.1:1/never-connected")
    .select({ leadId: leadSubmissions.id })
    .from(leadSubmissions)
    .innerJoin(adaptiveEventOutbox, sql`${adaptiveEventOutbox.idempotencyKey} = ${LEAD_HANDOFF_KEY_PREFIX} || ${leadSubmissions.id}::text`)
    .where(eq(leadSubmissions.handoffStatus, "pending"))
    .for("update", { of: [leadSubmissions, adaptiveEventOutbox] });
  const rendered: string = q.toSQL().sql;
  assert.match(rendered, /for update of "lead_submissions", "adaptive_event_outbox"\s*$/i, rendered);
});
