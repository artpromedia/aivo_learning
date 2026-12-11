import assert from "node:assert/strict";
import { test } from "node:test";
import { randomBytes } from "node:crypto";
import { PgDialect } from "drizzle-orm/pg-core";
import { Permission, hasEffectivePermission } from "@aivo/security";
import { platformTenantQuerySchema } from "@aivo/admin-contracts";
import { canReadTenantSection, contractPage } from "../src/routes/platform-tenant-summary.js";
import { tenantStatement, tenantProjection } from "../src/lib/platform-tenant-read.js";

const tenantId = "00000000-0000-4000-8000-000000000001";
const other = "00000000-0000-4000-8000-000000000002";
const params = { tenantId };
const sampled = "2024-01-01T00:00:00.000Z";
const page = { after: null, next: (id: string) => "after-" + id };
const operator = (role: string, permissions: string[] | null = null) => ({
  sub: other, role, tenantId: null, permissions,
  has: (permission: Permission) => hasEffectivePermission(role, permissions, permission),
});

test("B2 intersects role ceilings, signed grants and tenant scope", () => {
  for (const role of ["PLATFORM_ADMIN", "FINANCE", "SALES", "MARKETING", "SUPPORT",
    "CUSTOMER_CARE", "DEVOPS", "ENGINEERING", "SECURITY", "DISTRICT_ADMIN"]) {
    const tenant = ["PLATFORM_ADMIN", "FINANCE", "SALES", "MARKETING", "SUPPORT", "CUSTOMER_CARE"].includes(role);
    const commercial = ["PLATFORM_ADMIN", "FINANCE", "SALES"].includes(role);
    for (const section of ["overview","seats","billing","contracts"] as const) {
      const allowed = section === "overview" ? tenant : commercial;
      assert.equal(canReadTenantSection(operator(role), null, tenantId, section), allowed, role + "/" + section);
      assert.equal(canReadTenantSection(operator(role, []), null, tenantId, section), false);
      assert.equal(canReadTenantSection(operator(role), other, tenantId, section), false);
      assert.equal(canReadTenantSection(operator(role, [Permission.TenantRead]), tenantId, tenantId, section),
        allowed && (section === "overview" || section === "seats"));
    }
  }
});

test("B2 rejects extra query fields, replayed or altered contract cursors and changed grants", () => {
  assert.equal(platformTenantQuerySchema.safeParse({ section: "billing", limit: 1 }).success, false);
  assert.equal(platformTenantQuerySchema.safeParse({ section: "contracts", tenantId }).success, false);
  const saved = process.env.CONTROL_PLANE_CURSOR_KEY;
  process.env.CONTROL_PLANE_CURSOR_KEY = randomBytes(32).toString("hex");
  try {
    const actor = operator("PLATFORM_ADMIN");
    const first = { section: "contracts" as const, limit: 1 };
    const cursor = contractPage(actor, null, params, first)!.next(other);
    const next = { ...first, cursor };
    assert.equal(contractPage(actor, null, params, next)?.after, other);
    assert.equal(contractPage(actor, null, { tenantId: other }, next), null);
    assert.equal(contractPage(actor, tenantId, params, next), null);
    assert.equal(contractPage({ ...actor, sub: tenantId }, null, params, next), null);
    assert.equal(contractPage({ ...actor, permissions: [] }, null, params, next), null);
    assert.equal(contractPage(actor, null, params, { ...next, cursor: "x" + cursor }), null);
    assert.equal(contractPage(actor, null, params, { ...next, limit: 2 }), null);
  } finally {
    if (saved === undefined) delete process.env.CONTROL_PLANE_CURSOR_KEY;
    else process.env.CONTROL_PLANE_CURSOR_KEY = saved;
  }
});

test("B2 uses bound exact predicates before aggregation and never selects contact or payment credentials", () => {
  for (const section of ["overview", "seats", "billing", "contracts"] as const) {
    const q = platformTenantQuerySchema.parse({ section });
    const statement = new PgDialect().sqlToQuery(tenantStatement(tenantId, q, other));
    assert.equal(statement.params[0], tenantId);
    assert.doesNotMatch(statement.sql, /SELECT \*|email|payment_method|customer_id|settings|metadata/i);
    if (section === "seats") {
      assert.match(statement.sql, /district_released_at IS NULL/);
      assert.match(statement.sql, /<> 'B2C_FAMILY'/);
    }
    if (section === "contracts") assert.deepEqual(statement.params, [tenantId, other, 26]);
  }
});

test("B2 strips no errors into zero, preserves null limits and a real pool without a subscription", () => {
  const pool = { subscriptionId: null, status: null, plan: null, paymentStatus: null };
  const billing = { section: "billing" as const };
  assert.deepEqual(tenantProjection(params, billing, [pool], sampled, page).result.data, pool);
  assert.equal(tenantProjection(params, billing, [], sampled, page).result.state, "empty");
  assert.throws(() => tenantProjection(params, billing, [{ ...pool, card: "0000" }], sampled, page));
  const seats = { section: "seats" as const };
  const data = { used: 0, cap: null, allocated: null, capMode: "unlimited" };
  assert.deepEqual(tenantProjection(params, seats, [data], sampled, page).result.data, data);
  assert.throws(() => tenantProjection(params, seats, [{ ...data, used: null }], sampled, page));
  assert.throws(() => tenantProjection(params, seats, [{ ...data, capMode: "limited" }], sampled, page));
});

test("B2 refuses duplicate-name identity mismatch and paginates only ordered contracts", () => {
  assert.throws(() => tenantProjection(params, { section: "overview" }, [
    { id: other, name: "District", status: null, type: "B2B_DISTRICT", licensingTier: null },
  ], sampled, page));
  const first = { id: tenantId, status: "active" };
  const second = { id: other, status: "expired" };
  const query = { section: "contracts" as const, limit: 1 };
  assert.deepEqual(tenantProjection(params, query, [first, second], sampled, page).result.data,
    { items: [first], nextCursor: "after-" + tenantId });
  assert.throws(() => tenantProjection(params, query, [second, first], sampled, page));
});
