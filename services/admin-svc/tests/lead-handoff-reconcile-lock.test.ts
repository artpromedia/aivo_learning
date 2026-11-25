/**
 * C12 fix round 3 — `reconcileLeadHandoffMirrors` must lock what it decides
 * from. The round-2 reconcile was one `UPDATE lead_submissions … FROM
 * adaptive_event_outbox`: blocked behind an operator retry it re-checked the
 * lead's new version but kept the OUTBOX row from its statement snapshot and
 * wrote `dead_letter` onto a lead whose row had just been requeued (verifier
 * probe `c12-probe-verify2-mirror-race.test.ts` test 1 — kept as the
 * regression test for that interleaving). The reconcile now runs in one
 * transaction: `SELECT … FOR UPDATE OF lead_submissions, adaptive_event_outbox`
 * (lead → row, the order the retry locks in) and then updates only the leads
 * it locked. These tests cover the OTHER orderings of the same two mechanisms:
 *
 *   1. the retry arrives while a reconcile-shaped transaction holds lead + row
 *      (lead first): the click waits, then answers honestly from the healed
 *      state (200 requeued, outboxFrom dead_letter) — no deadlock, no 409;
 *   2. the real reconcile and real retry clicks run concurrently over a batch
 *      of poisoned leads: nothing rejects (a lock-order cycle would surface
 *      as 40P01), every click is 200, and every mirror agrees with its row
 *      whichever side won; the scoped drain then delivers all of them.
 *
 * REAL mounted routes behind the platform guard, REAL reconcile, REAL drain,
 * migrated database (skipped without DATABASE_URL).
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
  reconcileLeadHandoffMirrors,
  recordIntakeLead,
} from "@aivo/db";
import { and, desc } from "drizzle-orm";
import { requirePlatformActor } from "../src/lib/namespace-guards.js";
import { registerLeadRoutes } from "../src/routes/leads.js";
import { ADMIN_SVC_SOURCE, createAdminOutboxDeliver } from "../src/lib/operations.js";

const url = process.env.DATABASE_URL;
const SKIP = !url;
const SALES_SUB = "c1200000-0000-4000-8000-00000000ab51";
const quiet = { info() {}, warn() {} };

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

type Db = ReturnType<typeof createDb>;

/** One poisoned lead exactly as the old build's drain leaves it: row dead_letter, lead pending. */
async function poisonedLead(db: Db, run: string, n: number) {
  const r = await recordIntakeLead(db, {
    type: n % 2 === 0 ? "demo_request" : "partner_enquiry",
    name: `Lock Order ${n}`,
    email: `lock-order-${n}-${run}@district.test`,
    company: "Interleaved District",
    role: n % 2 === 0 ? "district" : "partner",
    idempotencyKey: `${run}-${n}-${crypto.randomUUID()}`,
  });
  assert.equal(r.outcome, "created");
  await db
    .update(adaptiveEventOutbox)
    .set({ status: "dead_letter", attempts: 1, lastError: "no handler for lead.handoff.requested" })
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

test("C12 reconcile lock: a retry that arrives while the reconcile holds lead + row waits and then answers from the healed state", { skip: SKIP }, async () => {
  const db = createDb(url!);
  const { sales, auth } = await boot(db);
  const run = crypto.randomUUID().slice(0, 8);
  const leadIds: string[] = [];
  const contactIds: string[] = [];
  const restore = withCrmDisabled();
  try {
    const r = await poisonedLead(db, run, 0);
    leadIds.push(r.leadId);
    contactIds.push(r.contactSubmissionId);
    const key = leadHandoffIdempotencyKey(r.leadId);

    // T0 = the reconcile's transaction shape: lock lead then row, decide, write the lead — held open.
    let release!: () => void;
    const held = new Promise<void>((resolve) => (release = resolve));
    let locked!: () => void;
    const lockedP = new Promise<void>((resolve) => (locked = resolve));
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const t0 = (db as any).transaction(async (tx: any) => {
      await tx
        .select({ leadId: leadSubmissions.id })
        .from(leadSubmissions)
        .innerJoin(adaptiveEventOutbox, eq(adaptiveEventOutbox.idempotencyKey, key))
        .where(eq(leadSubmissions.id, r.leadId))
        .for("update", { of: [leadSubmissions, adaptiveEventOutbox] });
      locked();
      await held;
      await tx
        .update(leadSubmissions)
        .set({ handoffStatus: "dead_letter", handoffLastError: "no handler for lead.handoff.requested", handoffAttempts: 1, updatedAt: new Date() })
        .where(eq(leadSubmissions.id, r.leadId));
    });
    await lockedP;

    // The operator clicks retry now: requeueLeadHandoff locks the lead first and must wait.
    const clickP = sales.inject({ method: "POST", url: `/api/admin-svc/leads/${r.leadId}/handoff/retry`, headers: auth });
    const first = await Promise.race([
      clickP.then(() => "answered" as const),
      new Promise<"waiting">((resolve) => setTimeout(() => resolve("waiting"), 600)),
    ]);
    assert.equal(first, "waiting", "the retry waits on the locks the reconcile holds");
    release();
    await t0;
    const click = await clickP;
    assert.equal(click.statusCode, 200, click.body);
    assert.equal(click.json().outbox, "requeued");
    assert.equal(click.json().handoffStatus, "pending");

    const [lead] = await db.select().from(leadSubmissions).where(eq(leadSubmissions.id, r.leadId));
    const [row] = await db.select().from(adaptiveEventOutbox).where(eq(adaptiveEventOutbox.idempotencyKey, key));
    assert.equal(row!.status, "pending");
    assert.equal(lead!.handoffStatus, "pending", "the retry decided from the healed (committed) state, not a snapshot");
    const [audit] = await db
      .select({ details: adminAuditLog.details })
      .from(adminAuditLog)
      .where(and(eq(adminAuditLog.action, "lead.handoff_retried"), eq(adminAuditLog.resourceId, r.leadId)))
      .orderBy(desc(adminAuditLog.createdAt))
      .limit(1);
    assert.equal((audit?.details as { from?: string } | null)?.from, "dead_letter", "audited from the state the reconcile had committed");

    // A reconcile run after the click is a no-op: the row is queued, nothing to heal.
    assert.equal((await reconcileLeadHandoffMirrors(db, { log: quiet.warn, leadIds: [r.leadId] })).filter((h) => h.leadId === r.leadId).length, 0);
  } finally {
    restore();
    if (leadIds.length > 0) {
      await db.delete(adaptiveEventOutbox).where(inArray(adaptiveEventOutbox.idempotencyKey, leadIds.map(leadHandoffIdempotencyKey)));
      await db.delete(leadSubmissions).where(inArray(leadSubmissions.id, leadIds));
    }
    if (contactIds.length > 0) await db.delete(contactSubmissions).where(inArray(contactSubmissions.id, contactIds));
    await sales.close();
    await closeDb(db);
  }
});

test("C12 reconcile lock: real reconcile and real retry clicks run concurrently over a poisoned batch without deadlock or disagreement", { skip: SKIP }, async () => {
  const db = createDb(url!);
  const { sales, auth } = await boot(db);
  const run = crypto.randomUUID().slice(0, 8);
  const leadIds: string[] = [];
  const contactIds: string[] = [];
  const restore = withCrmDisabled();
  try {
    for (let round = 0; round < 3; round++) {
      const batch = await Promise.all(Array.from({ length: 6 }, (_, n) => poisonedLead(db, `${run}-r${round}`, n)));
      const ids = batch.map((b) => b.leadId);
      leadIds.push(...ids);
      contactIds.push(...batch.map((b) => b.contactSubmissionId));
      const keys = ids.map(leadHandoffIdempotencyKey);

      // Round 0: reconcile first in the microtask order; round 1: clicks first; round 2: reconcile in the middle.
      const click = (id: string) => sales.inject({ method: "POST", url: `/api/admin-svc/leads/${id}/handoff/retry`, headers: auth });
      const jobs: Array<Promise<unknown>> = [];
      // Scoped to this round's leads: the C12 files share one queue and run in parallel.
      const reconcile = () => reconcileLeadHandoffMirrors(db, { log: quiet.warn, leadIds: ids });
      if (round === 0) jobs.push(reconcile());
      ids.forEach((id, i) => {
        if (round === 2 && i === 3) jobs.push(reconcile());
        jobs.push(click(id));
      });
      if (round === 1) jobs.push(reconcile());
      // Any lock-order cycle rejects here (Postgres 40P01) and fails the test.
      const settled = await Promise.all(jobs);
      for (const s of settled) {
        if (s && typeof s === "object" && "statusCode" in s) {
          const res = s as { statusCode: number; body: string; json: () => { outbox?: string } };
          assert.equal(res.statusCode, 200, `round ${round}: ${res.body}`);
          assert.equal(res.json().outbox, "requeued");
        }
      }
      const leads = await db.select().from(leadSubmissions).where(inArray(leadSubmissions.id, ids));
      const rows = await db.select().from(adaptiveEventOutbox).where(inArray(adaptiveEventOutbox.idempotencyKey, keys));
      assert.equal(leads.length, 6);
      assert.equal(rows.length, 6);
      for (const lead of leads) {
        const row = rows.find((x) => x.idempotencyKey === leadHandoffIdempotencyKey(lead.id))!;
        assert.equal(row.status, "pending", `round ${round}: every click requeued its row`);
        assert.equal(lead.handoffStatus, row.status, `round ${round}: mirror agrees with the row whichever side won (${lead.id})`);
      }
      assert.equal((await reconcile()).filter((h) => ids.includes(h.leadId)).length, 0, `round ${round}: nothing left to heal`);

      const stats = await drainAdaptiveOutboxOnce(db, {
        sourceService: ADMIN_SVC_SOURCE,
        claimLeaseMs: 5 * 60_000,
        batchSize: 50,
        log: quiet,
        idempotencyKeys: keys,
        deliver: createAdminOutboxDeliver(db, quiet),
      });
      assert.equal(stats.delivered, 6, JSON.stringify(stats));
      const after = await db.select({ s: leadSubmissions.handoffStatus }).from(leadSubmissions).where(inArray(leadSubmissions.id, ids));
      assert.deepEqual(after.map((a) => a.s), Array(6).fill("skipped"), `round ${round}: CRM disabled → skipped, nothing lost`);
    }
  } finally {
    restore();
    if (leadIds.length > 0) {
      await db.delete(adaptiveEventOutbox).where(inArray(adaptiveEventOutbox.idempotencyKey, leadIds.map(leadHandoffIdempotencyKey)));
      await db.delete(leadSubmissions).where(inArray(leadSubmissions.id, leadIds));
    }
    if (contactIds.length > 0) await db.delete(contactSubmissions).where(inArray(contactSubmissions.id, contactIds));
    await sales.close();
    await closeDb(db);
  }
});
