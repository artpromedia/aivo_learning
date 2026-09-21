/**
 * C12 — enquiry receipts reach the working sales queue (synthetic staging
 * journey over REAL route handlers and the REAL database).
 *
 * Drives the comms-svc public intake routes (the exact handlers the web BFF
 * forwards to) and the admin-svc lead routes (mounted behind the platform
 * namespace guard exactly as src/index.ts does) against one Postgres:
 *
 *   - discovery and partner submissions land ONE receipt + ONE canonical lead
 *     (type discovery|partner, reference = receipt) + ONE durable handoff row;
 *   - an exact replay is duplicate:true with the same reference; a changed
 *     payload under the same key is a 409 with the original reference;
 *   - the sales list shows each reference exactly once, filters by type /
 *     owner / handoff state, finds by reference; the operator assigns
 *     themselves and walks the forward-only lifecycle;
 *   - no token 401; PARENT / DISTRICT_ADMIN / MARKETING cannot read;
 *   - the real outbox drain hands the lead to a fake CRM: 429 and an outage
 *     leave a recoverable `failed` state and retry; success is `delivered`
 *     with a valid HMAC and the lead id as idempotency key; a queue replay of
 *     a delivered lead makes NO second CRM call; a worker that dies mid-claim
 *     is requeued after its lease and delivered; a 4xx dead-letters and the
 *     operator retry endpoint replays it; with the CRM disabled the lead is
 *     `skipped` and still in the queue; no path loses the lead;
 *   - the historical backfill maps old receipts once and a rerun creates nothing.
 *
 * Skipped without DATABASE_URL (the sibling DB-backed suites' convention).
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import Fastify from "fastify";
import { and, eq, inArray, sql } from "drizzle-orm";
import { signJWT } from "@aivo/security";
import {
  LEAD_HANDOFF_EVENT_TYPE,
  LEAD_HANDOFF_SOURCE_SERVICE,
  adaptiveEventOutbox,
  adminAuditLog,
  backfillIntakeLeads,
  closeDb,
  contactSubmissions,
  createDb,
  drainAdaptiveOutboxOnce,
  leadHandoffIdempotencyKey,
  leadSubmissions,
  requeueStaleDeliveries,
} from "@aivo/db";
import { requirePlatformActor } from "../src/lib/namespace-guards.js";
import { registerLeadRoutes } from "../src/routes/leads.js";
import { ADMIN_SVC_SOURCE, createAdminOutboxDeliver } from "../src/lib/operations.js";
import { deliverLeadToCrmDetailed, signCrmPayload, type NormalizedLead } from "../src/lib/crm-webhook.js";
import type { Logger } from "@aivo/observability";

const url = process.env.DATABASE_URL;
const SKIP = !url;

const SALES_SUB = "c1200000-0000-4000-8000-00000000aa01";
const ADMIN_SUB = "c1200000-0000-4000-8000-00000000aa02";
const PARENT_SUB = "c1200000-0000-4000-8000-00000000aa03";
const DISTRICT_SUB = "c1200000-0000-4000-8000-00000000aa04";
const MARKETING_SUB = "c1200000-0000-4000-8000-00000000aa05";

const quiet: Logger = { info() {}, warn() {}, error() {}, debug() {} } as unknown as Logger;

async function bearer(claims: Record<string, unknown>) {
  return { authorization: `Bearer ${await signJWT(claims as never)}` };
}

async function bootIntake(db: unknown) {
  // The comms-svc public intake — the handlers apps/web/src/app/api/marketing/enquiry forwards to.
  const { registerNotificationRoutes } = await import("../../comms-svc/src/routes/notifications.js");
  const app = Fastify({ logger: false });
  registerNotificationRoutes(app, db);
  await app.ready();
  return app;
}

async function bootSales(db: unknown) {
  const app = Fastify({ logger: false });
  await app.register(async (platform) => {
    platform.addHook("preHandler", requirePlatformActor);
    registerLeadRoutes(platform, db);
  });
  await app.ready();
  return app;
}

test("C12 journey: intake → real DB → sales queue → durable CRM handoff → backfill", { skip: SKIP }, async (t) => {
  const db = createDb(url!);
  const intake = await bootIntake(db);
  const sales = await bootSales(db);
  const run = crypto.randomUUID().slice(0, 8);
  const email = (tag: string) => `c12-${run}-${tag}@district.test`;
  const leadIds: string[] = [];
  const contactIds: string[] = [];
  const savedEnv = { url: process.env.CRM_WEBHOOK_URL, secret: process.env.CRM_WEBHOOK_SECRET };
  delete process.env.CRM_WEBHOOK_URL;
  delete process.env.CRM_WEBHOOK_SECRET;

  const salesAuth = await bearer({ sub: SALES_SUB, role: "SALES", email: "sales@aivo.dev", name: "Sam Sales" });
  const adminAuth = await bearer({ sub: ADMIN_SUB, role: "PLATFORM_ADMIN", email: "ops@aivo.dev" });
  const parentAuth = await bearer({ sub: PARENT_SUB, role: "PARENT", email: "parent@aivo.dev", tenantId: "t_demo" });
  const districtAuth = await bearer({ sub: DISTRICT_SUB, role: "DISTRICT_ADMIN", email: "da@district.test", tenantId: "t_1" });
  const marketingAuth = await bearer({ sub: MARKETING_SUB, role: "MARKETING", email: "mkt@aivo.dev" });

  const submit = (path: string, payload: Record<string, unknown>) =>
    intake.inject({ method: "POST", url: path, payload });
  const list = (query: string, headers = salesAuth) =>
    sales.inject({ method: "GET", url: `/api/admin-svc/leads${query}`, headers });
  const leadRow = async (id: string) =>
    (await db.select().from(leadSubmissions).where(eq(leadSubmissions.id, id)).limit(1))[0]!;
  const outboxRow = async (leadId: string) =>
    (
      await db
        .select()
        .from(adaptiveEventOutbox)
        .where(eq(adaptiveEventOutbox.idempotencyKey, leadHandoffIdempotencyKey(leadId)))
        .limit(1)
    )[0]!;
  const track = (r: { leadId: string; contactId: string }) => {
    leadIds.push(r.leadId);
    contactIds.push(r.contactId);
  };

  try {
    // ── A. Submit each kind through the real intake; one receipt, one lead, one handoff each ──
    const keyDiscovery = `${run}-${crypto.randomUUID()}`;
    const discoveryBody = {
      name: "Jordan Ellis",
      email: email("discovery"),
      company: "Lincoln Unified School District",
      role: "district",
      message: "Exploring a readiness pilot.",
      source: "discovery_page",
      idempotencyKey: keyDiscovery,
    };
    const first = await submit("/api/comms/public/demo-request", discoveryBody);
    assert.equal(first.statusCode, 200, first.body);
    const receipt = first.json() as { reference: string; duplicate: boolean };
    assert.equal(receipt.duplicate, false);
    assert.match(receipt.reference, /^AIVO-[0-9A-F]{8}$/);

    // Duplicate click / lost response: same key, same payload → the ORIGINAL reference.
    const replay = await submit("/api/comms/public/demo-request", discoveryBody);
    assert.equal(replay.statusCode, 200, replay.body);
    assert.deepEqual(replay.json(), { success: true, reference: receipt.reference, duplicate: true });

    // Edited after an ambiguous failure: same key, changed payload → 409 + correction path.
    const changed = await submit("/api/comms/public/demo-request", { ...discoveryBody, message: "Edited pilot scope" });
    assert.equal(changed.statusCode, 409, changed.body);
    assert.deepEqual(changed.json(), {
      error: "idempotency_conflict",
      reference: receipt.reference,
      correction: "resubmit_with_new_key",
    });

    const keyPartner = `${run}-${crypto.randomUUID()}`;
    const partner = await submit("/api/comms/public/partner-enquiry", {
      name: "Priya Foundation",
      email: email("partner"),
      company: "Bright Futures Foundation",
      role: "foundation",
      message: "Co-funding a district cohort.",
      source: "partner_enquiry_page",
      idempotencyKey: keyPartner,
    });
    assert.equal(partner.statusCode, 200, partner.body);
    const partnerReceipt = partner.json() as { reference: string };

    const receipts = await db
      .select()
      .from(contactSubmissions)
      .where(inArray(contactSubmissions.idempotencyKey, [keyDiscovery, keyPartner]));
    assert.equal(receipts.length, 2, "one receipt per key — the 409 and the replay wrote nothing");
    const leads = await db
      .select()
      .from(leadSubmissions)
      .where(inArray(leadSubmissions.contactSubmissionId, receipts.map((r) => r.id)));
    assert.equal(leads.length, 2, "exactly one canonical lead per receipt");
    const discoveryLead = leads.find((l) => l.reference === receipt.reference)!;
    const partnerLead = leads.find((l) => l.reference === partnerReceipt.reference)!;
    assert.equal(discoveryLead.type, "discovery");
    assert.equal(partnerLead.type, "partner");
    assert.equal(discoveryLead.message, "Exploring a readiness pilot.", "the original submission wins");
    assert.equal(discoveryLead.handoffStatus, "pending");
    assert.equal(discoveryLead.status, "new");
    assert.equal(discoveryLead.ownerId, null);
    for (const r of receipts) {
      assert.ok(r.requestFingerprint, "receipt carries the normalized fingerprint");
      contactIds.push(r.id);
    }
    leadIds.push(discoveryLead.id, partnerLead.id);
    for (const l of leads) {
      const ob = await outboxRow(l.id);
      assert.ok(ob, "handoff event committed with the lead");
      assert.equal(ob.status, "pending");
      assert.equal(ob.eventType, LEAD_HANDOFF_EVENT_TYPE);
      assert.equal(ob.sourceService, LEAD_HANDOFF_SOURCE_SERVICE);
      assert.equal(ADMIN_SVC_SOURCE, LEAD_HANDOFF_SOURCE_SERVICE, "admin-svc's own drain picks it up");
      assert.equal((ob.payload as { leadId: string }).leadId, l.id);
    }
    // Nothing on this path names a learner.
    for (const col of Object.keys(discoveryLead)) assert.doesNotMatch(col, /learner|child|student/i);

    // ── B. Authorization: only PLATFORM_ADMIN / SALES read the queue ──
    assert.equal((await sales.inject({ method: "GET", url: "/api/admin-svc/leads" })).statusCode, 401);
    assert.equal((await list("", parentAuth)).statusCode, 403);
    assert.equal((await list("", districtAuth)).statusCode, 403, "an org admin cannot browse business leads");
    assert.equal((await list("", marketingAuth)).statusCode, 403, "platform role without lead access");
    assert.equal((await list(`?reference=${receipt.reference}`, districtAuth)).statusCode, 403);
    assert.equal(
      (await sales.inject({ method: "GET", url: `/api/admin-svc/leads/${discoveryLead.id}`, headers: districtAuth })).statusCode,
      403,
    );
    assert.equal((await list("", adminAuth)).statusCode, 200);

    // ── C. List visibility: each reference once; type / reference / handoff filters ──
    const all = (await list(`?search=c12-${run}-&pageSize=200`)).json() as { leads: Array<Record<string, unknown>>; total: number };
    assert.equal(all.total, 2);
    assert.equal(all.leads.filter((l) => l.reference === receipt.reference).length, 1, "the same reference appears once");
    assert.equal(all.leads.filter((l) => l.reference === partnerReceipt.reference).length, 1);

    const onlyDiscovery = (await list(`?type=discovery&search=c12-${run}-`)).json() as { leads: Array<{ type: string }> };
    assert.deepEqual(onlyDiscovery.leads.map((l) => l.type), ["discovery"]);
    const onlyPartner = (await list(`?type=partner&search=c12-${run}-`)).json() as { leads: Array<{ type: string }> };
    assert.deepEqual(onlyPartner.leads.map((l) => l.type), ["partner"]);

    const byRef = (await list(`?reference=${receipt.reference.toLowerCase()}`)).json() as { leads: Array<{ id: string; reference: string }>; total: number };
    assert.equal(byRef.total, 1);
    assert.equal(byRef.leads[0]!.id, discoveryLead.id);
    const bySearchRef = (await list(`?search=${receipt.reference.slice(5)}`)).json() as { leads: Array<{ id: string }> };
    assert.ok(bySearchRef.leads.some((l) => l.id === discoveryLead.id), "free-text search matches the reference");

    const pendingHandoff = (await list(`?handoff=pending&search=c12-${run}-`)).json() as { total: number };
    assert.equal(pendingHandoff.total, 2);

    // ── D. Assign the working owner; owner filters; audited ──
    const assign = await sales.inject({
      method: "PATCH",
      url: `/api/admin-svc/leads/${discoveryLead.id}/owner`,
      headers: salesAuth,
      payload: { ownerId: "me" },
    });
    assert.equal(assign.statusCode, 200, assign.body);
    assert.deepEqual(assign.json(), { success: true, id: discoveryLead.id, ownerId: SALES_SUB, ownerEmail: "sales@aivo.dev" });
    const mine = (await list(`?owner=me&search=c12-${run}-`)).json() as { leads: Array<{ id: string }> };
    assert.deepEqual(mine.leads.map((l) => l.id), [discoveryLead.id]);
    const unassigned = (await list(`?owner=unassigned&search=c12-${run}-`)).json() as { leads: Array<{ id: string }> };
    assert.deepEqual(unassigned.leads.map((l) => l.id), [partnerLead.id]);
    assert.equal((await sales.inject({ method: "PATCH", url: `/api/admin-svc/leads/${discoveryLead.id}/owner`, headers: districtAuth, payload: { ownerId: "me" } })).statusCode, 403);
    assert.equal((await sales.inject({ method: "PATCH", url: `/api/admin-svc/leads/${discoveryLead.id}/owner`, headers: salesAuth, payload: { ownerId: 42 } })).statusCode, 400);
    const assignedAudit = await db
      .select({ action: adminAuditLog.action })
      .from(adminAuditLog)
      .where(and(eq(adminAuditLog.resourceId, discoveryLead.id), eq(adminAuditLog.action, "lead.assigned")));
    assert.equal(assignedAudit.length, 1);

    // ── E. Forward-only lifecycle from the assigned operator ──
    const patchStatus = (status: string) =>
      sales.inject({ method: "PATCH", url: `/api/admin-svc/leads/${discoveryLead.id}/status`, headers: salesAuth, payload: { status } });
    assert.equal((await patchStatus("contacted")).statusCode, 200);
    assert.equal((await patchStatus("qualified")).statusCode, 200);
    assert.equal((await patchStatus("new")).statusCode, 422, "no going backwards");
    assert.equal((await patchStatus("won")).statusCode, 200);
    assert.equal((await patchStatus("pilot")).statusCode, 422, "won is terminal");
    const detail = (await sales.inject({ method: "GET", url: `/api/admin-svc/leads/${discoveryLead.id}`, headers: salesAuth })).json() as { lead: Record<string, unknown> };
    assert.equal(detail.lead.status, "won");
    assert.equal(detail.lead.ownerId, SALES_SUB);
    assert.equal(detail.lead.reference, receipt.reference);
    assert.equal(detail.lead.handoffStatus, "pending", "delivery state is visible next to the lead");

    // ── F. Durable CRM handoff through the REAL outbox drain and the REAL signed delivery ──
    const crmCalls: Array<{ headers: Record<string, string>; body: string }> = [];
    let crmMode: "429" | "outage" | "ok" | "400" = "429";
    const fakeFetch = (async (_input: unknown, init?: RequestInit) => {
      crmCalls.push({ headers: { ...(init?.headers as Record<string, string>) }, body: String(init?.body) });
      if (crmMode === "outage") throw new TypeError("fetch failed: ECONNREFUSED");
      const status = crmMode === "429" ? 429 : crmMode === "400" ? 400 : 200;
      return new Response(status === 200 ? '{"ok":true}' : '{"error":"x"}', { status });
    }) as unknown as typeof fetch;
    const drainLog = { info() {}, warn() {} };
    const deliverWithCrm = createAdminOutboxDeliver(db, drainLog, {
      leadHandoff: { deliver: (lead: NormalizedLead, log: Logger) => deliverLeadToCrmDetailed(lead, log, { fetchImpl: fakeFetch }) },
    });
    // Simulated clock for backoff: never behind the real clock (route-side
    // writes such as the retry endpoint stamp real time), jumps ahead on advance().
    let clock = Date.now();
    const nowMs = () => Math.max(clock, Date.now());
    // Scoped to this journey's own handoff rows: the C12 suites share one
    // queue and node --test runs files in parallel, so an unscoped drain here
    // would claim (and deliver) rows another file has just written.
    const drain = () =>
      drainAdaptiveOutboxOnce(db, {
        sourceService: ADMIN_SVC_SOURCE,
        claimLeaseMs: 5 * 60_000,
        deliver: deliverWithCrm,
        log: drainLog,
        now: () => new Date(nowMs()),
        batchSize: 50,
        idempotencyKeys: leadIds.map(leadHandoffIdempotencyKey),
      });
    const advance = (ms: number) => (clock = nowMs() + ms);

    // With the CRM disabled the drain marks the leads skipped — and the queue keeps working.
    let stats = await drain();
    assert.equal(stats.delivered >= 2, true, `both handoffs drained: ${JSON.stringify(stats)}`);
    assert.equal(crmCalls.length, 0, "no CRM configured → no call");
    assert.equal((await leadRow(discoveryLead.id)).handoffStatus, "skipped");
    assert.equal((await leadRow(partnerLead.id)).handoffStatus, "skipped");
    assert.equal((await list(`?handoff=skipped&search=c12-${run}-`)).json().total, 2, "still in the queue");

    // Operator enables the CRM later and replays: skipped → pending, then a 429 and an outage retry with backoff.
    process.env.CRM_WEBHOOK_URL = "https://crm.example.test/hooks/aivo";
    process.env.CRM_WEBHOOK_SECRET = "c12-test-secret";
    const retry1 = await sales.inject({ method: "POST", url: `/api/admin-svc/leads/${discoveryLead.id}/handoff/retry`, headers: salesAuth });
    assert.equal(retry1.statusCode, 200, retry1.body);
    assert.deepEqual(retry1.json(), { success: true, id: discoveryLead.id, handoffStatus: "pending", outbox: "requeued" });
    assert.equal((await sales.inject({ method: "POST", url: `/api/admin-svc/leads/${discoveryLead.id}/handoff/retry`, headers: salesAuth })).statusCode, 409, "already pending");

    crmMode = "429";
    stats = await drain();
    assert.equal(stats.retried, 1, JSON.stringify(stats));
    let lead = await leadRow(discoveryLead.id);
    assert.equal(lead.handoffStatus, "failed");
    assert.equal(lead.handoffAttempts, 1);
    assert.equal(lead.handoffLastError, "crm responded 429");
    assert.equal((await outboxRow(discoveryLead.id)).status, "failed");
    assert.equal((await list(`?handoff=failed&search=c12-${run}-`)).json().total, 1, "recoverable state visible in the queue");

    crmMode = "outage";
    advance(60 * 60_000);
    stats = await drain();
    assert.equal(stats.retried, 1, JSON.stringify(stats));
    lead = await leadRow(discoveryLead.id);
    assert.equal(lead.handoffStatus, "failed");
    assert.equal(lead.handoffAttempts, 2);
    assert.match(String(lead.handoffLastError), /ECONNREFUSED/);

    crmMode = "ok";
    advance(24 * 60 * 60_000);
    stats = await drain();
    assert.equal(stats.delivered, 1, JSON.stringify(stats));
    lead = await leadRow(discoveryLead.id);
    assert.equal(lead.handoffStatus, "delivered");
    assert.ok(lead.handoffDeliveredAt);
    assert.equal(lead.handoffLastError, null);
    assert.equal((await outboxRow(discoveryLead.id)).status, "delivered");
    const delivered = crmCalls.at(-1)!;
    assert.equal(delivered.headers["idempotency-key"], discoveryLead.id);
    assert.equal(delivered.headers["x-aivo-signature"], signCrmPayload(delivered.body, "c12-test-secret"), "HMAC over the exact body");
    const sent = JSON.parse(delivered.body) as { event: string; lead: Record<string, unknown> };
    assert.equal(sent.event, "lead.created");
    assert.equal(sent.lead.type, "discovery");
    assert.equal(sent.lead.id, discoveryLead.id);
    for (const k of Object.keys(sent.lead)) assert.doesNotMatch(k, /learner|child|student/i);
    assert.equal(crmCalls.length, 3, "429 + outage + success");
    assert.equal((await sales.inject({ method: "POST", url: `/api/admin-svc/leads/${discoveryLead.id}/handoff/retry`, headers: salesAuth })).statusCode, 409, "already delivered");

    // Queue replay of a delivered lead: the handler is idempotent — no second CRM call.
    await db
      .update(adaptiveEventOutbox)
      .set({ status: "pending", nextAttemptAt: new Date(nowMs()) })
      .where(eq(adaptiveEventOutbox.idempotencyKey, leadHandoffIdempotencyKey(discoveryLead.id)));
    stats = await drain();
    assert.equal(stats.delivered, 1);
    assert.equal(crmCalls.length, 3, "replay made no CRM call");
    assert.equal((await leadRow(discoveryLead.id)).handoffAttempts, 3);

    // Worker crash: the partner handoff was claimed (delivering) and the worker died; the lease
    // expires, the row is requeued and delivered — the lead is never lost.
    const retry2 = await sales.inject({ method: "POST", url: `/api/admin-svc/leads/${partnerLead.id}/handoff/retry`, headers: salesAuth });
    assert.equal(retry2.statusCode, 200, retry2.body);
    await db
      .update(adaptiveEventOutbox)
      .set({ status: "delivering", nextAttemptAt: new Date(nowMs() - 1000) })
      .where(eq(adaptiveEventOutbox.idempotencyKey, leadHandoffIdempotencyKey(partnerLead.id)));
    assert.equal((await drain()).claimed, 0, "a live claim is not re-claimed");
    const requeued = await requeueStaleDeliveries(db, ADMIN_SVC_SOURCE, {
      now: () => new Date(nowMs()),
      idempotencyKeys: leadIds.map(leadHandoffIdempotencyKey),
    });
    assert.ok(requeued >= 1, "expired lease requeued");
    stats = await drain();
    assert.equal(stats.delivered, 1);
    assert.equal((await leadRow(partnerLead.id)).handoffStatus, "delivered");
    assert.equal(JSON.parse(crmCalls.at(-1)!.body).lead.type, "partner");

    // Dead letter: a 4xx is a configuration defect — dead-letters at once, visible to the operator,
    // replayable from the queue.
    const third = await submit("/api/comms/public/demo-request", {
      name: "Casey Brook",
      email: email("deadletter"),
      company: "Harbor Charter Network",
      role: "school",
      source: "discovery_page",
      idempotencyKey: `${run}-${crypto.randomUUID()}`,
    });
    assert.equal(third.statusCode, 200, third.body);
    const thirdRef = (third.json() as { reference: string }).reference;
    const [thirdLead] = await db.select().from(leadSubmissions).where(eq(leadSubmissions.reference, thirdRef));
    track({ leadId: thirdLead!.id, contactId: thirdLead!.contactSubmissionId! });
    crmMode = "400";
    stats = await drain();
    assert.equal(stats.deadLettered, 1, JSON.stringify(stats));
    assert.equal((await leadRow(thirdLead!.id)).handoffStatus, "dead_letter");
    assert.equal((await outboxRow(thirdLead!.id)).status, "dead_letter");
    const summary = (await sales.inject({ method: "GET", url: "/api/admin-svc/leads/handoff/summary", headers: salesAuth })).json() as {
      crmConfigured: boolean;
      needsAttention: number;
      byStatus: Record<string, number>;
      byType: Record<string, Record<string, number>>;
    };
    assert.equal(summary.crmConfigured, true);
    assert.ok(summary.needsAttention >= 1);
    assert.ok((summary.byType.discovery?.dead_letter ?? 0) >= 1);
    assert.equal((await sales.inject({ method: "GET", url: "/api/admin-svc/leads/handoff/summary", headers: districtAuth })).statusCode, 403);
    const dl = (await list(`?handoff=dead_letter&search=c12-${run}-`)).json() as { leads: Array<{ id: string }> };
    assert.deepEqual(dl.leads.map((l) => l.id), [thirdLead!.id]);
    const retry3 = await sales.inject({ method: "POST", url: `/api/admin-svc/leads/${thirdLead!.id}/handoff/retry`, headers: adminAuth });
    assert.equal(retry3.statusCode, 200, retry3.body);
    assert.equal((await outboxRow(thirdLead!.id)).status, "pending");
    crmMode = "ok";
    stats = await drain();
    assert.equal(stats.delivered, 1);
    assert.equal((await leadRow(thirdLead!.id)).handoffStatus, "delivered");
    const retriedAudit = await db
      .select({ action: adminAuditLog.action })
      .from(adminAuditLog)
      .where(and(eq(adminAuditLog.resourceId, thirdLead!.id), eq(adminAuditLog.action, "lead.handoff_retried")));
    assert.equal(retriedAudit.length, 1);

    // CSV export carries the reference, owner and handoff state.
    const csv = await sales.inject({ method: "GET", url: `/api/admin-svc/leads/export.csv?reference=${receipt.reference}`, headers: salesAuth });
    assert.equal(csv.statusCode, 200);
    const [header, row] = csv.body.split("\n");
    assert.equal(header, "id,type,name,email,company,source,status,createdAt,reference,ownerEmail,handoffStatus");
    assert.ok(row!.includes(receipt.reference) && row!.includes("sales@aivo.dev") && row!.endsWith("delivered"));

    // ── G. Historical backfill: one lead per old receipt, references filled, rerun creates nothing ──
    const legacyDemoId = crypto.randomUUID();
    const legacyPartnerId = crypto.randomUUID();
    const legacyContactId = crypto.randomUUID();
    await db.insert(contactSubmissions).values([
      { id: legacyDemoId, type: "demo_request", name: "Legacy Demo", email: email("legacy-demo"), company: "Old District", role: "district", source: "website" },
      { id: legacyPartnerId, type: "partner_enquiry", name: "Legacy Partner", email: email("legacy-partner"), reference: `AIVO-${legacyPartnerId.slice(0, 8).toUpperCase()}`, source: "website" },
      { id: legacyContactId, type: "contact", name: "Plain Contact", email: email("legacy-contact"), message: "hello", source: "website" },
    ]);
    contactIds.push(legacyDemoId, legacyPartnerId, legacyContactId);
    const before = await db
      .select({ n: sql<number>`count(*)` })
      .from(leadSubmissions)
      .where(inArray(leadSubmissions.contactSubmissionId, [legacyDemoId, legacyPartnerId, legacyContactId]));
    assert.equal(Number(before[0]!.n), 0);

    const firstRun = await backfillIntakeLeads(db, { batchSize: 1 });
    assert.ok(firstRun.created >= 2, JSON.stringify(firstRun));
    const mapped = await db
      .select()
      .from(leadSubmissions)
      .where(inArray(leadSubmissions.contactSubmissionId, [legacyDemoId, legacyPartnerId, legacyContactId]));
    assert.equal(mapped.length, 2, "enquiry receipts mapped; the plain contact is not a sales lead");
    for (const m of mapped) leadIds.push(m.id);
    const mappedDemo = mapped.find((m) => m.contactSubmissionId === legacyDemoId)!;
    assert.equal(mappedDemo.type, "discovery");
    assert.equal(mappedDemo.reference, `AIVO-${legacyDemoId.slice(0, 8).toUpperCase()}`);
    assert.equal(mappedDemo.handoffStatus, "not_requested", "historical rows are not pushed to the CRM unasked");
    const [legacyDemoRow] = await db.select({ reference: contactSubmissions.reference }).from(contactSubmissions).where(eq(contactSubmissions.id, legacyDemoId));
    assert.equal(legacyDemoRow!.reference, mappedDemo.reference, "the visitor's receipt now matches the queue");
    assert.equal(mapped.find((m) => m.contactSubmissionId === legacyPartnerId)!.type, "partner");
    assert.equal((await list(`?reference=${mappedDemo.reference}`)).json().total, 1, "backfilled lead is visible to sales");

    const secondRun = await backfillIntakeLeads(db, { batchSize: 1 });
    assert.equal(secondRun.created, 0, "rerun is a no-op");
    const after = await db
      .select({ n: sql<number>`count(*)` })
      .from(leadSubmissions)
      .where(inArray(leadSubmissions.contactSubmissionId, [legacyDemoId, legacyPartnerId, legacyContactId]));
    assert.equal(Number(after[0]!.n), 2, "no duplicates after a rerun");

    // A backfilled lead can be handed off later by the operator (not_requested → enqueued).
    const retry4 = await sales.inject({ method: "POST", url: `/api/admin-svc/leads/${mappedDemo.id}/handoff/retry`, headers: salesAuth });
    assert.equal(retry4.statusCode, 200, retry4.body);
    assert.equal((retry4.json() as { outbox: string }).outbox, "enqueued");
    stats = await drain();
    assert.equal(stats.delivered, 1);
    assert.equal((await leadRow(mappedDemo.id)).handoffStatus, "delivered");
  } finally {
    process.env.CRM_WEBHOOK_URL = savedEnv.url;
    process.env.CRM_WEBHOOK_SECRET = savedEnv.secret;
    if (savedEnv.url === undefined) delete process.env.CRM_WEBHOOK_URL;
    if (savedEnv.secret === undefined) delete process.env.CRM_WEBHOOK_SECRET;
    t.diagnostic(`cleanup: ${leadIds.length} leads, ${contactIds.length} receipts`);
    if (leadIds.length > 0) {
      await db.delete(adaptiveEventOutbox).where(inArray(adaptiveEventOutbox.idempotencyKey, leadIds.map(leadHandoffIdempotencyKey)));
      await db.delete(leadSubmissions).where(inArray(leadSubmissions.id, leadIds));
    }
    if (contactIds.length > 0) await db.delete(contactSubmissions).where(inArray(contactSubmissions.id, contactIds));
    await intake.close();
    await sales.close();
    await closeDb(db);
  }
});
