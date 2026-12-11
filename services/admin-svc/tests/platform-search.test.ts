import { test } from "node:test";
import assert from "node:assert/strict";
import { PgDialect } from "drizzle-orm/pg-core";
import { Permission, type WorkforceContext } from "@aivo/security";
import { platformSearchBodySchema, type PlatformSearchBody } from "@aivo/admin-contracts";
import {
  auditedSearch,
  decodePosition,
  prefixPattern,
  searchBinding,
  searchPage,
  searchResult,
  searchScopes,
  searchStatement,
  type SearchActor,
} from "../src/lib/platform-search.js";

const id = "11111111-1111-4111-8111-111111111111";
const other = "22222222-2222-4222-8222-222222222222";
const sub = "33333333-3333-4333-8333-333333333333";
const now = Date.now(),
  readAt = new Date(now).toISOString();
const actor: SearchActor = {
  sub,
  role: "PLATFORM_ADMIN",
  permissions: null,
  tenantId: null,
  has: () => true,
};
const body = platformSearchBodySchema.parse({
  q: id,
  kinds: ["tenant", "operator", "case", "account", "invoice", "job", "operation", "audit"],
});
function context(kind: "case" | "tenant"): WorkforceContext {
  const scopeKeys = [(kind === "tenant" ? "district:" : "case:") + id];
  return {
    scopeKeys,
    principal: {
      realm: "workforce",
      staffId: sub,
      sessionId: "session",
      assignmentId: "assignment",
      epoch: 1,
      policyVersion: "workforce.v1",
      authenticatedAtMs: now - 1000,
      lastActiveAtMs: now - 500,
      expiresAtMs: now + 60000,
      mfaAtMs: now - 750,
      phishingResistant: true,
      active: true,
    },
    assignment: {
      id: "assignment",
      staffId: sub,
      role: kind === "tenant" ? "sys" : "support",
      currentEpoch: 1,
      policyVersion: "workforce.v1",
      active: true,
      startsAtMs: now - 2000,
      expiresAtMs: null,
      kind: "permanent",
      scopeKeys,
      permissions: kind === "tenant" ? ["districts.view"] : ["supportCases.view"],
    },
  };
}

test("both authorities are required for every family and only verified destinations survive", () => {
  const learner = platformSearchBodySchema.parse({
    q: id,
    kinds: ["learner"],
    caseRef: id,
    reasonRef: other,
  });
  for (const role of [
    "PLATFORM_ADMIN",
    "SALES",
    "MARKETING",
    "FINANCE",
    "SUPPORT",
    "CUSTOMER_CARE",
    "SECURITY",
    "DEVOPS",
    "ENGINEERING",
    "DISTRICT_ADMIN",
  ]) {
    for (const kind of ["tenant", "case"] as const) {
      const live = context(kind),
        person = { ...actor, role };
      const eligible = (
        kind === "tenant"
          ? ["PLATFORM_ADMIN", "SALES", "MARKETING", "FINANCE", "SUPPORT", "CUSTOMER_CARE"]
          : ["PLATFORM_ADMIN", "SUPPORT", "CUSTOMER_CARE"]
      ).includes(role);
      assert.deepEqual(searchScopes(person, live, body, now), eligible ? { [kind]: [id] } : {});
      assert.deepEqual(searchScopes(person, live, learner, now), {});
      for (const has of [
        () => false,
        (p: Permission) => p === Permission.PlatformRead,
        (p: Permission) => p !== Permission.PlatformRead,
      ]) {
        assert.deepEqual(searchScopes({ ...person, has }, live, body, now), {});
      }
      for (const patch of [
        { active: false },
        { currentEpoch: 2 },
        { permissions: [] },
        { scopeKeys: [] },
        { expiresAtMs: now },
      ]) {
        assert.deepEqual(
          searchScopes(person, { ...live, assignment: { ...live.assignment, ...patch } }, body, now),
          {},
        );
      }
      assert.deepEqual(searchScopes(person, live, body, now + 60000), {});
      assert.deepEqual(searchScopes({ ...person, tenantId: id }, live, body, now), {});
      assert.deepEqual(searchScopes({ ...person, sub: other }, live, body, now), {});
    }
  }
});

test("case and district SQL are scoped and parameterized before pagination", () => {
  const dialect = new PgDialect();
  const q = "Lake_!%";
  assert.equal(prefixPattern(q), "Lake!_!!!%%");
  for (const kind of ["case", "tenant"] as const) {
    const { sql, params } = dialect.sqlToQuery(
      searchStatement(kind, [id], { ...body, q, tenantId: other }, sub, { kind, id, rank: 0 }),
    );
    assert.ok(!sql.includes(q) && !sql.includes(id));
    assert.match(sql, /id IN \(SELECT jsonb_array_elements_text/);
    assert.ok(params.includes(other));
    assert.match(sql, /ORDER BY rank,id LIMIT/);
    if (kind === "case") {
      assert.match(sql, /assignee_id=/);
      assert.ok(params.includes(sub));
    } else {
      assert.match(sql, /B2B_DISTRICT/);
      assert.ok(params.includes(prefixPattern(q)));
    }
  }
});

test("a source cannot inject another district or leak a record outside the requested pin", async () => {
  const db = { execute: async () => [{ id: other, rank: 0 }] } as unknown as Parameters<typeof searchPage>[0];
  await assert.rejects(searchPage(db, "tenant", [id], body, sub, null));
  await assert.rejects(searchPage(db, "tenant", [other], { ...body, tenantId: id }, sub, null));
  await assert.rejects(searchPage(db, "case", [other], body, sub, null));
  assert.deepEqual(await searchPage(db, "case", [other], { ...body, q: "Alice" }, sub, null), []);
});

test("continuation is bound to identity, assignment epoch, scope, body and expiry", () => {
  const current = context("tenant"),
    binding = searchBinding(actor, current, body);
  const position = { kind: "tenant", rank: 1, id };
  const token = { ...position, binding, expires: now + 500 };
  assert.deepEqual(decodePosition(token, binding, now), position);
  assert.equal(decodePosition(token, binding, token.expires), null);
  for (const different of [
    searchBinding({ ...actor, sub: other }, current, body),
    searchBinding({ ...actor, permissions: [] }, current, body),
    searchBinding(actor, { ...current, principal: { ...current.principal, epoch: 2 } }, body),
    searchBinding(actor, { ...current, scopeKeys: [] }, body),
    searchBinding(actor, current, { ...body, q: other }),
    searchBinding(actor, current, { ...body, limit: 2 }),
  ])
    assert.equal(decodePosition(token, different, now), null);
  assert.equal(decodePosition(null, binding, now), null);
});

test("exact matches come first, cap is global, unreadable never means empty", () => {
  const query: PlatformSearchBody = { ...body, limit: 1 };
  const page = searchResult(
    query,
    [
      { kind: "tenant", readAt, rows: [{ id, kind: "tenant", rank: 1 }] },
      { kind: "case", readAt, rows: [{ id: other, kind: "case", rank: 0 }] },
    ],
    (pos) => pos.id,
  );
  assert.equal(page.groups.length, 1);
  assert.equal(page.groups[0]?.result.data?.[0]?.href, "/platform/support?record=" + other);
  assert.equal(page.nextCursor, other);
  const mixed = searchResult(
    body,
    [
      { kind: "tenant", readAt, rows: [{ id, kind: "tenant", rank: 1 }] },
      { kind: "case", readAt, rows: null },
    ],
    () => assert.fail(),
  );
  assert.equal(mixed.groups[0]?.result.data?.[0]?.href, "/platform/tenants?record=" + id);
  assert.equal(mixed.groups[1]?.result.state, "unavailable");
  assert.equal(mixed.groups[1]?.result.data, null);
  assert.equal(
    searchResult(body, [{ kind: "tenant", readAt, rows: [] }], () => assert.fail()).groups[0]?.result.state,
    "empty",
  );
});

test("the audit must commit before release and never receives name searches", async () => {
  const query = { ...body, q: "Sensitive text" };
  const rows = [
    { kind: "tenant" as const, readAt, rows: [{ id, rank: 1 as const, kind: "tenant" as const }] },
  ];
  await assert.rejects(
    auditedSearch(
      query,
      rows,
      () => assert.fail(),
      async () => {
        throw new Error("append failed");
      },
    ),
    /append failed/,
  );
  await auditedSearch(
    query,
    rows,
    () => assert.fail(),
    async (...args) => {
      assert.deepEqual(args, ["allowed", "success", ["tenant:" + id]]);
      assert.equal(JSON.stringify(args).includes(query.q), false);
    },
  );
  await auditedSearch(
    query,
    [{ kind: "tenant", readAt, rows: [] }],
    () => assert.fail(),
    async (...args) => {
      assert.deepEqual(args, ["empty", "success", []]);
    },
  );
});
