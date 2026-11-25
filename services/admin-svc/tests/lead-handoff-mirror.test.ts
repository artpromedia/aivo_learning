/**
 * C12 fix round 2 — the lead's handoff column is a MIRROR of the outbox row,
 * and a row that fails or dead-letters WITHOUT the handler recording an
 * outcome (an admin-svc build that did not know `lead.handoff.requested`
 * yet — new comms-svc rows drained by the old admin-svc during a rollout —
 * or a handler that throws) used to leave the lead reading `pending`:
 * invisible in the failed / dead-letter views, excluded from the summary,
 * and refused by the retry route (409 already_pending) forever.
 *
 * Three independent layers now cover it, each proven here against the REAL
 * drain, the REAL mounted routes behind the platform guard and the migrated
 * database (skipped without DATABASE_URL):
 *
 *   1. the operator view reads through to the outbox row: the list filter,
 *      the row itself, the detail and the summary show `dead_letter` while
 *      the column still says `pending`;
 *   2. `reconcileLeadHandoffMirrors` (run every drain cycle) heals the column
 *      itself — idempotent, never touches a lead the handler did mark;
 *   3. the retry route decides from the outbox row, so the lead is
 *      replayable with or without the reconcile having run; a handler that
 *      throws records the failure on the lead itself before the drain marks
 *      the row; a lead with no row at all gets one enqueued.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import Fastify from "fastify";
import { eq, inArray } from "drizzle-orm";
import { signJWT } from "@aivo/security";
import {
  LEAD_HANDOFF_MAX_ATTEMPTS,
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
  type OutboxDeliveryResult,
  type OutboxDeliveryRow,
} from "@aivo/db";
import type { Logger } from "@aivo/observability";
import { requirePlatformActor } from "../src/lib/namespace-guards.js";
import { registerLeadRoutes } from "../src/routes/leads.js";
import { ADMIN_SVC_SOURCE, createAdminOutboxDeliver } from "../src/lib/operations.js";
import type { NormalizedLead } from "../src/lib/crm-webhook.js";

const url = process.env.DATABASE_URL;
const SKIP = !url;
const SALES_SUB = "c1200000-0000-4000-8000-00000000ab31";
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

/** The drain of an admin-svc build that does not know the event type: dead-letters the row, never touches the lead. */
const oldAdminSvcDrain = (db: unknown, keys: string[]) => {
  const real = createAdminOutboxDeliver(db, quiet);
  return drainAdaptiveOutboxOnce(db as never, {
    sourceService: ADMIN_SVC_SOURCE,
    claimLeaseMs: 5 * 60_000,
    batchSize: 200,
    log: quiet,
    // Scoped: the C12 files share one queue and run in parallel.
    idempotencyKeys: keys,
    deliver: async (row: OutboxDeliveryRow): Promise<OutboxDeliveryResult> =>
      keys.includes(row.idempotencyKey)
        ? { ok: false, error: `no handler for ${row.eventType}`, retryable: false }
        : real(row),
  });
};

test("C12 mirror: a handoff dead-lettered without a handler outcome is visible, healed and replayable", { skip: SKIP }, async () => {
  const db = createDb(url!);
  const { sales, auth } = await boot(db);
  const run = crypto.randomUUID().slice(0, 8);
  const leadIds: string[] = [];
  const contactIds: string[] = [];
  const saved = { url: process.env.CRM_WEBHOOK_URL, secret: process.env.CRM_WEBHOOK_SECRET };
  delete process.env.CRM_WEBHOOK_URL;
  delete process.env.CRM_WEBHOOK_SECRET;
  const leadRow = async (id: string) => (await db.select().from(leadSubmissions).where(eq(leadSubmissions.id, id)))[0]!;
  const outboxRow = async (id: string) =>
    (await db.select().from(adaptiveEventOutbox).where(eq(adaptiveEventOutbox.idempotencyKey, leadHandoffIdempotencyKey(id))))[0]!;
  const list = (qs: string) => sales.inject({ method: "GET", url: `/api/admin-svc/leads${qs}`, headers: auth });
  const retry = (id: string) => sales.inject({ method: "POST", url: `/api/admin-svc/leads/${id}/handoff/retry`, headers: auth });
  try {
    // Two leads land through the intake authority while the OLD admin-svc still drains.
    const record = async (kind: "view" | "retry") => {
      const r = await recordIntakeLead(db, {
        type: kind === "view" ? "demo_request" : "partner_enquiry",
        name: `Rollout ${kind}`,
        email: `mirror-${kind}-${run}@district.test`,
        company: "Rollout District",
        role: kind === "view" ? "district" : "partner",
        idempotencyKey: `${run}-${crypto.randomUUID()}`,
      });
      assert.equal(r.outcome, "created");
      leadIds.push(r.leadId);
      contactIds.push(r.contactSubmissionId);
      return r;
    };
    const viewLead = await record("view");
    const retryLead = await record("retry");
    const keys = leadIds.map(leadHandoffIdempotencyKey);
    const stats = await oldAdminSvcDrain(db, keys);
    assert.ok(stats.deadLettered >= 2, JSON.stringify(stats));
    for (const id of leadIds) {
      assert.equal((await outboxRow(id)).status, "dead_letter");
      assert.equal((await leadRow(id)).handoffStatus, "pending", "the old build never touched the lead");
    }

    // 1. Operator view reads through to the row while the column still says pending.
    const dl = list(`?handoff=dead_letter&search=mirror-view-${run}`);
    const detail = sales.inject({ method: "GET", url: `/api/admin-svc/leads/${viewLead.leadId}`, headers: auth });
    const summary = sales.inject({ method: "GET", url: "/api/admin-svc/leads/handoff/summary", headers: auth });
    const pendingView = list(`?handoff=pending&search=mirror-view-${run}`);
    const csv = sales.inject({ method: "GET", url: `/api/admin-svc/leads/export.csv?handoff=dead_letter&search=mirror-view-${run}`, headers: auth });
    const dlBody = (await dl).json() as { total: number; leads: Array<{ id: string; handoffStatus: string; handoffLastError: string | null }> };
    assert.equal(dlBody.total, 1, "listed under dead_letter although the column reads pending");
    assert.equal(dlBody.leads[0]!.id, viewLead.leadId);
    assert.equal(dlBody.leads[0]!.handoffStatus, "dead_letter");
    assert.match(String(dlBody.leads[0]!.handoffLastError), /no handler for lead\.handoff\.requested/);
    assert.equal(((await detail).json() as { lead: { handoffStatus: string } }).lead.handoffStatus, "dead_letter");
    const sum = (await summary).json() as { needsAttention: number; byType: Record<string, Record<string, number>> };
    assert.ok(sum.needsAttention >= 2, JSON.stringify(sum));
    assert.ok((sum.byType.discovery?.dead_letter ?? 0) >= 1, JSON.stringify(sum.byType));
    assert.ok((sum.byType.partner?.dead_letter ?? 0) >= 1, JSON.stringify(sum.byType));
    assert.equal(((await pendingView).json() as { total: number }).total, 0, "not counted as pending — nothing is scheduled");
    const csvLines = (await csv).body.split("\n");
    assert.equal(csvLines.length, 2, (await csv).body);
    assert.match(csvLines[1]!, /,dead_letter$/);

    // 2. The drain cycle heals the column itself; idempotent; the handler-marked lead is untouched.
    // Scoped to this test's leads: the C12 files share one queue and run in parallel.
    const healed = await reconcileLeadHandoffMirrors(db, { leadIds });
    assert.deepEqual(
      healed.filter((h) => leadIds.includes(h.leadId)).map((h) => [h.leadId, h.handoffStatus]).sort(),
      leadIds.map((id) => [id, "dead_letter"]).sort(),
    );
    const viewAfter = await leadRow(viewLead.leadId);
    assert.equal(viewAfter.handoffStatus, "dead_letter");
    assert.equal(viewAfter.handoffAttempts, 1, "the row's attempt is counted");
    assert.match(String(viewAfter.handoffLastError), /no handler for/);
    assert.ok(viewAfter.handoffLastAttemptAt);
    assert.equal((await reconcileLeadHandoffMirrors(db, { leadIds })).filter((h) => leadIds.includes(h.leadId)).length, 0, "rerun heals nothing");
    assert.equal(((await list(`?handoff=dead_letter&search=mirror-view-${run}`)).json() as { total: number }).total, 1);

    // 3. Retry decides from the row: the retry lead was NOT reconciled (its column was
    //    healed above, so re-poison it exactly as the rollout left it) and must still requeue.
    await db.update(leadSubmissions).set({ handoffStatus: "pending", handoffLastError: null, handoffAttempts: 0 }).where(eq(leadSubmissions.id, retryLead.leadId));
    const auditBefore = (await db.select({ id: adminAuditLog.id }).from(adminAuditLog).where(eq(adminAuditLog.resourceId, retryLead.leadId))).length;
    const res = await retry(retryLead.leadId);
    assert.equal(res.statusCode, 200, res.body);
    assert.deepEqual(res.json(), { success: true, id: retryLead.leadId, handoffStatus: "pending", outbox: "requeued" });
    assert.equal((await outboxRow(retryLead.leadId)).status, "pending");
    assert.equal((await leadRow(retryLead.leadId)).handoffStatus, "pending");
    const audits = await db.select({ details: adminAuditLog.details }).from(adminAuditLog).where(eq(adminAuditLog.resourceId, retryLead.leadId));
    assert.equal(audits.length, auditBefore + 1);
    assert.equal((audits.at(-1)!.details as { outboxFrom: string }).outboxFrom, "dead_letter", "the audit names the durable state it flipped");
    // Second click: the row is queued now → honest 409 with both states.
    const again = await retry(retryLead.leadId);
    assert.equal(again.statusCode, 409, again.body);
    assert.deepEqual(
      { error: again.json().error, handoffStatus: again.json().handoffStatus, outboxStatus: again.json().outboxStatus },
      { error: "already_pending", handoffStatus: "pending", outboxStatus: "pending" },
    );
    // The NEW build's drain delivers it (CRM disabled → skipped; the queue works without a CRM).
    const upgraded = await drainAdaptiveOutboxOnce(db, {
      sourceService: ADMIN_SVC_SOURCE,
      claimLeaseMs: 5 * 60_000,
      batchSize: 200,
      log: quiet,
      idempotencyKeys: keys,
      deliver: createAdminOutboxDeliver(db, quiet),
    });
    assert.ok(upgraded.delivered >= 1, JSON.stringify(upgraded));
    assert.equal((await leadRow(retryLead.leadId)).handoffStatus, "skipped");
    assert.equal((await outboxRow(retryLead.leadId)).status, "delivered");
    assert.equal(((await list(`?handoff=skipped&search=mirror-retry-${run}`)).json() as { total: number }).total, 1);
  } finally {
    if (saved.url !== undefined) process.env.CRM_WEBHOOK_URL = saved.url;
    if (saved.secret !== undefined) process.env.CRM_WEBHOOK_SECRET = saved.secret;
    if (leadIds.length > 0) {
      await db.delete(adaptiveEventOutbox).where(inArray(adaptiveEventOutbox.idempotencyKey, leadIds.map(leadHandoffIdempotencyKey)));
      // admin_audit_log is append-only (hash-chained); its rows stay.
      await db.delete(leadSubmissions).where(inArray(leadSubmissions.id, leadIds));
    }
    if (contactIds.length > 0) await db.delete(contactSubmissions).where(inArray(contactSubmissions.id, contactIds));
    await sales.close();
    await closeDb(db);
  }
});

test("C12 mirror: a handler that throws records the failure on the lead (failed, then dead_letter on exhaustion)", { skip: SKIP }, async () => {
  const db = createDb(url!);
  const run = crypto.randomUUID().slice(0, 8);
  const leadIds: string[] = [];
  const contactIds: string[] = [];
  const leadRow = async (id: string) => (await db.select().from(leadSubmissions).where(eq(leadSubmissions.id, id)))[0]!;
  const outboxRow = async (id: string) =>
    (await db.select().from(adaptiveEventOutbox).where(eq(adaptiveEventOutbox.idempotencyKey, leadHandoffIdempotencyKey(id))))[0]!;
  try {
    const r = await recordIntakeLead(db, {
      type: "demo_request",
      name: "Thrown Visitor",
      email: `mirror-throw-${run}@district.test`,
      company: "Exploding Adapter District",
      role: "district",
      idempotencyKey: `${run}-${crypto.randomUUID()}`,
    });
    assert.equal(r.outcome, "created");
    leadIds.push(r.leadId);
    contactIds.push(r.contactSubmissionId);
    const key = leadHandoffIdempotencyKey(r.leadId);
    let clock = Date.now();
    const deliver = createAdminOutboxDeliver(db, quiet, {
      leadHandoff: {
        deliver: async (_lead: NormalizedLead, _log: Logger) => {
          throw new Error("adapter exploded");
        },
      },
    });
    const drain = () =>
      drainAdaptiveOutboxOnce(db, {
        sourceService: ADMIN_SVC_SOURCE,
        claimLeaseMs: 5 * 60_000,
        batchSize: 200,
        log: quiet,
        now: () => new Date(clock),
        idempotencyKeys: [key],
        deliver,
      });

    let stats = await drain();
    assert.ok(stats.retried >= 1, JSON.stringify(stats));
    assert.equal((await outboxRow(r.leadId)).status, "failed");
    let lead = await leadRow(r.leadId);
    assert.equal(lead.handoffStatus, "failed", "the throw is recorded on the lead, not only on the row");
    assert.equal(lead.handoffLastError, "adapter exploded");
    assert.equal(lead.handoffAttempts, 1);
    assert.equal((await reconcileLeadHandoffMirrors(db, { leadIds: [r.leadId] })).filter((h) => h.leadId === r.leadId).length, 0, "nothing left to heal");

    // Last permitted attempt throws too: row and lead dead-letter on the same attempt.
    await db
      .update(adaptiveEventOutbox)
      .set({ attempts: LEAD_HANDOFF_MAX_ATTEMPTS - 1, nextAttemptAt: new Date(clock - 1000) })
      .where(eq(adaptiveEventOutbox.idempotencyKey, key));
    clock += 60_000;
    stats = await drain();
    assert.ok(stats.deadLettered >= 1, JSON.stringify(stats));
    assert.equal((await outboxRow(r.leadId)).status, "dead_letter");
    lead = await leadRow(r.leadId);
    assert.equal(lead.handoffStatus, "dead_letter");
    assert.equal(lead.handoffAttempts, 2);
  } finally {
    if (leadIds.length > 0) {
      await db.delete(adaptiveEventOutbox).where(inArray(adaptiveEventOutbox.idempotencyKey, leadIds.map(leadHandoffIdempotencyKey)));
      await db.delete(leadSubmissions).where(inArray(leadSubmissions.id, leadIds));
    }
    if (contactIds.length > 0) await db.delete(contactSubmissions).where(inArray(contactSubmissions.id, contactIds));
    await closeDb(db);
  }
});

test("C12 mirror: retry gates on the outbox row — no row → enqueued, delivered → final, queued row → already_pending", { skip: SKIP }, async () => {
  const db = createDb(url!);
  const { sales, auth } = await boot(db);
  const run = crypto.randomUUID().slice(0, 8);
  const leadIds: string[] = [];
  const retry = (id: string) => sales.inject({ method: "POST", url: `/api/admin-svc/leads/${id}/handoff/retry`, headers: auth });
  const insertLead = async (handoffStatus: string, tag: string) => {
    const [row] = await db
      .insert(leadSubmissions)
      .values({ type: "discovery", name: `Mirror ${tag}`, email: `mirror-${tag}-${run}@district.test`, source: "website", handoffStatus })
      .returning({ id: leadSubmissions.id });
    leadIds.push(row!.id);
    return row!.id;
  };
  try {
    // Lead reads pending but no outbox row exists (nothing durable would ever deliver it): enqueue.
    const orphanPending = await insertLead("pending", "orphan");
    let res = await retry(orphanPending);
    assert.equal(res.statusCode, 200, res.body);
    assert.equal(res.json().outbox, "enqueued");
    const [row] = await db.select().from(adaptiveEventOutbox).where(eq(adaptiveEventOutbox.idempotencyKey, leadHandoffIdempotencyKey(orphanPending)));
    assert.equal(row!.status, "pending");

    // Delivered lead without a row (nothing to resend): final.
    const deliveredNoRow = await insertLead("delivered", "final");
    res = await retry(deliveredNoRow);
    assert.equal(res.statusCode, 409, res.body);
    assert.equal(res.json().error, "already_delivered");
    assert.equal(res.json().outboxStatus, null);

    // Reverse mismatch: the handler marked the lead failed, the worker died before the row
    // outcome, requeueStaleDeliveries flipped the row back to pending → the drain will retry
    // it; the click is refused honestly with both states.
    const staleRequeued = await insertLead("failed", "stale");
    await db.insert(adaptiveEventOutbox).values({
      eventType: "lead.handoff.requested",
      payload: { leadId: staleRequeued },
      sourceService: ADMIN_SVC_SOURCE,
      audience: "crm",
      idempotencyKey: leadHandoffIdempotencyKey(staleRequeued),
      status: "pending",
      attempts: 1,
    });
    res = await retry(staleRequeued);
    assert.equal(res.statusCode, 409, res.body);
    assert.deepEqual(
      { error: res.json().error, handoffStatus: res.json().handoffStatus, outboxStatus: res.json().outboxStatus },
      { error: "already_pending", handoffStatus: "failed", outboxStatus: "pending" },
    );
    assert.equal((await db.select().from(leadSubmissions).where(eq(leadSubmissions.id, staleRequeued)))[0]!.handoffStatus, "failed", "nothing flips");
  } finally {
    if (leadIds.length > 0) {
      await db.delete(adaptiveEventOutbox).where(inArray(adaptiveEventOutbox.idempotencyKey, leadIds.map(leadHandoffIdempotencyKey)));
      await db.delete(leadSubmissions).where(inArray(leadSubmissions.id, leadIds));
    }
    await sales.close();
    await closeDb(db);
  }
});
