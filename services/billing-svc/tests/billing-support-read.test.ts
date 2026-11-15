/**
 * X27, billing half (owner accepted the recommended default on 2026-11-15):
 * a PLATFORM_ADMIN or SUPPORT caller reading another tenant's billing must
 * send an audited `x-support-reason`. Without it: 403 admin_requires_reason
 * and nothing is read. With it: one BILLING_SUPPORT_ACCESS_READ row under the
 * tenant being read, naming the caller and the reason, then the read. An
 * audit row that cannot be written refuses the read (503
 * support_access_audit_failed).
 *
 * The account owner, a district admin inside its own tenant, and a platform
 * caller reading its own token tenant are untouched.
 *
 * Before the change every reason-less platform read below answered 200 and
 * wrote no row. The HTTP cases use real migrated Postgres (skipped without
 * DATABASE_URL); the fail-closed and header-decoding cases need no database.
 */
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import Fastify from "fastify";
import { and, eq } from "drizzle-orm";
import { signJWT } from "@aivo/security";
import {
  requireBillingSupportReason,
  supportReasonFrom,
  isSupportRead,
} from "../src/lib/support-read.js";

const SKIP = !process.env.DATABASE_URL;
if (process.env.AIVO_REQUIRE_REAL_DB === "1" && SKIP) {
  throw new Error("billing support-read tests require real Postgres");
}

let db: any;
let schema: any;

before(async () => {
  if (SKIP) return;
  schema = await import("@aivo/db");
  db = schema.createDb(process.env.DATABASE_URL!);
});

after(async () => {
  if (db) await schema.closeDb(db);
});

async function seedTenant(label: string) {
  const suffix = randomUUID().slice(0, 8);
  const [tenant] = await db
    .insert(schema.tenants)
    .values({ name: `x27-${label}-${suffix}`, type: "B2C_FAMILY" } as any)
    .returning();
  const [parent] = await db
    .insert(schema.users)
    .values({
      tenantId: tenant.id,
      name: "X27 Parent",
      email: `x27-${label}-${suffix}@support-read.test.local`,
      role: "PARENT",
    } as any)
    .returning();
  await db.insert(schema.subscriptions).values({
    tenantId: tenant.id,
    userId: parent.id,
    plan: "pro",
    status: "ACTIVE",
    stripeStatus: "active",
  } as any);
  const [child] = await db
    .insert(schema.users)
    .values({
      tenantId: tenant.id,
      name: "Sam X27",
      email: `x27-${label}-${suffix}-child@support-read.test.local`,
      role: "LEARNER",
    } as any)
    .returning();
  const [learner] = await db
    .insert(schema.learners)
    .values({ tenantId: tenant.id, userId: child.id, parentId: parent.id, name: "Sam X27" } as any)
    .returning();
  return { tenantId: tenant.id as string, parentId: parent.id as string, learnerId: learner.id as string };
}

async function supportReadRows(tenantId: string) {
  return db
    .select()
    .from(schema.auditEvents)
    .where(and(eq(schema.auditEvents.tenantId, tenantId), eq(schema.auditEvents.eventType, "BILLING_SUPPORT_ACCESS_READ")));
}

async function appWithBillingReads() {
  const { registerPlanRoutes } = await import("../src/routes/plans.js");
  const { registerSeatRoutes } = await import("../src/routes/seats.js");
  const { registerPilotStatusRoutes } = await import("../src/routes/pilot-status.js");
  const { registerLearnerBillingRoutes } = await import("../src/routes/learner-billing.js");
  const app = Fastify({ logger: false });
  registerPlanRoutes(app as any, db);
  registerSeatRoutes(app as any, db);
  registerPilotStatusRoutes(app as any, db);
  registerLearnerBillingRoutes(app as any, db);
  await app.ready();
  return app;
}

const PLATFORM_TENANT = "99999999-9999-4999-8999-999999999999";
const bearer = async (claims: Record<string, unknown>) =>
  `Bearer ${await signJWT({ email: "staff@support-read.test.local", name: "Staff", ...claims } as any)}`;
const platformAdmin = (sub: string) =>
  bearer({ sub, role: "PLATFORM_ADMIN", availableRoles: ["PLATFORM_ADMIN"], tenantId: PLATFORM_TENANT });
const support = (sub: string) => bearer({ sub, role: "SUPPORT", availableRoles: ["SUPPORT"], tenantId: PLATFORM_TENANT });

const READ_ROUTES = (t: { tenantId: string; learnerId: string }) => [
  `/api/billing/subscription/${t.tenantId}`,
  `/api/billing/usage/${t.tenantId}`,
  `/api/billing/invoices/${t.tenantId}`,
  `/api/billing/entitlements/${t.tenantId}`,
  `/api/billing/${t.tenantId}/summary`,
  `/api/billing/${t.tenantId}/pool`,
  `/api/billing/${t.tenantId}/invoices`,
  `/api/billing/${t.tenantId}/usage`,
  `/api/billing/admin/pilots/${t.tenantId}`,
  `/api/billing/learners/${t.learnerId}/plan`,
];

test("X27: a PLATFORM_ADMIN without x-support-reason is refused every tenant billing read and leaves no row", { skip: SKIP }, async () => {
  const t = await seedTenant("no-reason");
  const app = await appWithBillingReads();
  try {
    const authorization = await platformAdmin(randomUUID());
    for (const url of READ_ROUTES(t)) {
      for (const reason of [undefined, "", "   "]) {
        const headers: Record<string, string> = { authorization };
        if (reason !== undefined) headers["x-support-reason"] = reason;
        const res = await app.inject({ method: "GET", url, headers });
        assert.equal(res.statusCode, 403, `${url} ${JSON.stringify(reason)}: ${res.body}`);
        assert.equal(res.json().code, "admin_requires_reason", url);
      }
    }
    assert.equal((await supportReadRows(t.tenantId)).length, 0);
  } finally {
    await app.close();
  }
});

test("X27: with a reason the read is served and one audit row names the admin, the route and the decoded reason", { skip: SKIP }, async () => {
  const t = await seedTenant("with-reason");
  const app = await appWithBillingReads();
  const adminId = randomUUID();
  try {
    const authorization = await platformAdmin(adminId);
    const reason = "Ticket 4821: parent asks why the plan shows Pro — café";
    const res = await app.inject({
      method: "GET",
      url: `/api/billing/subscription/${t.tenantId}`,
      headers: { authorization, "x-support-reason": encodeURIComponent(reason) },
    });
    assert.equal(res.statusCode, 200, res.body);
    const rows = await supportReadRows(t.tenantId);
    assert.equal(rows.length, 1);
    assert.equal(rows[0].userId, adminId);
    assert.equal(rows[0].resourceType, "billing");
    assert.equal(rows[0].details.supportReason, reason);
    assert.equal(rows[0].details.resource, "subscription");
    assert.equal(rows[0].details.route, "/api/billing/subscription/:tenantId");
    assert.equal(rows[0].details.role, "PLATFORM_ADMIN");

    // Each further read appends its own row.
    for (const url of READ_ROUTES(t).slice(1)) {
      const r = await app.inject({ method: "GET", url, headers: { authorization, "x-support-reason": "Ticket 4821" } });
      assert.notEqual(r.statusCode, 403, `${url}: ${r.body}`);
      assert.notEqual(r.statusCode, 503, `${url}: ${r.body}`);
    }
    assert.equal((await supportReadRows(t.tenantId)).length, READ_ROUTES(t).length);
  } finally {
    await app.close();
  }
});

test("X27: SUPPORT reading a pilot tenant needs the reason too", { skip: SKIP }, async () => {
  const t = await seedTenant("support-role");
  const app = await appWithBillingReads();
  try {
    const authorization = await support(randomUUID());
    const refused = await app.inject({ method: "GET", url: `/api/billing/admin/pilots/${t.tenantId}`, headers: { authorization } });
    assert.equal(refused.statusCode, 403, refused.body);
    assert.equal(refused.json().code, "admin_requires_reason");
    const served = await app.inject({
      method: "GET",
      url: `/api/billing/admin/pilots/${t.tenantId}`,
      headers: { authorization, "x-support-reason": "Ticket 77: pilot seat count" },
    });
    assert.notEqual(served.statusCode, 403, served.body);
    const rows = await supportReadRows(t.tenantId);
    assert.equal(rows.length, 1);
    assert.equal(rows[0].details.role, "SUPPORT");
    assert.equal(rows[0].details.resource, "pilot_status");
  } finally {
    await app.close();
  }
});

test("X27: the account owner and a platform caller reading its own tenant need no reason and write no row", { skip: SKIP }, async () => {
  const t = await seedTenant("owner");
  const app = await appWithBillingReads();
  try {
    const owner = await bearer({ sub: t.parentId, role: "PARENT", tenantId: t.tenantId });
    for (const url of [`/api/billing/subscription/${t.tenantId}`, `/api/billing/learners/${t.learnerId}/plan`]) {
      const res = await app.inject({ method: "GET", url, headers: { authorization: owner } });
      assert.equal(res.statusCode, 200, `${url}: ${res.body}`);
    }
    const ownTenantAdmin = await bearer({
      sub: randomUUID(),
      role: "PLATFORM_ADMIN",
      availableRoles: ["PLATFORM_ADMIN"],
      tenantId: t.tenantId,
    });
    const own = await app.inject({
      method: "GET",
      url: `/api/billing/subscription/${t.tenantId}`,
      headers: { authorization: ownTenantAdmin },
    });
    assert.equal(own.statusCode, 200, own.body);
    assert.equal((await supportReadRows(t.tenantId)).length, 0);
  } finally {
    await app.close();
  }
});

// ── No database ──────────────────────────────────────────────────────────────

function fakeReply() {
  const sent: { status?: number; body?: any } = {};
  const reply: any = {
    code(status: number) {
      sent.status = status;
      return reply;
    },
    send(body: unknown) {
      sent.body = body;
      return reply;
    },
  };
  return { reply, sent };
}

test("X27: a support read whose audit row cannot be written is refused with 503 and serves nothing", async () => {
  const failingDb = {
    transaction: async () => {
      throw new Error("synthetic audit store outage");
    },
    insert: () => {
      throw new Error("synthetic audit store outage");
    },
    execute: async () => {
      throw new Error("synthetic audit store outage");
    },
  };
  const { reply, sent } = fakeReply();
  const req: any = { headers: { "x-support-reason": "Ticket 1" }, url: "/api/billing/subscription/t", routeOptions: { url: "/api/billing/subscription/:tenantId" } };
  const ok = await requireBillingSupportReason(failingDb, req, reply, { sub: "a", role: "PLATFORM_ADMIN" } as any, {
    tenantId: "11111111-1111-4111-8111-111111111111",
    resource: "subscription",
  });
  assert.equal(ok, false);
  assert.equal(sent.status, 503);
  assert.deepEqual(sent.body, { error: "support_access_audit_failed", code: "support_access_audit_failed" });
});

test("X27: who is a support reader, and how the header is read", () => {
  const T = "11111111-1111-4111-8111-111111111111";
  for (const role of ["PLATFORM_ADMIN", "platform_admin", "SUPPORT", "support"]) {
    assert.equal(isSupportRead({ role, tenantId: PLATFORM_TENANT } as any, T), true, role);
    assert.equal(isSupportRead({ role, tenantId: T } as any, T), false, `${role} own tenant`);
  }
  for (const role of ["PARENT", "DISTRICT_ADMIN", "FINANCE", "service"]) {
    assert.equal(isSupportRead({ role, tenantId: PLATFORM_TENANT } as any, T), false, role);
  }
  const reasonOf = (v: unknown) => supportReasonFrom({ headers: { "x-support-reason": v } } as any);
  assert.equal(reasonOf(encodeURIComponent("  Ticket 9 — refund  ")), "Ticket 9 — refund");
  assert.equal(reasonOf("100% sure"), "100% sure", "not percent-encoded: kept as sent");
  assert.equal(reasonOf(["first", "second"]), "first");
  assert.equal(reasonOf("x".repeat(800))!.length, 500);
  assert.equal(reasonOf("   "), undefined);
  assert.equal(reasonOf(undefined), undefined);
});

// Review follow-up: three POST previews that READ a tenant's billing state
// (the entitlement preview's entitlement rows, and the household price and
// cancellation previews' current totals) were left out of the X27 gate, so a
// PLATFORM_ADMIN could read them for another tenant with no reason and no
// audit row. Before the follow-up each reason-less call below was served.
test("X27: the entitlement, price and cancellation previews need the reason from a PLATFORM_ADMIN too", { skip: SKIP }, async () => {
  const t = await seedTenant("previews");
  const { registerEntitlementPreviewRoutes } = await import("../src/routes/entitlement-preview.js");
  const { registerHouseholdBillingRoutes } = await import("../src/routes/household-billing.js");
  const app = Fastify({ logger: false });
  registerEntitlementPreviewRoutes(app as any, db);
  registerHouseholdBillingRoutes(app as any, db);
  await app.ready();
  try {
    const authorization = await platformAdmin(randomUUID());
    const calls = [
      { url: `/api/billing/admin/tenants/${t.tenantId}/entitlement-preview`, payload: { outcome: "extend", proposed: { extendDays: 30 } }, resource: "entitlement_preview" },
      { url: `/api/billing/learners/${t.learnerId}/price-preview`, payload: { planId: "pro", billingInterval: "monthly", estimateOnly: true }, resource: "household_price_preview" },
      { url: `/api/billing/learners/${t.learnerId}/cancellation-preview`, payload: {}, resource: "household_cancellation_preview" },
    ];
    for (const c of calls) {
      const refused = await app.inject({ method: "POST", url: c.url, payload: c.payload, headers: { authorization } });
      assert.equal(refused.statusCode, 403, `${c.url}: ${refused.body}`);
      assert.equal(refused.json().code, "admin_requires_reason", c.url);
    }
    assert.equal((await supportReadRows(t.tenantId)).length, 0);
    for (const c of calls) {
      const served = await app.inject({
        method: "POST",
        url: c.url,
        payload: c.payload,
        headers: { authorization, "x-support-reason": "Ticket 5150: preview" },
      });
      assert.notEqual(served.statusCode, 403, `${c.url}: ${served.body}`);
      assert.notEqual(served.statusCode, 503, `${c.url}: ${served.body}`);
    }
    const rows = await supportReadRows(t.tenantId);
    assert.deepEqual(rows.map((r: any) => r.details.resource).sort(), calls.map((c) => c.resource).sort());
  } finally {
    await app.close();
  }
});
