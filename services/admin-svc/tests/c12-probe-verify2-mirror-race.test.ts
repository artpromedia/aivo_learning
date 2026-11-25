/**
 * C12 verification probes (round 2) — the round-2 design keeps the lead's
 * handoff column as a MIRROR that three layers keep honest (read-through
 * views, a drain-cycle reconcile, a row-deciding retry). These probes try to
 * make the layers disagree with each other and with the audit trail:
 *
 *   1. The reconcile runs in the same drain cycle in which an operator clicks
 *      retry on a poisoned lead (row dead_letter, lead pending). The retry
 *      transaction locks the lead first; the reconcile's UPDATE … FROM blocks
 *      on that lock and, once the retry commits (row pending, lead pending),
 *      must not regress the lead to dead_letter on a stale join snapshot —
 *      otherwise the queue shows dead_letter for a row that is queued and the
 *      next click answers 409 already_pending.
 *   2. The `failed` branch of the read-through (a row the drain marked failed
 *      with a scheduled retry while the lead mirror could not be written):
 *      list / detail / summary / filter show `failed` with the row's error,
 *      `?handoff=pending` excludes it, reconcile heals it with the row's
 *      attempts and error, the scheduled drain then delivers it.
 *   3. The audited CSV export (`admin.data.exported`) must record the C12
 *      filters an operator exported with (type / owner / handoff / reference),
 *      not only status / search — an export of `?handoff=dead_letter` must not
 *      be audited as an unfiltered export.
 *
 * Runs the REAL mounted routes behind the platform guard, the REAL drain and
 * the REAL reconcile against the migrated database (skipped without
 * DATABASE_URL).
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import Fastify from "fastify";
import { and, desc, eq, inArray } from "drizzle-orm";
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
import { requirePlatformActor } from "../src/lib/namespace-guards.js";
import { registerLeadRoutes } from "../src/routes/leads.js";
import { ADMIN_SVC_SOURCE, createAdminOutboxDeliver } from "../src/lib/operations.js";

const url = process.env.DATABASE_URL;
const SKIP = !url;
const SALES_SUB = "c1200000-0000-4000-8000-00000000ab41";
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

test("C12 probe: reconcile blocked behind an operator retry must not regress the just-requeued lead", { skip: SKIP }, async () => {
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
  try {
    const r = await recordIntakeLead(db, {
      type: "demo_request",
      name: "Race Reconcile",
      email: `race-reconcile-${run}@district.test`,
      company: "Interleaved District",
      role: "district",
      idempotencyKey: `${run}-${crypto.randomUUID()}`,
    });
    assert.equal(r.outcome, "created");
    leadIds.push(r.leadId);
    contactIds.push(r.contactSubmissionId);
    const key = leadHandoffIdempotencyKey(r.leadId);
    // Exactly what the old build's drain leaves: row dead_letter, lead pending.
    await db
      .update(adaptiveEventOutbox)
      .set({ status: "dead_letter", attempts: 1, lastError: "no handler for lead.handoff.requested" })
      .where(eq(adaptiveEventOutbox.idempotencyKey, key));
    assert.equal((await leadRow(r.leadId)).handoffStatus, "pending");

    // T0 = the operator's retry transaction, as requeueLeadHandoff runs it:
    // lock the lead, lock the row, decide, flip the row to pending, mark the
    // lead pending — held open between the locks and the writes.
    let release!: () => void;
    const held = new Promise<void>((resolve) => (release = resolve));
    let locked!: () => void;
    const lockedP = new Promise<void>((resolve) => (locked = resolve));
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const t0 = (db as any).transaction(async (tx: any) => {
      await tx.select({ id: leadSubmissions.id }).from(leadSubmissions).where(eq(leadSubmissions.id, r.leadId)).for("update");
      await tx.select({ id: adaptiveEventOutbox.id }).from(adaptiveEventOutbox).where(eq(adaptiveEventOutbox.idempotencyKey, key)).for("update");
      locked();
      await held;
      await tx
        .update(adaptiveEventOutbox)
        .set({ status: "pending", nextAttemptAt: new Date(), lastError: null })
        .where(eq(adaptiveEventOutbox.idempotencyKey, key));
      await tx
        .update(leadSubmissions)
        .set({ handoffStatus: "pending", handoffLastError: null, updatedAt: new Date() })
        .where(eq(leadSubmissions.id, r.leadId));
    });
    await lockedP;

    // The drain cycle's reconcile starts now: it finds (lead pending, row
    // dead_letter) and blocks on the lead row lock T0 holds.
    // Scoped to this probe's lead (the drain cycle runs it unscoped): the C12
    // files share one queue and run in parallel, and another suite's reconcile
    // must neither heal this lead first nor be healed by this one.
    const reconcileP = reconcileLeadHandoffMirrors(db, { log: quiet.warn, leadIds: [r.leadId] });
    const first = await Promise.race([
      reconcileP.then(() => "reconciled" as const),
      new Promise<"waiting">((resolve) => setTimeout(() => resolve("waiting"), 600)),
    ]);
    assert.equal(first, "waiting", "the reconcile waits on the lead lock the retry holds");
    release();
    await t0;
    const healed = await reconcileP;

    const lead = await leadRow(r.leadId);
    const row = await outboxRow(r.leadId);
    assert.equal(row.status, "pending", "the operator's requeue committed");
    // Gather what the operator would see before judging, so the failure names the consequence.
    const list = (qs: string) => sales.inject({ method: "GET", url: `/api/admin-svc/leads${qs}`, headers: auth });
    const asPending = ((await list(`?handoff=pending&search=race-reconcile-${run}`)).json() as { total: number }).total;
    const asDeadLetter = ((await list(`?handoff=dead_letter&search=race-reconcile-${run}`)).json() as { total: number }).total;
    const again = await sales.inject({ method: "POST", url: `/api/admin-svc/leads/${r.leadId}/handoff/retry`, headers: auth });
    const observed = {
      leadHandoffStatus: lead.handoffStatus,
      outboxStatus: row.status,
      reconciled: healed.filter((h) => h.leadId === r.leadId).map((h) => h.handoffStatus),
      listedAsPending: asPending,
      listedAsDeadLetter: asDeadLetter,
      retry: { status: again.statusCode, body: again.json() },
    };
    // The next drain delivers it (CRM disabled → skipped) whatever the mirror said in between:
    // the window of disagreement is bounded by one drain cycle.
    const stats = await drainAdaptiveOutboxOnce(db, {
      sourceService: ADMIN_SVC_SOURCE,
      claimLeaseMs: 5 * 60_000,
      batchSize: 50,
      log: quiet,
      idempotencyKeys: [key],
      deliver: createAdminOutboxDeliver(db, quiet),
    });
    assert.equal(stats.delivered, 1, JSON.stringify(stats));
    assert.equal((await leadRow(r.leadId)).handoffStatus, "skipped", "the handler's outcome heals the mirror on the next cycle");

    assert.equal(
      observed.leadHandoffStatus,
      "pending",
      `reconcile regressed the just-requeued lead on a stale join snapshot: ${JSON.stringify(observed)} — ` +
        "until the next drain cycle the queue lists a QUEUED handoff under dead_letter and the retry click answers 409 already_pending with handoffStatus dead_letter",
    );
    assert.equal(observed.listedAsPending, 1, "listed as pending — the row is queued");
    assert.equal(observed.retry.status, 409);
    assert.equal(observed.retry.body.error, "already_pending");
    assert.equal(observed.retry.body.handoffStatus, "pending", "the 409 names a lead state that agrees with the row");
  } finally {
    if (saved.url !== undefined) process.env.CRM_WEBHOOK_URL = saved.url;
    if (saved.secret !== undefined) process.env.CRM_WEBHOOK_SECRET = saved.secret;
    if (leadIds.length > 0) {
      await db.delete(adaptiveEventOutbox).where(inArray(adaptiveEventOutbox.idempotencyKey, leadIds.map(leadHandoffIdempotencyKey)));
      await db.delete(leadSubmissions).where(inArray(leadSubmissions.id, leadIds));
    }
    if (contactIds.length > 0) await db.delete(contactSubmissions).where(inArray(contactSubmissions.id, contactIds));
    await sales.close();
    await closeDb(db);
  }
});

test("C12 probe: a row the drain marked failed while the lead mirror was not written reads failed everywhere and heals", { skip: SKIP }, async () => {
  const db = createDb(url!);
  const { sales, auth } = await boot(db);
  const run = crypto.randomUUID().slice(0, 8);
  const leadIds: string[] = [];
  const contactIds: string[] = [];
  const saved = { url: process.env.CRM_WEBHOOK_URL, secret: process.env.CRM_WEBHOOK_SECRET };
  delete process.env.CRM_WEBHOOK_URL;
  delete process.env.CRM_WEBHOOK_SECRET;
  const leadRow = async (id: string) => (await db.select().from(leadSubmissions).where(eq(leadSubmissions.id, id)))[0]!;
  try {
    const r = await recordIntakeLead(db, {
      type: "partner_enquiry",
      name: "Failed Mirror",
      email: `failed-mirror-${run}@partner.test`,
      company: "Backoff Co",
      role: "partner",
      idempotencyKey: `${run}-${crypto.randomUUID()}`,
    });
    assert.equal(r.outcome, "created");
    leadIds.push(r.leadId);
    contactIds.push(r.contactSubmissionId);
    const key = leadHandoffIdempotencyKey(r.leadId);
    // The drain's outcome write after a 503 whose lead mirror write failed:
    // row failed, attempt 2, next retry an hour out; lead still pending.
    const later = new Date(Date.now() + 60 * 60_000);
    await db
      .update(adaptiveEventOutbox)
      .set({ status: "failed", attempts: 2, lastError: "crm responded 503", nextAttemptAt: later })
      .where(eq(adaptiveEventOutbox.idempotencyKey, key));
    assert.equal((await leadRow(r.leadId)).handoffStatus, "pending");

    const list = (qs: string) => sales.inject({ method: "GET", url: `/api/admin-svc/leads${qs}`, headers: auth });
    const failed = (await list(`?handoff=failed&search=failed-mirror-${run}`)).json() as {
      total: number;
      leads: Array<{ id: string; handoffStatus: string; handoffLastError: string | null }>;
    };
    assert.equal(failed.total, 1, "listed under failed although the column reads pending");
    assert.equal(failed.leads[0]!.handoffStatus, "failed");
    assert.equal(failed.leads[0]!.handoffLastError, "crm responded 503", "the row's error is shown");
    assert.equal(((await list(`?handoff=pending&search=failed-mirror-${run}`)).json() as { total: number }).total, 0);
    const detail = (await sales.inject({ method: "GET", url: `/api/admin-svc/leads/${r.leadId}`, headers: auth })).json() as { lead: { handoffStatus: string } };
    assert.equal(detail.lead.handoffStatus, "failed");
    const summary = (await sales.inject({ method: "GET", url: "/api/admin-svc/leads/handoff/summary", headers: auth })).json() as {
      needsAttention: number;
      byType: Record<string, Record<string, number>>;
    };
    assert.ok((summary.byType.partner?.failed ?? 0) >= 1, JSON.stringify(summary.byType));
    assert.ok(summary.needsAttention >= 1);

    // The drain cycle heals the column with the row's attempts and error; rerun no-op.
    // Scoped to this probe's lead: the C12 files share one queue and run in parallel.
    const healed = await reconcileLeadHandoffMirrors(db, { log: quiet.warn, leadIds: [r.leadId] });
    assert.deepEqual(healed.filter((h) => h.leadId === r.leadId).map((h) => h.handoffStatus), ["failed"]);
    let lead = await leadRow(r.leadId);
    assert.equal(lead.handoffStatus, "failed");
    assert.equal(lead.handoffAttempts, 2);
    assert.equal(lead.handoffLastError, "crm responded 503");
    assert.equal((await reconcileLeadHandoffMirrors(db, { log: quiet.warn, leadIds: [r.leadId] })).filter((h) => h.leadId === r.leadId).length, 0);

    // A retry click is honest: the row is scheduled, nobody holds it → requeued now.
    const res = await sales.inject({ method: "POST", url: `/api/admin-svc/leads/${r.leadId}/handoff/retry`, headers: auth });
    assert.equal(res.statusCode, 200, res.body);
    assert.equal(res.json().outbox, "requeued");
    const stats = await drainAdaptiveOutboxOnce(db, {
      sourceService: ADMIN_SVC_SOURCE,
      claimLeaseMs: 5 * 60_000,
      batchSize: 50,
      log: quiet,
      idempotencyKeys: [key],
      deliver: createAdminOutboxDeliver(db, quiet),
    });
    assert.equal(stats.delivered, 1, JSON.stringify(stats));
    lead = await leadRow(r.leadId);
    assert.equal(lead.handoffStatus, "skipped", "CRM disabled → skipped; the queue keeps working");
  } finally {
    if (saved.url !== undefined) process.env.CRM_WEBHOOK_URL = saved.url;
    if (saved.secret !== undefined) process.env.CRM_WEBHOOK_SECRET = saved.secret;
    if (leadIds.length > 0) {
      await db.delete(adaptiveEventOutbox).where(inArray(adaptiveEventOutbox.idempotencyKey, leadIds.map(leadHandoffIdempotencyKey)));
      await db.delete(leadSubmissions).where(inArray(leadSubmissions.id, leadIds));
    }
    if (contactIds.length > 0) await db.delete(contactSubmissions).where(inArray(contactSubmissions.id, contactIds));
    await sales.close();
    await closeDb(db);
  }
});

test("C12 probe: the audited CSV export records the C12 filters it was run with", { skip: SKIP }, async () => {
  const db = createDb(url!);
  const { sales, auth } = await boot(db);
  const run = crypto.randomUUID().slice(0, 8);
  const reference = `AIVO-${run.slice(0, 8).toUpperCase().replace(/[^0-9A-F]/g, "A")}`;
  try {
    const res = await sales.inject({
      method: "GET",
      url: `/api/admin-svc/leads/export.csv?type=partner&owner=me&handoff=dead_letter&reference=${reference}`,
      headers: auth,
    });
    assert.equal(res.statusCode, 200, res.body);
    const [audit] = await db
      .select({ details: adminAuditLog.details })
      .from(adminAuditLog)
      .where(and(eq(adminAuditLog.action, "admin.data.exported"), eq(adminAuditLog.actorId, SALES_SUB)))
      .orderBy(desc(adminAuditLog.createdAt))
      .limit(1);
    assert.ok(audit, "the export is audited");
    const filters = (audit!.details as { filters: Record<string, unknown> }).filters;
    assert.deepEqual(
      { type: filters.type, owner: filters.owner, handoff: filters.handoff, reference: filters.reference },
      { type: "partner", owner: "me", handoff: "dead_letter", reference },
      `the audit row must name the filters the operator exported with, not only status/search: ${JSON.stringify(filters)}`,
    );
  } finally {
    // admin_audit_log is append-only (hash-chained); its rows stay.
    await sales.close();
    await closeDb(db);
  }
});
