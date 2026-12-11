import { test } from "node:test";
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { PgDialect } from "drizzle-orm/pg-core";
import type { SQL } from "drizzle-orm";
import { Permission } from "@aivo/security";
import { actorQuota, eligibleNotices } from "../src/lib/notice-scope.js";
import { scopedFeed } from "../src/routes/platform-notifications.js";
import { noticePage } from "../src/lib/scoped-notices.js";

const sub = "11111111-1111-4111-8111-111111111111";
const q = { filter: "all", limit: 1 } as const;
const actor = {
  sub,
  role: "PLATFORM_ADMIN",
  tenantId: null,
  has: (_: Permission) => true,
  permissions: ["*"],
};
const at = "2024-01-01T00:00:00.000Z";
const audit = { ref: "aud_" + sub, tone: "warn", at, read: false };
const incident = { ref: "inc_" + sub, tone: "danger", at, read: false };

test("B10a role ceilings precede SQL and scoped operators get no global data", async () => {
  for (const role of [
    "PLATFORM_ADMIN",
    "SECURITY",
    "ENGINEERING",
    "DEVOPS",
    "SALES",
    "MARKETING",
    "FINANCE",
    "SUPPORT",
    "CUSTOMER_CARE",
    "DISTRICT_ADMIN",
  ]) {
    const expected = ["PLATFORM_ADMIN", "SECURITY"].includes(role)
      ? ["incidents", "audit"]
      : ["ENGINEERING", "DEVOPS"].includes(role)
        ? ["audit"]
        : [];
    assert.deepEqual(eligibleNotices({ ...actor, role }), expected);
    assert.deepEqual(eligibleNotices({ ...actor, role, has: () => false }), []);
    assert.deepEqual(eligibleNotices({ ...actor, role, tenantId: sub }), []);
  }
  let calls = 0;
  const db = {
    execute: async () => {
      calls++;
      return [];
    },
  };
  const feed = await scopedFeed(
    db,
    { ...actor, has: (p) => p !== Permission.SecurityRead },
    q,
    Date.now() + 1000,
    "one",
  );
  assert.equal(feed?.audit?.state, "empty");
  assert.equal(feed?.incidents, undefined);
  assert.equal(calls, 1);
});

test("B10a keyset ties, mixed failures and cursor binding across actors, grants and filters", async () => {
  const prior = process.env.CONTROL_PLANE_CURSOR_KEY;
  process.env.CONTROL_PLANE_CURSOR_KEY = randomBytes(32).toString("hex");
  try {
    const db = {
      execute: async (statement: SQL) => {
        const query = new PgDialect().sqlToQuery(statement);
        const security = query.sql.includes("security_incidents");
        assert.ok(query.params.includes(sub));
        assert.match(query.sql, /dismissed_at IS NULL/);
        assert.doesNotMatch(query.sql, /title|email|details|SELECT \*/i);
        if (security) return query.params.includes(incident.ref) ? [] : [incident];
        return [audit];
      },
    };
    const feed = await scopedFeed(db, actor, q, Date.now() + 1000, "token");
    assert.equal(feed?.incidents?.data?.[0]?.ref, incident.ref);
    assert.equal(feed?.audit, undefined);
    assert.ok(feed?.nextCursor);
    const next = { ...q, cursor: feed.nextCursor };
    assert.equal(
      (await scopedFeed(db, actor, next, Date.now() + 1000, "token"))?.audit?.data?.[0]?.ref,
      audit.ref,
    );
    for (const change of [{ sub: "other" }, { permissions: [] }, { has: () => false }]) {
      assert.equal(await scopedFeed(db, { ...actor, ...change }, next, Date.now() + 1000, "token"), null);
    }
    for (const altered of [
      { ...next, filter: "unread" as const },
      { ...next, cursor: "x" + next.cursor },
    ]) {
      assert.equal(await scopedFeed(db, actor, altered, Date.now() + 1000, "token"), null);
    }
    assert.equal(await scopedFeed(db, actor, next, Date.now() + 1000, "another"), null);
    const mixed = await scopedFeed(
      {
        execute: async (statement) => {
          if (new PgDialect().sqlToQuery(statement).sql.includes("admin_audit_log")) throw Error("private");
          return [incident];
        },
      },
      actor,
      q,
      Date.now() + 1000,
      "token",
    );
    assert.equal(mixed?.audit?.state, "unavailable");
    assert.equal(mixed?.audit?.data, null);
    assert.equal(mixed?.incidents?.state, "ok");
    assert.equal(mixed?.nextCursor, null);
    assert.ok(!JSON.stringify(mixed).includes("private"));
  } finally {
    if (prior === undefined) delete process.env.CONTROL_PLANE_CURSOR_KEY;
    else process.env.CONTROL_PLANE_CURSOR_KEY = prior;
  }
});

test("B10a rejects private projections and rate-limits only the current actor", async () => {
  await assert.rejects(
    noticePage({ execute: async () => [{ ...audit, email: "private" }] }, "audit", sub, q, { snapshot: at }),
  );
  const quota = actorQuota(1);
  assert.equal(quota(sub, 0), 0);
  assert.equal(quota(sub, 1), 60);
  assert.equal(quota("other", 1), 0);
  assert.equal(quota(sub, 60000), 0);
});
