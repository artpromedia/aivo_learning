/**
 * RT-08 (round 2, workstream S1) — the sales workflow in admin-svc,
 * DB-backed against real Postgres, with billing-svc's REAL internal routes
 * (seat-pool provision + pilot provision) booted in-process as the
 * service-to-service target.
 *
 * Covers: deal → quote v1 → v2 supersedes → issue with/without step-up →
 * accept → authorize → fulfillment steps (a transient billing failure that
 * exhausts its attempts, a step waiting on a human), a failed step retried
 * alone, idempotent replay and key reuse, redelivery no-ops, typed
 * capability denials, cross-lead isolation, cursor pagination, quote
 * immutability and authorization guards in the database, audit-failure
 * rollback and fail-closed reads.
 *
 * Set S1_FIXTURE_DIR to capture server-produced payloads as JSON files.
 */
import { test, after } from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { PLAN_CATALOG, PLAN_CATALOG_VERSION } from "@aivo/billing-entitlements";

const SKIP = !process.env.DATABASE_URL;
const FIXTURE_DIR = process.env.S1_FIXTURE_DIR;
const FAIL_MARKER = "s1-fail-audit";
const SERVICE_TOKEN = "s1-internal-service-token";

function capture(name: string, res: { statusCode: number; json: () => unknown }) {
  if (!FIXTURE_DIR) return;
  mkdirSync(FIXTURE_DIR, { recursive: true });
  writeFileSync(
    path.join(FIXTURE_DIR, `${name}.json`),
    JSON.stringify({ status: res.statusCode, body: res.json() }, null, 2) + "\n",
  );
}

const brokenDb: any = new Proxy(
  {},
  {
    get: () => () => {
      throw new Error("db down");
    },
  },
);

const PASSWORD_HASH =
  "$argon2id$v=19$m=65536,t=3,p=4$AAAAAAAAAAAAAAAAAAAAAA$AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA";

/** A future term that validates today: next year, Aug 1 → Jul 31 (12 months). */
function futureTerm() {
  const y = new Date().getUTCFullYear() + 1;
  return { termStart: `${y}-08-01`, termEnd: `${y + 1}-07-31` };
}

let shared: Awaited<ReturnType<typeof boot>> | null = null;

async function boot() {
  process.env.INTERNAL_SERVICE_TOKEN = SERVICE_TOKEN;
  // The first-admin invite email goes nowhere in tests (the invite is still persisted).
  process.env.COMMS_SVC_URL = "http://127.0.0.1:9";
  const Fastify = (await import("fastify")).default;
  const { provisionTestDatabase, users } = await import("@aivo/db");
  const { sql } = await import("drizzle-orm");
  const { signJWT } = await import("@aivo/security");
  const { ensureStubIdentity } = await import("./step-up-stub.js");
  await ensureStubIdentity();
  const { registerSalesRoutes } = await import("../src/routes/sales.js");
  const { registerCollaborationLimitRoutes } = await import("../src/routes/collaboration-limits.js");
  const { registerPlatformReceiptRoutes } = await import("../src/routes/platform-receipts.js");
  const { db, teardown } = await provisionTestDatabase();

  await db.execute(
    sql.raw(`
      CREATE OR REPLACE FUNCTION s1_test_fail_audit() RETURNS trigger AS $$
      BEGIN
        IF NEW.details::text LIKE '%${FAIL_MARKER}%' THEN
          RAISE EXCEPTION 's1 test: audit store unavailable';
        END IF;
        RETURN NEW;
      END $$ LANGUAGE plpgsql;
      DROP TRIGGER IF EXISTS s1_test_fail_audit ON admin_audit_log;
      CREATE TRIGGER s1_test_fail_audit BEFORE INSERT ON admin_audit_log
        FOR EACH ROW EXECUTE FUNCTION s1_test_fail_audit();
    `),
  );

  const app = Fastify({ logger: false });
  registerSalesRoutes(app, db);
  registerCollaborationLimitRoutes(app, db);
  registerPlatformReceiptRoutes(app, db);
  await app.ready();

  // billing-svc's real internal routes, in-process, as the s2s target.
  const { registerSalesSeatPoolRoutes } = await import("../../billing-svc/src/routes/sales-seat-pool.js");
  const { registerPilotProvisioningRoutes } = await import("../../billing-svc/src/routes/pilot-provisioning.js");
  const billingApp = Fastify({ logger: false });
  registerSalesSeatPoolRoutes(billingApp, db);
  registerPilotProvisioningRoutes(billingApp, db);
  await billingApp.listen({ port: 0, host: "127.0.0.1" });
  billingApp.server.unref();
  const billingUrl = `http://127.0.0.1:${(billingApp.server.address() as { port: number }).port}`;
  // identity-svc's real internal tenant-creation route, in-process, for new customers.
  const { registerInternalSalesTenantRoutes } = await import("../../identity-svc/src/routes/internal-sales-tenants.js");
  const identityApp = Fastify({ logger: false });
  registerInternalSalesTenantRoutes(identityApp, db);
  await identityApp.listen({ port: 0, host: "127.0.0.1" });
  identityApp.server.unref();
  const identityUrl = `http://127.0.0.1:${(identityApp.server.address() as { port: number }).port}`;

  const mkUser = async (role: string, name: string) => {
    const [u] = await db
      .insert(users)
      .values({
        email: `s1-${role.toLowerCase()}-${Date.now()}-${Math.random().toString(16).slice(2, 8)}@aivo.dev`,
        name,
        role,
        passwordHash: PASSWORD_HASH,
      } as any)
      .returning();
    const token = await signJWT({ sub: u.id, role, email: u.email, name } as any);
    return { user: u, auth: { authorization: `Bearer ${token}` } };
  };
  const sales = await mkUser("SALES", "Sam Seller");
  const finance = await mkUser("FINANCE", "Fran Finance");
  const admin = await mkUser("PLATFORM_ADMIN", "Wren Operator");
  const marketing = await mkUser("MARKETING", "Mo Marketer");
  const districtToken = await signJWT({
    sub: crypto.randomUUID(),
    role: "DISTRICT_ADMIN",
    tenantId: crypto.randomUUID(),
  } as any);
  const stepUp = (scope: string) =>
    signJWT({ purpose: "step-up", token_use: "step_up", scope } as any, "5m");

  return {
    app,
    billingApp,
    billingUrl,
    identityApp,
    identityUrl,
    db,
    teardown,
    sales,
    finance,
    admin,
    marketing,
    districtAuth: { authorization: `Bearer ${districtToken}` },
    stepUp,
  };
}

async function shared_() {
  if (!shared) shared = await boot();
  return shared;
}

after(async () => {
  if (shared) {
    await shared.app.close();
    await shared.billingApp.close();
    await shared.identityApp.close();
    await shared.teardown();
  }
});

async function makeLead(db: any, over: Record<string, unknown> = {}) {
  const { leadSubmissions } = await import("@aivo/db");
  const [lead] = await db
    .insert(leadSubmissions)
    .values({
      type: "discovery",
      name: "Dana Rivera",
      email: `dana-${Date.now()}-${Math.random().toString(16).slice(2, 6)}@riverside.example`,
      company: "Riverside Unified",
      role: "Director of Curriculum",
      status: "qualified",
      ...over,
    } as any)
    .returning();
  return lead;
}

async function makeTenant(db: any) {
  const { tenants } = await import("@aivo/db");
  const [t] = await db
    .insert(tenants)
    .values({ name: `s1-customer-${Date.now()}-${Math.random().toString(16).slice(2, 6)}`, type: "B2B_DISTRICT" } as any)
    .returning();
  return t;
}

/** Real billing transport, with optional injected failures per step. */
async function billingTransport(billingUrl: string, faults: { entitlements?: number; seatPool?: number } = {}) {
  const { defaultSalesBillingTransport } = await import("../src/lib/sales/fulfillment.js");
  const real = defaultSalesBillingTransport({ baseUrl: billingUrl });
  const calls = { seatPool: 0, entitlements: 0 };
  const left = { entitlements: faults.entitlements ?? 0, seatPool: faults.seatPool ?? 0 };
  const transport = {
    async provisionSeatPool(req: any) {
      calls.seatPool += 1;
      if (left.seatPool > 0) {
        left.seatPool -= 1;
        return { ok: false as const, status: 503, error: "http_503", code: "temporarily_unavailable", retryable: true };
      }
      return real.provisionSeatPool(req);
    },
    async provisionEntitlement(req: any) {
      calls.entitlements += 1;
      if (left.entitlements > 0) {
        left.entitlements -= 1;
        return { ok: false as const, status: 503, error: "http_503", code: "temporarily_unavailable", retryable: true };
      }
      return real.provisionEntitlement(req);
    },
  };
  return { transport, calls, left };
}

/** Drain this order's fulfillment rows until none is due (no backoff). */
async function drainOrder(db: any, orderId: string, billing: any, maxRounds = 12, identity?: any) {
  const { adaptiveEventOutbox, drainAdaptiveOutboxOnce } = await import("@aivo/db");
  const { and, eq, inArray, sql } = await import("drizzle-orm");
  const { deliverSalesFulfillmentStep } = await import("../src/lib/sales/fulfillment.js");
  for (let i = 0; i < maxRounds; i += 1) {
    const rows = await db
      .select({ key: adaptiveEventOutbox.idempotencyKey })
      .from(adaptiveEventOutbox)
      .where(
        and(
          eq(adaptiveEventOutbox.eventType, "sales.fulfillment.step"),
          sql`${adaptiveEventOutbox.payload}->>'orderId' = ${orderId}`,
          inArray(adaptiveEventOutbox.status, ["pending", "failed"]),
        ),
      );
    if (rows.length === 0) return;
    await drainAdaptiveOutboxOnce(db, {
      sourceService: "admin-svc",
      idempotencyKeys: rows.map((r: any) => r.key),
      backoffBaseMs: 0,
      deliver: (row) => deliverSalesFulfillmentStep(db, row, { billing, identity }),
    });
  }
}

/** Match a database error raised under drizzle's "Failed query" wrapper. */
const dbError = (re: RegExp) => (e: unknown) => re.test(String((e as any)?.cause?.message ?? '') + String((e as any)?.message ?? ''));

const stepState = (order: any) =>
  Object.fromEntries(order.fulfillment.map((f: any) => [f.step, f.state]));

// ── reads, denials, price options ───────────────────────────────────────

test("S1: capability denials are typed; customer roles and missing tokens are refused", { skip: SKIP }, async () => {
  const { app, marketing, finance, sales, districtAuth } = await shared_();
  const anon = await app.inject({ method: "GET", url: "/api/admin-svc/sales/price-options" });
  assert.equal(anon.statusCode, 401);
  assert.equal(anon.json().error, "missing_bearer_token");

  const mkt = await app.inject({ method: "GET", url: "/api/admin-svc/sales/price-options", headers: marketing.auth });
  assert.equal(mkt.statusCode, 403);
  capture("price-options.403-capability", mkt);
  assert.deepEqual(mkt.json(), {
    error: "forbidden",
    code: "capability_required",
    required_capability: "sales.read",
    reason: "missing_permission",
  });

  const district = await app.inject({ method: "GET", url: "/api/admin-svc/sales/price-options", headers: districtAuth });
  assert.equal(district.statusCode, 403);
  assert.equal(district.json().reason, "not_platform_role");

  // Finance reads but cannot open deals or draft quotes…
  const finRead = await app.inject({ method: "GET", url: "/api/admin-svc/sales/price-options", headers: finance.auth });
  assert.equal(finRead.statusCode, 200);
  const finCreate = await app.inject({
    method: "POST",
    url: "/api/admin-svc/deals",
    headers: finance.auth,
    payload: { leadId: crypto.randomUUID() },
  });
  assert.equal(finCreate.statusCode, 403);
  assert.equal(finCreate.json().required_capability, "sales.quote.create");
  // …and Sales cannot authorize an order.
  const salesAuth = await app.inject({
    method: "POST",
    url: `/api/admin-svc/orders/${crypto.randomUUID()}/authorize`,
    headers: sales.auth,
    payload: { kind: "payment", reference: "PAY-1" },
  });
  assert.equal(salesAuth.statusCode, 403);
  capture("order-authorize.403-capability", salesAuth);
  assert.equal(salesAuth.json().required_capability, "sales.order.authorize");
});

test("S1: price options come from the canonical catalog and carry readAt", { skip: SKIP }, async () => {
  const { app, sales } = await shared_();
  const { PLAN_CATALOG_VERSION, SEAT_LIST_RATE_CENTS } = await import("@aivo/billing-entitlements");
  const res = await app.inject({ method: "GET", url: "/api/admin-svc/sales/price-options", headers: sales.auth });
  assert.equal(res.statusCode, 200);
  capture("price-options.200", res);
  const body = res.json();
  assert.equal(body.items.length, 1);
  assert.equal(body.items[0].offerId, "enterprise");
  assert.equal(body.items[0].offerVersion, PLAN_CATALOG_VERSION);
  assert.equal(body.items[0].unitMinor, SEAT_LIST_RATE_CENTS.enterprise);
  assert.equal(body.items[0].currency, "USD");
  assert.equal(body.catalogVersion, PLAN_CATALOG_VERSION);
  assert.ok(!Number.isNaN(Date.parse(body.readAt)));
});

// ── the lifecycle ───────────────────────────────────────────────────────

test("S1: lead → deal → quote v1 → v2 supersedes → issue (step-up) → accept → authorize → fulfillment → retry → active", { skip: SKIP }, async () => {
  const { app, db, sales, finance, admin, stepUp, billingUrl } = await shared_();
  const {
    leadSubmissions,
    enterpriseContracts,
    seatPools,
    tenants,
    subscriptions,
    schoolDeployments,
    salesFulfillmentSteps,
    adaptiveEventOutbox,
    enqueueAdaptiveEvent,
  } = await import("@aivo/db");
  const { eq, sql } = await import("drizzle-orm");
  const lead = await makeLead(db);
  const term = futureTerm();

  // ── open the deal
  const opened = await app.inject({ method: "POST", url: "/api/admin-svc/deals", headers: sales.auth, payload: { leadId: lead.id } });
  assert.equal(opened.statusCode, 201, opened.body);
  capture("deals-create.201", opened);
  const deal0 = opened.json().deal;
  assert.equal(deal0.leadId, lead.id);
  assert.equal(deal0.pipeline, "discovery");
  assert.equal(deal0.version, 1);
  assert.equal(deal0.contractingOrganization, "Riverside Unified");
  assert.deepEqual(deal0.recipients, [{ name: "Riverside Unified", kind: "district" }]);
  assert.deepEqual(deal0.capabilities, ["sales.quote.create", "sales.deal.close"]);
  assert.equal(opened.json().receipt.actionKey, "sales.deal.create");
  assert.equal(opened.json().receipt.actor.displayName, "Sam Seller");
  assert.equal(opened.json().receipt.auditStatus, "confirmed");
  assert.match(opened.json().receipt.receiptPath, /^\/api\/admin-svc\/platform\/receipts\//);

  const dup = await app.inject({ method: "POST", url: "/api/admin-svc/deals", headers: sales.auth, payload: { leadId: lead.id } });
  assert.equal(dup.statusCode, 409);
  capture("deals-create.409-already-open", dup);
  assert.equal(dup.json().code, "deal_already_open");
  assert.equal(dup.json().dealId, deal0.id);

  // ── quote v1
  const quotesUrl = `/api/admin-svc/deals/${deal0.id}/quotes`;
  const draft = {
    expectedVersion: 1,
    lines: [{ offerId: "enterprise", offerVersion: PLAN_CATALOG_VERSION, seats: 500 }],
    ...term,
    billing: "invoice_net_terms",
    netTermsDays: 30,
    poReference: null,
  };
  const priced = await app.inject({
    method: "POST",
    url: quotesUrl,
    headers: sales.auth,
    payload: { ...draft, lines: [{ ...draft.lines[0], unitMinor: 1 }] },
  });
  assert.equal(priced.statusCode, 422);
  capture("quotes-create.422-client-price", priced);
  assert.equal(priced.json().code, "client_price_refused");

  const staleOffer = await app.inject({
    method: "POST",
    url: quotesUrl,
    headers: sales.auth,
    payload: { ...draft, lines: [{ ...draft.lines[0], offerVersion: "2025-01-01.1" }] },
  });
  assert.equal(staleOffer.statusCode, 409);
  assert.equal(staleOffer.json().code, "offer_version_stale");

  const v1 = await app.inject({ method: "POST", url: quotesUrl, headers: sales.auth, payload: draft });
  assert.equal(v1.statusCode, 201, v1.body);
  capture("quotes-create.201", v1);
  const q1 = v1.json().quote;
  assert.equal(q1.revision, 1);
  assert.equal(q1.status, "draft");
  assert.equal(q1.lines[0].unitMinor, 1000);
  assert.equal(q1.lines[0].termMonths, 12);
  assert.equal(q1.lines[0].discountMinor, 0);
  assert.equal(q1.lines[0].totalMinor, 1000 * 500 * 12);
  assert.equal(q1.totalMinor, 6_000_000);
  assert.deepEqual(q1.validation, { ok: true, issues: [], requiresApproval: false });
  assert.equal(v1.json().deal.version, 2);
  assert.equal(v1.json().deal.pipeline, "quoting");

  const stale = await app.inject({ method: "POST", url: quotesUrl, headers: sales.auth, payload: draft });
  assert.equal(stale.statusCode, 409);
  capture("quotes-create.409-version-conflict", stale);
  assert.equal(stale.json().code, "version_conflict");
  assert.equal(stale.json().currentVersion, 2);

  // ── quote v2 supersedes v1
  const v2 = await app.inject({
    method: "POST",
    url: quotesUrl,
    headers: sales.auth,
    payload: { ...draft, expectedVersion: 2, lines: [{ ...draft.lines[0], seats: 400 }], poReference: "PO-7781" },
  });
  assert.equal(v2.statusCode, 201, v2.body);
  const deal2 = v2.json().deal;
  assert.deepEqual(
    deal2.quotes.map((q: any) => [q.revision, q.status]),
    [
      [2, "draft"],
      [1, "superseded"],
    ],
  );
  const q2 = v2.json().quote;
  assert.equal(deal2.quotes[1].supersededByQuoteId, q2.id);
  assert.equal(q2.totalMinor, 1000 * 400 * 12);

  // ── issue: superseded refused; v2 refused without / with a wrong grant
  const issueV1 = await app.inject({
    method: "POST",
    url: `/api/admin-svc/quotes/${q1.id}/issue`,
    headers: { ...sales.auth, "x-step-up-token": await stepUp("quote:issue") },
    payload: {},
  });
  assert.equal(issueV1.statusCode, 409);
  capture("quotes-issue.409-not-draft", issueV1);
  assert.equal(issueV1.json().code, "quote_not_draft");

  const issueUrl = `/api/admin-svc/quotes/${q2.id}/issue`;
  const noGrant = await app.inject({ method: "POST", url: issueUrl, headers: sales.auth, payload: {} });
  assert.equal(noGrant.statusCode, 401);
  capture("quotes-issue.401-step-up", noGrant);
  assert.deepEqual(noGrant.json(), {
    error: "step_up_required",
    code: "step_up_required",
    scope: "quote:issue",
    operation: "sales.quote.issue",
  });
  const wrongGrant = await app.inject({
    method: "POST",
    url: issueUrl,
    headers: { ...sales.auth, "x-step-up-token": await stepUp("config:update") },
    payload: {},
  });
  assert.equal(wrongGrant.statusCode, 401);

  const issueKey = `s1-issue-${crypto.randomUUID()}`;
  const issued = await app.inject({
    method: "POST",
    url: issueUrl,
    headers: { ...sales.auth, "x-step-up-token": await stepUp("quote:issue"), "idempotency-key": issueKey },
    payload: {},
  });
  assert.equal(issued.statusCode, 200, issued.body);
  capture("quotes-issue.200", issued);
  assert.equal(issued.json().quote.status, "issued");
  assert.ok(issued.json().quote.expiresAt);
  assert.equal(issued.json().deal.pipeline, "negotiation");
  assert.equal(issued.json().receipt.actionKey, "sales.quote.issue");
  assert.equal(issued.json().receipt.reference, "PO-7781");

  // Replay: same key + same body → the original response, no grant needed.
  const replay = await app.inject({
    method: "POST",
    url: issueUrl,
    headers: { ...sales.auth, "idempotency-key": issueKey },
    payload: {},
  });
  assert.equal(replay.statusCode, 200);
  assert.equal(replay.json().operation.replayed, true);
  assert.equal(replay.json().receipt.operationId, issued.json().receipt.operationId);
  assert.deepEqual(replay.json().quote, issued.json().quote);
  // Same key + different body → typed 409.
  const reused = await app.inject({
    method: "POST",
    url: issueUrl,
    headers: { ...sales.auth, "idempotency-key": issueKey },
    payload: { expectedVersion: 99 },
  });
  assert.equal(reused.statusCode, 409);
  capture("quotes-issue.409-idempotency-key-reused", reused);
  assert.equal(reused.json().code, "idempotency_key_reused");

  // An issued quote's priced content is immutable in the database itself.
  await assert.rejects(
    db.execute(sql`UPDATE sales_quotes SET total_minor = 1 WHERE id = ${q2.id}`),
    dbError(/immutable/),
  );
  await assert.rejects(db.execute(sql`DELETE FROM sales_quotes WHERE id = ${q2.id}`), dbError(/only drafts/));

  // ── accept → order (pending, no authorization)
  const acceptUrl = `/api/admin-svc/quotes/${q2.id}/accept`;
  const noSignatory = await app.inject({ method: "POST", url: acceptUrl, headers: sales.auth, payload: {} });
  assert.equal(noSignatory.statusCode, 422);
  assert.equal(noSignatory.json().code, "customer_signatory_required");
  const accepted = await app.inject({
    method: "POST",
    url: acceptUrl,
    headers: sales.auth,
    payload: { customerSignatory: "Dana Rivera, Director of Curriculum", acceptanceReference: "DOCUSIGN-55" },
  });
  assert.equal(accepted.statusCode, 201, accepted.body);
  capture("quotes-accept.201", accepted);
  const order0 = accepted.json().order;
  assert.equal(order0.status, "pending");
  assert.deepEqual(order0.authorization, { kind: null, at: null, reference: null, evidence: null });
  assert.deepEqual(order0.fulfillment, []);
  assert.equal(order0.seats, 400);
  assert.match(order0.reference, /^SO-[0-9A-F]{10}$/);
  assert.equal(accepted.json().deal.pipeline, "closed_won");
  assert.ok(accepted.json().deal.capabilities.includes("sales.fulfillment.request") === false);
  // The CRM lead status is untouched: "won" is never inferred.
  const [leadAfter] = await db.select().from(leadSubmissions).where(eq(leadSubmissions.id, lead.id));
  assert.equal(leadAfter.status, "qualified");

  const acceptAgain = await app.inject({
    method: "POST",
    url: acceptUrl,
    headers: sales.auth,
    payload: { customerSignatory: "Someone else" },
  });
  assert.equal(acceptAgain.statusCode, 409);
  assert.equal(acceptAgain.json().code, "order_exists");

  // ── nothing is minted before commercial authorization
  const tenant = await makeTenant(db);
  const fulfillUrl = `/api/admin-svc/orders/${order0.id}/fulfillment`;
  const early = await app.inject({ method: "POST", url: fulfillUrl, headers: sales.auth, payload: { tenantId: tenant.id } });
  assert.equal(early.statusCode, 409);
  capture("orders-fulfillment.409-not-authorized", early);
  assert.equal(early.json().code, "order_not_authorized");
  await assert.rejects(
    db.execute(sql`INSERT INTO sales_fulfillment_steps (order_id, step) VALUES (${order0.id}, 'seat_pool')`),
    dbError(/no commercial authorization/),
  );
  await assert.rejects(
    db.execute(sql`UPDATE sales_orders SET status = 'provisioning' WHERE id = ${order0.id}`),
    dbError(/sales_orders_authorized_before_fulfillment_check/),
  );

  // ── authorize (Finance, step-up, net terms on an invoice quote)
  const authorizeUrl = `/api/admin-svc/orders/${order0.id}/authorize`;
  const authNoGrant = await app.inject({
    method: "POST",
    url: authorizeUrl,
    headers: finance.auth,
    payload: { kind: "net_terms", reference: "NET30-APPROVAL-12" },
  });
  assert.equal(authNoGrant.statusCode, 401);
  capture("orders-authorize.401-step-up", authNoGrant);
  assert.equal(authNoGrant.json().operation, "sales.order.authorize");
  const authorized = await app.inject({
    method: "POST",
    url: authorizeUrl,
    headers: { ...finance.auth, "x-step-up-token": await stepUp("order:authorize") },
    payload: { kind: "net_terms", reference: "NET30-APPROVAL-12", note: "Net 30 approved by finance" },
  });
  assert.equal(authorized.statusCode, 200, authorized.body);
  capture("orders-authorize.200", authorized);
  assert.equal(authorized.json().order.status, "commercially_authorized");
  assert.equal(authorized.json().order.authorization.kind, "net_terms");
  assert.ok(authorized.json().order.authorization.at);
  assert.equal(authorized.json().receipt.actor.displayName, "Fran Finance");
  const authAgain = await app.inject({
    method: "POST",
    url: authorizeUrl,
    headers: { ...finance.auth, "x-step-up-token": await stepUp("order:authorize") },
    payload: { kind: "payment", reference: "PAY-2" },
  });
  assert.equal(authAgain.statusCode, 409);
  capture("orders-authorize.409-not-pending", authAgain);
  assert.equal(authAgain.json().code, "order_not_pending");

  // ── request fulfillment
  const unknownTenant = await app.inject({
    method: "POST",
    url: fulfillUrl,
    headers: sales.auth,
    payload: { tenantId: crypto.randomUUID() },
  });
  assert.equal(unknownTenant.statusCode, 422);
  assert.equal(unknownTenant.json().code, "unknown_tenant");
  const requested = await app.inject({ method: "POST", url: fulfillUrl, headers: sales.auth, payload: { tenantId: tenant.id } });
  assert.equal(requested.statusCode, 202, requested.body);
  capture("orders-fulfillment.202", requested);
  assert.equal(requested.json().order.status, "provisioning");
  assert.deepEqual(stepState(requested.json().order), {
    contract: "pending",
    collaboration_limits: "pending",
    seat_pool: "pending",
    entitlements: "pending",
    deployment: "pending",
  });
  assert.equal(requested.json().receipt.deliveryStatus, "queued");

  // ── run the steps: entitlements' billing call fails transiently on
  // every attempt; the collaboration limits come from the accepted quote.
  const flaky = await billingTransport(billingUrl, { entitlements: 99 });
  await drainOrder(db, order0.id, flaky.transport);
  let read = await app.inject({ method: "GET", url: `/api/admin-svc/deals/${deal0.id}`, headers: sales.auth });
  let order = read.json().deal.order;
  assert.deepEqual(stepState(order), {
    contract: "done",
    collaboration_limits: "done",
    seat_pool: "done",
    entitlements: "failed",
    deployment: "done",
  });
  assert.equal(order.status, "partially_failed");
  const ent = order.fulfillment.find((f: any) => f.step === "entitlements");
  assert.equal(ent.attempts, 5);
  assert.equal(ent.retryable, true);
  assert.equal(ent.errorCode, "temporarily_unavailable");
  const lim = order.fulfillment.find((f: any) => f.step === "collaboration_limits");
  assert.equal(lim.outcome.source, `catalog:premium@${PLAN_CATALOG_VERSION}`);
  assert.equal(flaky.calls.seatPool, 1);
  assert.equal(flaky.calls.entitlements, 5);
  assert.ok(read.json().deal.capabilities.includes("sales.fulfillment.retry"));
  capture("deals-get.200-partially-failed", read);

  // A dead-lettered row of a FAILED step replayed from elsewhere (e.g. the
  // receipt retry) does not run it: only fulfillment/retry does.
  const replayer = await billingTransport(billingUrl);
  await db.execute(
    sql`UPDATE adaptive_event_outbox SET status = 'pending', next_attempt_at = now()
        WHERE event_type = 'sales.fulfillment.step' AND payload->>'orderId' = ${order0.id}
          AND payload->>'step' = 'entitlements' AND status = 'dead_letter'`,
  );
  await drainOrder(db, order0.id, replayer.transport, 1);
  assert.equal(replayer.calls.entitlements, 0, "a replayed dead letter never re-runs a failed step");
  read = await app.inject({ method: "GET", url: `/api/admin-svc/deals/${deal0.id}`, headers: sales.auth });
  assert.equal(stepState(read.json().deal.order).entitlements, "failed");

  // A done step cannot be "retried".
  const retryUrl = `/api/admin-svc/orders/${order0.id}/fulfillment/retry`;
  const retryDone = await app.inject({ method: "POST", url: retryUrl, headers: sales.auth, payload: { step: "seat_pool" } });
  assert.equal(retryDone.statusCode, 409);
  capture("orders-fulfillment-retry.409-not-failed", retryDone);
  assert.equal(retryDone.json().code, "step_not_failed");
  const badStep = await app.inject({ method: "POST", url: retryUrl, headers: sales.auth, payload: { step: "billing" } });
  assert.equal(badStep.statusCode, 422);
  assert.equal(badStep.json().code, "invalid_step");

  // ── retry entitlements alone, billing healthy now
  const healthy = await billingTransport(billingUrl);
  const retried = await app.inject({ method: "POST", url: retryUrl, headers: sales.auth, payload: { step: "entitlements" } });
  assert.equal(retried.statusCode, 202, retried.body);
  capture("orders-fulfillment-retry.202", retried);
  assert.equal(retried.json().receipt.actionKey, "sales.fulfillment.retry");
  await drainOrder(db, order0.id, healthy.transport);
  assert.equal(healthy.calls.entitlements, 1);
  assert.equal(healthy.calls.seatPool, 0, "a completed step is never re-run");

  // A redelivered (duplicate) row for a finished step is a no-op.
  const [poolStep] = await db
    .select()
    .from(salesFulfillmentSteps)
    .where(sql`${salesFulfillmentSteps.orderId} = ${order0.id} AND ${salesFulfillmentSteps.step} = 'seat_pool'`);
  await enqueueAdaptiveEvent(db, {
    tenantId: tenant.id,
    eventType: "sales.fulfillment.step",
    payload: { orderId: order0.id, step: "seat_pool", generation: poolStep.generation, operationId: crypto.randomUUID() },
    sourceService: "admin-svc",
    audience: "billing-svc",
    idempotencyKey: `s1-redelivery-${crypto.randomUUID()}`,
  });
  await drainOrder(db, order0.id, healthy.transport);
  assert.equal(healthy.calls.seatPool, 0, "redelivery does not call billing again");

  read = await app.inject({ method: "GET", url: `/api/admin-svc/deals/${deal0.id}`, headers: sales.auth });
  assert.equal(read.statusCode, 200);
  capture("deals-get.200-active", read);
  order = read.json().deal.order;
  assert.equal(order.status, "active");
  assert.ok(order.activatedAt);
  assert.deepEqual(Object.values(stepState(order)), ["done", "done", "done", "done", "done"]);
  assert.equal(order.partnerInventory, null, "a district deal has no partner inventory");
  assert.ok(read.json().deal.history.some((h: any) => h.event === "sales.fulfillment.step_done" && h.actor === "Fulfillment worker"));
  assert.ok(read.json().deal.history.some((h: any) => h.event === "sales.quote.issued" && h.actor === "Sam Seller"));

  // ── what fulfillment actually created, once each
  const contracts = await db.select().from(enterpriseContracts).where(eq(enterpriseContracts.tenantId, tenant.id));
  assert.equal(contracts.length, 1);
  assert.equal(contracts[0].seatLimit, 400);
  assert.equal(contracts[0].contractRef, order.reference);
  // The limits the issued quote carried (the catalog default, Premium's caps).
  assert.equal(contracts[0].collaborationLimitsProvisioned, true);
  assert.equal(contracts[0].parentsPerLearner, PLAN_CATALOG.premium.collaborationLimits.parent);
  assert.equal(contracts[0].caregiversPerLearner, PLAN_CATALOG.premium.collaborationLimits.caregiver);
  assert.equal(contracts[0].parentInvitedTherapistsPerLearner, PLAN_CATALOG.premium.collaborationLimits.therapist);
  assert.equal(contracts[0].parentInvitedTeachersPerLearner, PLAN_CATALOG.premium.collaborationLimits.teacher);
  assert.equal(contracts[0].collaborationLimitsReference, order.reference);
  const contractId = order.enterpriseContractId;
  const pools = await db.select().from(seatPools).where(eq(seatPools.tenantId, tenant.id));
  assert.equal(pools.length, 1);
  assert.equal(pools[0].total, 400);
  assert.equal((pools[0].metadata as any).perSeatCents, 1000);
  const [t] = await db.select().from(tenants).where(eq(tenants.id, tenant.id));
  assert.equal(t.seatLimit, 400);
  const subs = await db.select().from(subscriptions).where(eq(subscriptions.tenantId, tenant.id));
  assert.equal(subs.length, 1);
  assert.equal(subs[0].plan, "enterprise");
  const deployments = await db.select().from(schoolDeployments).where(eq(schoolDeployments.tenantId, tenant.id));
  assert.equal(deployments.length, 1);
  assert.equal(deployments[0].enterpriseContractId, contractId);
  // No outbox row for this order is left undelivered.
  const left = await db
    .select({ status: adaptiveEventOutbox.status })
    .from(adaptiveEventOutbox)
    .where(sql`${adaptiveEventOutbox.payload}->>'orderId' = ${order0.id} AND ${adaptiveEventOutbox.status} IN ('pending','failed','delivering')`);
  assert.equal(left.length, 0);

  // The fulfillment receipt is tenant-scoped and re-readable.
  const receipt = await app.inject({
    method: "GET",
    url: `/api/admin-svc/platform/receipts/${requested.json().receipt.operationId}`,
    headers: admin.auth,
  });
  assert.equal(receipt.statusCode, 200);
  assert.equal(receipt.json().tenantId, tenant.id);

  // ── a second order on the same tenant is refused (no expansions yet)
  const lead2 = await makeLead(db, { company: "Second Org" });
  const d2 = (await app.inject({ method: "POST", url: "/api/admin-svc/deals", headers: sales.auth, payload: { leadId: lead2.id } })).json().deal;
  const q = (
    await app.inject({ method: "POST", url: `/api/admin-svc/deals/${d2.id}/quotes`, headers: sales.auth, payload: { ...draft, expectedVersion: 1 } })
  ).json().quote;
  await app.inject({
    method: "POST",
    url: `/api/admin-svc/quotes/${q.id}/issue`,
    headers: { ...sales.auth, "x-step-up-token": await stepUp("quote:issue") },
    payload: {},
  });
  const o2 = (
    await app.inject({ method: "POST", url: `/api/admin-svc/quotes/${q.id}/accept`, headers: sales.auth, payload: { customerSignatory: "Pat" } })
  ).json().order;
  await app.inject({
    method: "POST",
    url: `/api/admin-svc/orders/${o2.id}/authorize`,
    headers: { ...admin.auth, "x-step-up-token": await stepUp("order:authorize") },
    payload: { kind: "payment", reference: "PAY-9" },
  });
  const contracted = await app.inject({
    method: "POST",
    url: `/api/admin-svc/orders/${o2.id}/fulfillment`,
    headers: sales.auth,
    payload: { tenantId: tenant.id },
  });
  assert.equal(contracted.statusCode, 409);
  capture("orders-fulfillment.409-tenant-contracted", contracted);
  assert.equal(contracted.json().code, "tenant_already_contracted");
});

test("S1: partner deal — transient billing failure stays pending, inventory is counts only", { skip: SKIP }, async () => {
  const { app, db, sales, finance, stepUp, billingUrl } = await shared_();
  const { seatPools } = await import("@aivo/db");
  const { eq } = await import("drizzle-orm");
  const lead = await makeLead(db, { type: "partner", company: "Bright Futures Foundation" });
  const term = futureTerm();
  const deal = (await app.inject({ method: "POST", url: "/api/admin-svc/deals", headers: sales.auth, payload: { leadId: lead.id } })).json().deal;
  assert.deepEqual(deal.recipients, [{ name: "Bright Futures Foundation", kind: "partner_beneficiary" }]);
  const quote = (
    await app.inject({
      method: "POST",
      url: `/api/admin-svc/deals/${deal.id}/quotes`,
      headers: sales.auth,
      payload: { expectedVersion: 1, lines: [{ offerId: "enterprise", offerVersion: PLAN_CATALOG_VERSION, seats: 60 }], ...term, billing: "card", netTermsDays: null, poReference: null },
    })
  ).json().quote;
  await app.inject({
    method: "POST",
    url: `/api/admin-svc/quotes/${quote.id}/issue`,
    headers: { ...sales.auth, "x-step-up-token": await stepUp("quote:issue") },
    payload: {},
  });
  const acceptRes = await app.inject({
    method: "POST",
    url: `/api/admin-svc/quotes/${quote.id}/accept`,
    headers: sales.auth,
    payload: { customerSignatory: "Lee Grant" },
  });
  assert.equal(acceptRes.statusCode, 201, acceptRes.body);
  const order = acceptRes.json().order;
  // Card billing cannot be authorized on net terms.
  const mismatch = await app.inject({
    method: "POST",
    url: `/api/admin-svc/orders/${order.id}/authorize`,
    headers: { ...finance.auth, "x-step-up-token": await stepUp("order:authorize") },
    payload: { kind: "net_terms", reference: "NET-1" },
  });
  assert.equal(mismatch.statusCode, 422);
  capture("orders-authorize.422-kind-mismatch", mismatch);
  assert.equal(mismatch.json().code, "authorization_kind_mismatch");
  const ok = await app.inject({
    method: "POST",
    url: `/api/admin-svc/orders/${order.id}/authorize`,
    headers: { ...finance.auth, "x-step-up-token": await stepUp("order:authorize") },
    payload: { kind: "payment", reference: "ch_3PaymentConfirmed" },
  });
  assert.equal(ok.statusCode, 200, ok.body);
  const tenant = await makeTenant(db);
  const req = await app.inject({ method: "POST", url: `/api/admin-svc/orders/${order.id}/fulfillment`, headers: sales.auth, payload: { tenantId: tenant.id } });
  assert.equal(req.statusCode, 202, req.body);

  // Billing down once: seat_pool stays pending with its error.
  const flaky = await billingTransport(billingUrl, { seatPool: 1 });
  // Round 1 runs the contract step; round 2 the steps that waited for it.
  await drainOrder(db, order.id, flaky.transport, 2);
  let view = (await app.inject({ method: "GET", url: `/api/admin-svc/deals/${deal.id}`, headers: sales.auth })).json().deal;
  const pool = view.order.fulfillment.find((f: any) => f.step === "seat_pool");
  assert.equal(pool.state, "pending");
  assert.equal(pool.errorCode, "temporarily_unavailable");
  assert.equal(pool.attempts, 1);
  assert.equal(pool.retryable, false, "not offered for manual retry while the outbox retries it");
  assert.equal(view.order.status, "provisioning");

  await drainOrder(db, order.id, flaky.transport);
  view = (await app.inject({ method: "GET", url: `/api/admin-svc/deals/${deal.id}`, headers: sales.auth })).json().deal;
  assert.equal(view.order.fulfillment.find((f: any) => f.step === "seat_pool").state, "done");

  // Partner inventory is four counts and nothing else.
  await db.update(seatPools).set({ allocated: 25, used: 18 }).where(eq(seatPools.tenantId, tenant.id));
  view = (await app.inject({ method: "GET", url: `/api/admin-svc/deals/${deal.id}`, headers: sales.auth })).json().deal;
  assert.deepEqual(view.order.partnerInventory, { purchased: 60, assigned: 25, redeemed: 18, remaining: 35 });
  // No learner-keyed field anywhere (per-learner LIMITS are contract terms, not learner data).
  assert.doesNotMatch(JSON.stringify(view), /"learner[A-Za-z]*"\s*:/i);
});

// ── isolation, pagination, failure modes ────────────────────────────────

test("S1: cross-lead isolation, cursor pagination and typed 404/422", { skip: SKIP }, async () => {
  const { app, db, sales } = await shared_();
  const { salesDeals } = await import("@aivo/db");
  const leadA = await makeLead(db, { company: "Isolation A" });
  const leadB = await makeLead(db, { company: "Isolation B" });
  const dealA = (await app.inject({ method: "POST", url: "/api/admin-svc/deals", headers: sales.auth, payload: { leadId: leadA.id } })).json().deal;

  const listB = await app.inject({ method: "GET", url: `/api/admin-svc/leads/${leadB.id}/deals`, headers: sales.auth });
  assert.equal(listB.statusCode, 200);
  assert.deepEqual(listB.json().items, []);
  assert.equal(listB.json().nextCursor, null);

  // Three closed-lost deals plus the open one on lead A: page by 2.
  for (let i = 0; i < 3; i += 1) {
    await db.insert(salesDeals).values({
      leadId: leadA.id,
      contractingOrganization: `Isolation A (lost ${i})`,
      lostReason: "Chose another vendor",
      payer: "Isolation A",
      pipeline: "closed_lost",
      createdBy: sales.user.id,
      createdAt: new Date(Date.now() - (i + 1) * 60_000),
    });
  }
  const page1 = await app.inject({ method: "GET", url: `/api/admin-svc/leads/${leadA.id}/deals?limit=2`, headers: sales.auth });
  assert.equal(page1.statusCode, 200);
  capture("leads-deals.200", page1);
  assert.equal(page1.json().items.length, 2);
  assert.equal(page1.json().items[0].id, dealA.id, "newest first");
  assert.ok(page1.json().nextCursor);
  assert.ok(!Number.isNaN(Date.parse(page1.json().readAt)));
  const page2 = await app.inject({
    method: "GET",
    url: `/api/admin-svc/leads/${leadA.id}/deals?limit=2&cursor=${page1.json().nextCursor}`,
    headers: sales.auth,
  });
  assert.equal(page2.json().items.length, 2);
  assert.equal(page2.json().nextCursor, null);
  const ids = [...page1.json().items, ...page2.json().items].map((d: any) => d.id);
  assert.equal(new Set(ids).size, 4, "no row repeats across pages");
  assert.ok(ids.every(Boolean));
  for (const d of [...page1.json().items, ...page2.json().items]) assert.equal(d.leadId, leadA.id);

  const badCursor = await app.inject({ method: "GET", url: `/api/admin-svc/leads/${leadA.id}/deals?cursor=nope`, headers: sales.auth });
  assert.equal(badCursor.statusCode, 422);
  assert.equal(badCursor.json().code, "invalid_cursor");
  const missing = await app.inject({ method: "GET", url: `/api/admin-svc/leads/${crypto.randomUUID()}/deals`, headers: sales.auth });
  assert.equal(missing.statusCode, 404);
  capture("leads-deals.404", missing);
  assert.equal(missing.json().code, "lead_not_found");

  // A deal id from another lead never leaks through a quote write on a
  // non-existent id; unknown ids are typed 404s.
  const noDeal = await app.inject({
    method: "POST",
    url: `/api/admin-svc/deals/${crypto.randomUUID()}/quotes`,
    headers: sales.auth,
    payload: { expectedVersion: 1, lines: [{ offerId: "enterprise", offerVersion: PLAN_CATALOG_VERSION, seats: 1 }], ...futureTerm(), billing: "card" },
  });
  assert.equal(noDeal.statusCode, 404);
  assert.equal(noDeal.json().code, "deal_not_found");
  const noQuote = await app.inject({ method: "POST", url: `/api/admin-svc/quotes/${crypto.randomUUID()}/accept`, headers: sales.auth, payload: { customerSignatory: "X" } });
  assert.equal(noQuote.statusCode, 404);
  capture("quotes-accept.404", noQuote);
  assert.equal(noQuote.json().code, "quote_not_found");
  const noDealRead = await app.inject({ method: "GET", url: `/api/admin-svc/deals/${crypto.randomUUID()}`, headers: sales.auth });
  assert.equal(noDealRead.statusCode, 404);
  capture("deals-get.404", noDealRead);
  assert.equal(noDealRead.json().code, "deal_not_found");
  const lostLead = await makeLead(db, { status: "lost" });
  const lost = await app.inject({ method: "POST", url: "/api/admin-svc/deals", headers: sales.auth, payload: { leadId: lostLead.id } });
  assert.equal(lost.statusCode, 409);
  assert.equal(lost.json().code, "lead_lost");
});

test("S1: issue re-prices the draft — a stale price or an invalid draft is never issued", { skip: SKIP }, async () => {
  const { app, db, sales, stepUp } = await shared_();
  const { sql } = await import("drizzle-orm");
  const lead = await makeLead(db, { company: "Stale Prices Ltd" });
  const deal = (await app.inject({ method: "POST", url: "/api/admin-svc/deals", headers: sales.auth, payload: { leadId: lead.id } })).json().deal;
  const body = { lines: [{ offerId: "enterprise", offerVersion: PLAN_CATALOG_VERSION, seats: 5 }], ...futureTerm(), billing: "card" };
  const q1 = (await app.inject({ method: "POST", url: `/api/admin-svc/deals/${deal.id}/quotes`, headers: sales.auth, payload: { ...body, expectedVersion: 1 } })).json().quote;
  // Simulate a catalog price change after the draft was saved.
  await db.execute(sql`UPDATE sales_quotes SET price_digest = ${"0".repeat(64)} WHERE id = ${q1.id}`);
  const stale = await app.inject({
    method: "POST",
    url: `/api/admin-svc/quotes/${q1.id}/issue`,
    headers: { ...sales.auth, "x-step-up-token": await stepUp("quote:issue") },
    payload: {},
  });
  assert.equal(stale.statusCode, 409);
  capture("quotes-issue.409-validation-stale", stale);
  assert.equal(stale.json().code, "quote_validation_stale");

  // A draft whose term already started fails validation and cannot be issued.
  const past = await app.inject({
    method: "POST",
    url: `/api/admin-svc/deals/${deal.id}/quotes`,
    headers: sales.auth,
    payload: { ...body, expectedVersion: 2, termStart: "2020-01-01", termEnd: "2020-12-31" },
  });
  assert.equal(past.statusCode, 201);
  assert.equal(past.json().quote.validation.ok, false);
  assert.deepEqual(past.json().quote.validation.issues.map((i: any) => i.code), ["term_start_in_past"]);
  const invalidIssue = await app.inject({
    method: "POST",
    url: `/api/admin-svc/quotes/${past.json().quote.id}/issue`,
    headers: { ...sales.auth, "x-step-up-token": await stepUp("quote:issue") },
    payload: {},
  });
  assert.equal(invalidIssue.statusCode, 409);
  assert.equal(invalidIssue.json().code, "quote_not_valid");
});

test("S1: an audit failure rolls the mutation back (503, nothing persisted)", { skip: SKIP }, async () => {
  const { app, db, sales } = await shared_();
  const { salesDeals } = await import("@aivo/db");
  const { eq } = await import("drizzle-orm");
  const lead = await makeLead(db);
  const res = await app.inject({
    method: "POST",
    url: "/api/admin-svc/deals",
    headers: sales.auth,
    payload: { leadId: lead.id, contractingOrganization: `Org ${FAIL_MARKER}` },
  });
  assert.equal(res.statusCode, 503);
  capture("deals-create.503-audit-failed", res);
  assert.deepEqual(res.json(), {
    error: "temporarily_unavailable",
    code: "temporarily_unavailable",
    retryable: true,
    persisted: false,
  });
  const rows = await db.select().from(salesDeals).where(eq(salesDeals.leadId, lead.id));
  assert.equal(rows.length, 0);
});

test("S1: reads fail closed with 503 when the store is unreachable", { skip: SKIP }, async () => {
  const Fastify = (await import("fastify")).default;
  const { signJWT } = await import("@aivo/security");
  const { registerSalesRoutes } = await import("../src/routes/sales.js");
  const app = Fastify({ logger: false });
  registerSalesRoutes(app, brokenDb);
  await app.ready();
  const token = await signJWT({ sub: crypto.randomUUID(), role: "SALES" } as any);
  const res = await app.inject({
    method: "GET",
    url: `/api/admin-svc/leads/${crypto.randomUUID()}/deals`,
    headers: { authorization: `Bearer ${token}` },
  });
  assert.equal(res.statusCode, 503);
  capture("leads-deals.503", res);
  assert.equal(res.json().code, "temporarily_unavailable");
  await app.close();
});

test("S1: quote pricing — term months, validation issues, client prices refused", async () => {
  const { termMonths, parseQuoteDraft, priceQuote, QuoteInputError } = await import("../src/lib/sales/pricing.js");
  assert.equal(termMonths("2027-08-01", "2028-07-31"), 12);
  assert.equal(termMonths("2027-08-15", "2027-09-14"), 1);
  assert.equal(termMonths("2027-08-15", "2027-09-20"), 2, "a partial month counts as one");
  assert.equal(termMonths("2027-01-01", "2027-01-10"), 1);
  const draft = parseQuoteDraft({
    lines: [{ offerId: "enterprise", offerVersion: PLAN_CATALOG_VERSION, seats: 10 }],
    termStart: "2020-01-01",
    termEnd: "2020-12-31",
    billing: "card",
  });
  const priced = priceQuote(draft, new Date("2026-11-02T00:00:00Z"));
  assert.deepEqual(draft.collaborationLimits, {
    parentsPerLearner: PLAN_CATALOG.premium.collaborationLimits.parent,
    caregiversPerLearner: PLAN_CATALOG.premium.collaborationLimits.caregiver,
    parentInvitedTherapistsPerLearner: PLAN_CATALOG.premium.collaborationLimits.therapist,
    parentInvitedTeachersPerLearner: PLAN_CATALOG.premium.collaborationLimits.teacher,
    districtAssignedTherapists: null,
    districtAssignedTeachers: null,
    source: `catalog:premium@${PLAN_CATALOG_VERSION}`,
  });
  assert.equal(priced.validation.ok, false);
  assert.deepEqual(priced.validation.issues.map((i) => i.code), ["term_start_in_past"]);
  assert.throws(
    () => parseQuoteDraft({ lines: [{ offerId: "enterprise", offerVersion: "x", seats: 1, totalMinor: 5 }], termStart: "2027-01-01", termEnd: "2027-02-01", billing: "card" }),
    (e: unknown) => e instanceof QuoteInputError && e.code === "client_price_refused",
  );
  assert.throws(
    () => parseQuoteDraft({ lines: [{ offerId: "enterprise", offerVersion: "x", seats: 1 }], termStart: "2027-01-01", termEnd: "2027-02-01", billing: "invoice_net_terms" }),
    (e: unknown) => e instanceof QuoteInputError && e.code === "invalid_net_terms",
  );
  // Collaboration limits: explicit values must name all four per-learner caps.
  assert.throws(
    () => parseQuoteDraft({ lines: [{ offerId: "enterprise", offerVersion: "x", seats: 1 }], termStart: "2027-01-01", termEnd: "2027-02-01", billing: "card", collaborationLimits: { parentsPerLearner: 1 } }),
    (e: unknown) => e instanceof QuoteInputError && e.code === "invalid_collaboration_limits",
  );
});

// ── round 2 follow-up: new customers, expansion/renewal, lifecycle endings ──

const OFFER = { offerId: "enterprise", offerVersion: PLAN_CATALOG_VERSION };

/** quote → issue → accept → authorize for a deal; returns the order. */
async function quoteToAuthorized(
  s: Awaited<ReturnType<typeof shared_>>,
  dealId: string,
  draft: Record<string, unknown>,
  authorize: Record<string, unknown> = { kind: "payment", reference: "PAY-REF-1" },
) {
  const { app, sales, finance, stepUp } = s;
  const deal = (await app.inject({ method: "GET", url: `/api/admin-svc/deals/${dealId}`, headers: sales.auth })).json().deal;
  const q = await app.inject({
    method: "POST",
    url: `/api/admin-svc/deals/${dealId}/quotes`,
    headers: sales.auth,
    payload: { expectedVersion: deal.version, billing: "card", ...draft },
  });
  assert.equal(q.statusCode, 201, q.body);
  const quote = q.json().quote;
  const issued = await app.inject({
    method: "POST",
    url: `/api/admin-svc/quotes/${quote.id}/issue`,
    headers: { ...sales.auth, "x-step-up-token": await stepUp("quote:issue") },
    payload: {},
  });
  assert.equal(issued.statusCode, 200, issued.body);
  const accepted = await app.inject({
    method: "POST",
    url: `/api/admin-svc/quotes/${quote.id}/accept`,
    headers: sales.auth,
    payload: { customerSignatory: "Pat Customer" },
  });
  assert.equal(accepted.statusCode, 201, accepted.body);
  const order = accepted.json().order;
  const auth = await app.inject({
    method: "POST",
    url: `/api/admin-svc/orders/${order.id}/authorize`,
    headers: { ...finance.auth, "x-step-up-token": await stepUp("order:authorize") },
    payload: authorize,
  });
  assert.equal(auth.statusCode, 200, auth.body);
  return { quote, order: auth.json().order, authorizeResponse: auth };
}

/** A fulfilled ("active") new-customer order on an existing tenant. */
async function activeNewOrder(s: Awaited<ReturnType<typeof shared_>>, seats = 400) {
  const { app, db, sales, billingUrl } = s;
  const lead = await makeLead(db, { company: `Base Org ${Math.random().toString(16).slice(2, 6)}` });
  const deal = (await app.inject({ method: "POST", url: "/api/admin-svc/deals", headers: sales.auth, payload: { leadId: lead.id } })).json().deal;
  const term = futureTerm();
  const { order } = await quoteToAuthorized(s, deal.id, { lines: [{ ...OFFER, seats }], ...term });
  const tenant = await makeTenant(db);
  const req = await app.inject({ method: "POST", url: `/api/admin-svc/orders/${order.id}/fulfillment`, headers: sales.auth, payload: { tenantId: tenant.id } });
  assert.equal(req.statusCode, 202, req.body);
  await drainOrder(db, order.id, (await billingTransport(billingUrl)).transport);
  const view = (await app.inject({ method: "GET", url: `/api/admin-svc/deals/${deal.id}`, headers: sales.auth })).json().deal;
  assert.equal(view.order.status, "active");
  return { lead, deal: view, order: view.order, tenant, term };
}

test("S1+: a new customer's tenant is created by fulfillment (district:create step-up), then the steps continue", { skip: SKIP }, async () => {
  const s = await shared_();
  const { app, db, sales, stepUp, billingUrl, identityUrl } = s;
  const { tenants, districtAdminInvites } = await import("@aivo/db");
  const { eq, sql } = await import("drizzle-orm");
  const { defaultSalesIdentityTransport } = await import("../src/lib/sales/fulfillment.js");
  const lead = await makeLead(db, { company: "Northfield Schools" });
  const deal = (await app.inject({ method: "POST", url: "/api/admin-svc/deals", headers: sales.auth, payload: { leadId: lead.id } })).json().deal;
  const { order } = await quoteToAuthorized(s, deal.id, { lines: [{ ...OFFER, seats: 120 }], ...futureTerm() });
  const url = `/api/admin-svc/orders/${order.id}/fulfillment`;
  const newTenant = { name: "Northfield Schools", firstAdmin: { name: "Robin Admin", email: `robin-${Date.now()}@northfield.example` } };

  const neither = await app.inject({ method: "POST", url, headers: sales.auth, payload: {} });
  assert.equal(neither.statusCode, 422);
  assert.equal(neither.json().code, "tenant_required");
  const noGrant = await app.inject({ method: "POST", url, headers: sales.auth, payload: { newTenant } });
  assert.equal(noGrant.statusCode, 401);
  capture("orders-fulfillment.401-new-tenant-step-up", noGrant);
  assert.deepEqual(noGrant.json(), {
    error: "step_up_required",
    code: "step_up_required",
    scope: "district:create",
    operation: "tenant.create",
  });

  const requested = await app.inject({
    method: "POST",
    url,
    headers: { ...sales.auth, "x-step-up-token": await stepUp("district:create") },
    payload: { newTenant },
  });
  assert.equal(requested.statusCode, 202, requested.body);
  capture("orders-fulfillment.202-new-tenant", requested);
  assert.equal(requested.json().order.customerTenantId, null);
  assert.deepEqual(requested.json().order.newTenant, { name: "Northfield Schools", type: "B2B_DISTRICT" });

  const identity = defaultSalesIdentityTransport({ baseUrl: identityUrl });
  const billing = (await billingTransport(billingUrl)).transport;
  await drainOrder(db, order.id, billing, 12, identity);
  const view = (await app.inject({ method: "GET", url: `/api/admin-svc/deals/${deal.id}`, headers: sales.auth })).json().deal;
  assert.equal(view.order.status, "active", JSON.stringify(view.order.fulfillment));
  assert.equal(view.order.customerTenantCreated, true);
  const tenantId = view.order.customerTenantId;
  assert.ok(tenantId);
  const contractStep = view.order.fulfillment.find((f: any) => f.step === "contract");
  assert.equal(contractStep.outcome.tenantId, tenantId);
  const [tenant] = await db.select().from(tenants).where(eq(tenants.id, tenantId));
  assert.equal((tenant.settings as any).salesOrderId, order.id);
  assert.equal(tenant.name, "Northfield Schools");
  const invites = await db.select().from(districtAdminInvites).where(eq(districtAdminInvites.tenantId, tenantId));
  assert.equal(invites.length, 1, "one first-admin invite");
  // Exactly one tenant for the order, however often the step ran.
  const forOrder = await db.select().from(tenants).where(sql`${tenants.settings}->>'salesOrderId' = ${order.id}`);
  assert.equal(forOrder.length, 1);
});

test("S1+: expansion adds seats exactly once (lost billing responses, retries); renewal extends the term", { skip: SKIP }, async () => {
  const s = await shared_();
  const { app, db, sales, finance, stepUp, billingUrl } = s;
  const { enterpriseContracts, seatPools, subscriptions, invoices } = await import("@aivo/db");
  const { eq } = await import("drizzle-orm");
  const base = await activeNewOrder(s, 400);

  // Cross-lead isolation: another lead cannot build on this order.
  const otherLead = await makeLead(db);
  const foreign = await app.inject({
    method: "POST",
    url: "/api/admin-svc/deals",
    headers: sales.auth,
    payload: { leadId: otherLead.id, kind: "expansion", baseOrderId: base.order.id },
  });
  assert.equal(foreign.statusCode, 422);
  capture("deals-create.422-unknown-base-order", foreign);
  assert.equal(foreign.json().code, "unknown_base_order");

  // ── expansion: +50 seats within the current term
  const expDealRes = await app.inject({
    method: "POST",
    url: "/api/admin-svc/deals",
    headers: sales.auth,
    payload: { leadId: base.lead.id, kind: "expansion", baseOrderId: base.order.id },
  });
  assert.equal(expDealRes.statusCode, 201, expDealRes.body);
  capture("deals-create.201-expansion", expDealRes);
  const expDeal = expDealRes.json().deal;
  assert.equal(expDeal.kind, "expansion");

  // An expansion may not run past the contract's end.
  const y = Number(base.term.termEnd.slice(0, 4));
  const beyond = await app.inject({
    method: "POST",
    url: `/api/admin-svc/deals/${expDeal.id}/quotes`,
    headers: sales.auth,
    payload: { expectedVersion: 1, lines: [{ ...OFFER, seats: 50 }], termStart: base.term.termStart, termEnd: `${y + 1}-07-31`, billing: "card" },
  });
  assert.equal(beyond.statusCode, 201);
  assert.deepEqual(beyond.json().quote.validation.issues.map((i: any) => i.code), ["expansion_term_beyond_contract"]);
  // The draft's limits default to the base contract's current limits.
  assert.equal(beyond.json().quote.collaborationLimits.source, "contract");

  // Payment evidence: a Stripe invoice reference is verified against billing's mirror.
  const expDealNow = (await app.inject({ method: "GET", url: `/api/admin-svc/deals/${expDeal.id}`, headers: sales.auth })).json().deal;
  const q = (
    await app.inject({
      method: "POST",
      url: `/api/admin-svc/deals/${expDeal.id}/quotes`,
      headers: sales.auth,
      payload: { expectedVersion: expDealNow.version, lines: [{ ...OFFER, seats: 50 }], ...base.term, billing: "card" },
    })
  ).json().quote;
  await app.inject({ method: "POST", url: `/api/admin-svc/quotes/${q.id}/issue`, headers: { ...sales.auth, "x-step-up-token": await stepUp("quote:issue") }, payload: {} });
  const expOrder = (
    await app.inject({ method: "POST", url: `/api/admin-svc/quotes/${q.id}/accept`, headers: sales.auth, payload: { customerSignatory: "Pat" } })
  ).json().order;
  assert.equal(expOrder.kind, "expansion");
  assert.equal(expOrder.customerTenantId, base.tenant.id);
  const invoiceId = `in_${Math.random().toString(36).slice(2, 14)}`;
  await db.insert(invoices).values({
    tenantId: base.tenant.id,
    stripeInvoiceId: invoiceId,
    status: "open",
    amountDue: q.totalMinor,
    amountPaid: 0,
    currency: "usd",
  } as any);
  const unpaid = await app.inject({
    method: "POST",
    url: `/api/admin-svc/orders/${expOrder.id}/authorize`,
    headers: { ...finance.auth, "x-step-up-token": await stepUp("order:authorize") },
    payload: { kind: "payment", reference: invoiceId },
  });
  assert.equal(unpaid.statusCode, 409);
  capture("orders-authorize.409-payment-not-verified", unpaid);
  assert.equal(unpaid.json().code, "payment_not_verified");
  assert.equal(unpaid.json().reason, "invoice_not_paid");
  await db.update(invoices).set({ status: "paid", amountPaid: q.totalMinor } as any).where(eq(invoices.stripeInvoiceId, invoiceId));
  const verified = await app.inject({
    method: "POST",
    url: `/api/admin-svc/orders/${expOrder.id}/authorize`,
    headers: { ...finance.auth, "x-step-up-token": await stepUp("order:authorize") },
    payload: { kind: "payment", reference: invoiceId },
  });
  assert.equal(verified.statusCode, 200, verified.body);
  assert.equal(verified.json().order.authorization.evidence, "stripe_invoice");

  const expReq = await app.inject({ method: "POST", url: `/api/admin-svc/orders/${expOrder.id}/fulfillment`, headers: sales.auth, payload: {} });
  assert.equal(expReq.statusCode, 202, expReq.body);
  capture("orders-fulfillment.202-expansion", expReq);

  // billing APPLIES the seat-pool change but the response is lost, every
  // time: the step is retried by the outbox, then by an operator — and the
  // pool still grows by 50 exactly once.
  const { defaultSalesBillingTransport } = await import("../src/lib/sales/fulfillment.js");
  const real = defaultSalesBillingTransport({ baseUrl: billingUrl });
  let poolCalls = 0;
  const lossy = {
    async provisionSeatPool(r: any) {
      poolCalls += 1;
      await real.provisionSeatPool(r);
      return { ok: false as const, status: 503, error: "http_503", code: "temporarily_unavailable", retryable: true };
    },
    provisionEntitlement: (r: any) => real.provisionEntitlement(r),
  };
  await drainOrder(db, expOrder.id, lossy);
  let view = (await app.inject({ method: "GET", url: `/api/admin-svc/deals/${expDeal.id}`, headers: sales.auth })).json().deal;
  assert.equal(view.order.fulfillment.find((f: any) => f.step === "seat_pool").state, "failed");
  assert.equal(poolCalls, 5);
  const retry = await app.inject({
    method: "POST",
    url: `/api/admin-svc/orders/${expOrder.id}/fulfillment/retry`,
    headers: sales.auth,
    payload: { step: "seat_pool" },
  });
  assert.equal(retry.statusCode, 202, retry.body);
  await drainOrder(db, expOrder.id, (await billingTransport(billingUrl)).transport);
  view = (await app.inject({ method: "GET", url: `/api/admin-svc/deals/${expDeal.id}`, headers: sales.auth })).json().deal;
  assert.equal(view.order.status, "active", JSON.stringify(view.order.fulfillment));
  const [pool] = await db.select().from(seatPools).where(eq(seatPools.tenantId, base.tenant.id));
  assert.equal(pool.total, 450, "the expansion's 50 seats were added exactly once");
  const [contract] = await db.select().from(enterpriseContracts).where(eq(enterpriseContracts.id, base.order.enterpriseContractId));
  assert.equal(contract.seatLimit, 450);
  const entOutcome = view.order.fulfillment.find((f: any) => f.step === "entitlements").outcome;
  assert.equal(entOutcome.seatLimit, 450, "the tenant's seat limit follows the contract");
  assert.equal(view.order.fulfillment.find((f: any) => f.step === "deployment").outcome.reused, true);

  // ── renewal: next term, 300 seats
  const renDeal = (
    await app.inject({ method: "POST", url: "/api/admin-svc/deals", headers: sales.auth, payload: { leadId: base.lead.id, kind: "renewal", baseOrderId: base.order.id } })
  ).json().deal;
  const shortRenewal = await app.inject({
    method: "POST",
    url: `/api/admin-svc/deals/${renDeal.id}/quotes`,
    headers: sales.auth,
    payload: { expectedVersion: 1, lines: [{ ...OFFER, seats: 300 }], ...base.term, billing: "card" },
  });
  assert.deepEqual(shortRenewal.json().quote.validation.issues.map((i: any) => i.code), ["renewal_does_not_extend"]);
  const nextTerm = { termStart: `${y}-08-01`, termEnd: `${y + 1}-07-31` };
  const { order: renOrder } = await quoteToAuthorized(s, renDeal.id, { lines: [{ ...OFFER, seats: 300 }], ...nextTerm });
  assert.equal(renOrder.kind, "renewal");
  const renReq = await app.inject({ method: "POST", url: `/api/admin-svc/orders/${renOrder.id}/fulfillment`, headers: sales.auth, payload: {} });
  assert.equal(renReq.statusCode, 202, renReq.body);
  await drainOrder(db, renOrder.id, (await billingTransport(billingUrl)).transport);
  view = (await app.inject({ method: "GET", url: `/api/admin-svc/deals/${renDeal.id}`, headers: sales.auth })).json().deal;
  assert.equal(view.order.status, "active", JSON.stringify(view.order.fulfillment));
  capture("deals-get.200-renewal-active", { statusCode: 200, json: () => ({ deal: view }) });
  const [renewed] = await db.select().from(enterpriseContracts).where(eq(enterpriseContracts.id, base.order.enterpriseContractId));
  assert.equal(renewed.seatLimit, 300);
  assert.equal(new Date(renewed.endsAt!).toISOString().slice(0, 10), nextTerm.termEnd);
  const [pool2] = await db.select().from(seatPools).where(eq(seatPools.tenantId, base.tenant.id));
  assert.equal(pool2.total, 300);
  const subs = await db.select().from(subscriptions).where(eq(subscriptions.tenantId, base.tenant.id));
  assert.equal(subs.length, 3, "one tenant entitlement write per order (new, expansion, renewal)");
});

test("S1+: lifecycle endings — close lost, cancel before fulfillment, suspend/resume, derived expiry", { skip: SKIP }, async () => {
  const s = await shared_();
  const { app, db, sales, finance, stepUp } = s;
  const { enterpriseContracts } = await import("@aivo/db");
  const { eq, sql } = await import("drizzle-orm");

  // ── close a deal as lost
  const lead = await makeLead(db, { company: "Lost Cause ISD" });
  const deal = (await app.inject({ method: "POST", url: "/api/admin-svc/deals", headers: sales.auth, payload: { leadId: lead.id } })).json().deal;
  const q = (
    await app.inject({
      method: "POST",
      url: `/api/admin-svc/deals/${deal.id}/quotes`,
      headers: sales.auth,
      payload: { expectedVersion: 1, lines: [{ ...OFFER, seats: 10 }], ...futureTerm(), billing: "card" },
    })
  ).json().quote;
  await app.inject({ method: "POST", url: `/api/admin-svc/quotes/${q.id}/issue`, headers: { ...sales.auth, "x-step-up-token": await stepUp("quote:issue") }, payload: {} });
  const closeUrl = `/api/admin-svc/deals/${deal.id}/close`;
  const noReason = await app.inject({ method: "POST", url: closeUrl, headers: sales.auth, payload: {} });
  assert.equal(noReason.statusCode, 422);
  capture("deals-close.422-reason", noReason);
  assert.equal(noReason.json().code, "reason_required");
  const financeClose = await app.inject({ method: "POST", url: closeUrl, headers: finance.auth, payload: { reason: "Budget cut" } });
  assert.equal(financeClose.statusCode, 403);
  const closed = await app.inject({ method: "POST", url: closeUrl, headers: sales.auth, payload: { reason: "Board chose another vendor" } });
  assert.equal(closed.statusCode, 200, closed.body);
  capture("deals-close.200", closed);
  assert.equal(closed.json().deal.pipeline, "closed_lost");
  assert.equal(closed.json().deal.lostReason, "Board chose another vendor");
  assert.equal(closed.json().deal.quotes[0].status, "superseded", "its issued quote is withdrawn");
  const acceptLost = await app.inject({ method: "POST", url: `/api/admin-svc/quotes/${q.id}/accept`, headers: sales.auth, payload: { customerSignatory: "X" } });
  assert.equal(acceptLost.statusCode, 409);
  assert.equal(acceptLost.json().code, "deal_closed");
  const again = await app.inject({ method: "POST", url: closeUrl, headers: sales.auth, payload: { reason: "Board chose another vendor" } });
  assert.equal(again.statusCode, 409);
  assert.equal(again.json().code, "deal_closed");
  // The lead can open a new deal after a lost one.
  const reopened = await app.inject({ method: "POST", url: "/api/admin-svc/deals", headers: sales.auth, payload: { leadId: lead.id } });
  assert.equal(reopened.statusCode, 201);

  // ── cancel an authorized order before fulfillment
  const cLead = await makeLead(db, { company: "Cancel Co" });
  const cDeal = (await app.inject({ method: "POST", url: "/api/admin-svc/deals", headers: sales.auth, payload: { leadId: cLead.id } })).json().deal;
  const { order: cOrder } = await quoteToAuthorized(s, cDeal.id, { lines: [{ ...OFFER, seats: 5 }], ...futureTerm() });
  const cancelUrl = `/api/admin-svc/orders/${cOrder.id}/cancel`;
  const cancelled = await app.inject({ method: "POST", url: cancelUrl, headers: sales.auth, payload: { reason: "Customer withdrew before rollout" } });
  assert.equal(cancelled.statusCode, 200, cancelled.body);
  capture("orders-cancel.200", cancelled);
  assert.equal(cancelled.json().order.status, "cancelled");
  const fulfilCancelled = await app.inject({
    method: "POST",
    url: `/api/admin-svc/orders/${cOrder.id}/fulfillment`,
    headers: sales.auth,
    payload: { tenantId: (await makeTenant(db)).id },
  });
  assert.equal(fulfilCancelled.statusCode, 409);
  assert.equal(fulfilCancelled.json().code, "order_not_fulfillable");

  // ── suspend / resume an active order
  const active = await activeNewOrder(s, 30);
  const cancelActive = await app.inject({ method: "POST", url: `/api/admin-svc/orders/${active.order.id}/cancel`, headers: sales.auth, payload: { reason: "Too late to cancel" } });
  assert.equal(cancelActive.statusCode, 409);
  capture("orders-cancel.409-not-cancellable", cancelActive);
  assert.equal(cancelActive.json().code, "order_not_cancellable");
  const suspendUrl = `/api/admin-svc/orders/${active.order.id}/suspend`;
  const salesSuspend = await app.inject({ method: "POST", url: suspendUrl, headers: sales.auth, payload: { reason: "Non-payment, 60 days" } });
  assert.equal(salesSuspend.statusCode, 403);
  const noGrant = await app.inject({ method: "POST", url: suspendUrl, headers: finance.auth, payload: { reason: "Non-payment, 60 days" } });
  assert.equal(noGrant.statusCode, 401);
  capture("orders-suspend.401-step-up", noGrant);
  assert.equal(noGrant.json().operation, "sales.order.suspend");
  assert.equal(noGrant.json().scope, "order:suspend");
  const suspended = await app.inject({
    method: "POST",
    url: suspendUrl,
    headers: { ...finance.auth, "x-step-up-token": await stepUp("order:suspend") },
    payload: { reason: "Non-payment, 60 days" },
  });
  assert.equal(suspended.statusCode, 200, suspended.body);
  capture("orders-suspend.200", suspended);
  assert.equal(suspended.json().order.status, "suspended");
  assert.equal(suspended.json().contract.status, "suspended");
  const [c1] = await db.select().from(enterpriseContracts).where(eq(enterpriseContracts.id, active.order.enterpriseContractId));
  assert.equal(c1.status, "suspended");
  const resumeUrl = `/api/admin-svc/orders/${active.order.id}/resume`;
  const resumed = await app.inject({
    method: "POST",
    url: resumeUrl,
    headers: { ...finance.auth, "x-step-up-token": await stepUp("order:suspend") },
    payload: { reason: "Paid in full" },
  });
  assert.equal(resumed.statusCode, 200, resumed.body);
  capture("orders-resume.200", resumed);
  assert.equal(resumed.json().order.status, "active");
  const [c2] = await db.select().from(enterpriseContracts).where(eq(enterpriseContracts.id, active.order.enterpriseContractId));
  assert.equal(c2.status, "active");
  const resumeAgain = await app.inject({
    method: "POST",
    url: resumeUrl,
    headers: { ...finance.auth, "x-step-up-token": await stepUp("order:suspend") },
    payload: { reason: "Paid in full" },
  });
  assert.equal(resumeAgain.statusCode, 409);
  capture("orders-resume.409-not-suspended", resumeAgain);
  assert.equal(resumeAgain.json().code, "order_not_suspended");

  // ── expiry is derived from the term end, with no sweep
  await db.execute(sql`UPDATE sales_orders SET term_end = '2020-01-31', term_start = '2019-02-01' WHERE id = ${active.order.id}`);
  const expired = (await app.inject({ method: "GET", url: `/api/admin-svc/deals/${active.deal.id}`, headers: sales.auth })).json().deal;
  assert.equal(expired.order.status, "expired");
  const suspendExpired = await app.inject({
    method: "POST",
    url: suspendUrl,
    headers: { ...finance.auth, "x-step-up-token": await stepUp("order:suspend") },
    payload: { reason: "Non-payment, 60 days" },
  });
  assert.equal(suspendExpired.statusCode, 409);
  assert.equal(suspendExpired.json().status, "expired");
});
