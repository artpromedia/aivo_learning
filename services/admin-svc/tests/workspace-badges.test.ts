import { test } from "node:test";
import assert from "node:assert/strict";
import type { SQL } from "drizzle-orm";
import { PgDialect } from "drizzle-orm/pg-core";
import { Permission } from "@aivo/security";
import { workspaceBadges } from "../src/routes/workspace-badges.js";

const actor = {
  sub: "11111111-1111-4111-8111-111111111111",
  role: "PLATFORM_ADMIN",
  has: (_: Permission) => true,
  permissions: ["*"],
};
const db = { execute: async () => [{ count: 0 }] };

test("B8 keys follow the console family and current grants", async () => {
  for (const [role, expected] of Object.entries({
    PLATFORM_ADMIN: ["notificationsUnread", "securityOpen", "jobsFailed", "supportEscalated"],
    SECURITY: ["notificationsUnread", "securityOpen"],
    DEVOPS: ["notificationsUnread", "jobsFailed"],
    ENGINEERING: ["notificationsUnread", "jobsFailed"],
    SUPPORT: ["supportEscalated"],
    CUSTOMER_CARE: ["supportEscalated"],
    SALES: [],
    FINANCE: [],
    MARKETING: [],
    DISTRICT_ADMIN: [],
  })) {
    const body = await workspaceBadges(db, { ...actor, role }, Date.now() + 1000);
    assert.deepEqual(Object.keys(body).sort(), expected.sort(), role);
    for (const value of Object.values(body)) assert.equal(value?.state, "empty");
    assert.deepEqual(await workspaceBadges(db, { ...actor, role, has: () => false }, Date.now() + 1000), {});
  }
});

test("B8 unavailable personal state never becomes an unread total", async () => {
  const result = await workspaceBadges(
    {
      execute: async (statement: SQL) => {
        const { sql, params } = new PgDialect().sqlToQuery(statement);
        if (sql.includes("platform_operator_notification_reads")) {
          assert.ok(params.includes(actor.sub));
          assert.match(sql, /WHERE NOT seen/);
          if (sql.includes("admin_audit_log")) throw Error("private");
        }
        return [{ count: 2 }];
      },
    },
    actor,
    Date.now() + 1000,
  );
  assert.equal(result.notificationsUnread?.state, "unavailable");
  assert.equal(result.notificationsUnread?.data, null);
  assert.equal(result.securityOpen?.data?.count, 2);
  assert.equal(result.jobsFailed?.data?.count, 2);
  assert.ok(!JSON.stringify(result).includes("private"));
});

test("B8 binds ticket counts to each tenant and rejects missing counts", async () => {
  for (const tenantId of ["11111111-1111-4111-8111-111111111111", "22222222-2222-4222-8222-222222222222"]) {
    const statements: SQL[] = [];
    const result = await workspaceBadges(
      {
        execute: async (stmt) => {
          statements.push(stmt);
          return [];
        },
      },
      { ...actor, role: "SUPPORT", tenantId },
      Date.now() + 1000,
    );
    assert.equal(statements.length, 1);
    const { sql, params } = new PgDialect().sqlToQuery(statements[0]!);
    assert.match(sql, /status='escalated'/);
    assert.deepEqual(params, [tenantId]);
    assert.equal(result.supportEscalated?.state, "unavailable");
  }
});
