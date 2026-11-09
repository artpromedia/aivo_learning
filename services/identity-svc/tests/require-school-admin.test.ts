/**
 * School-scoped admin gate (Inc 24, canonicalized on the shared resolver —
 * school-scope canonicalization).
 *
 * Two layers of coverage:
 *
 *   1. The pure `resolveSchoolScope` decision function — every admit/deny
 *      branch, no Fastify involved, no real JWT. Backed by the shared
 *      `createSchoolScopeFakeDb` fixture db from @aivo/db, which understands
 *      the resolver's queries (schools, aliases, tenants, assignments).
 *   2. The Fastify-aware `requireSchoolAdmin` preHandler — real signed
 *      JWTs through `@aivo/security`, the same fixture db on `req.server.db`.
 *
 * The hook admits SCHOOL_ADMIN / SPED_LEAD / DISTRICT_ADMIN. PLATFORM_ADMIN
 * is refused outright (redesign P0-4 — operators arrive via audited
 * impersonation carrying a customer role); SPED_LEAD is admitted at the
 * role-gate, with the per-route `ensureSchoolPermission` enforcing
 * fine-grained boundaries (Staff/Teacher/UserManage remain denied because
 * SPED_LEAD doesn't carry those permissions).
 *
 * Every fixture uses DELIBERATELY DIFFERENT UUID-shaped ids for tenant and
 * school — the `tenantId === schoolId` equality is the defect the resolver
 * eliminates, and no test may reintroduce it outside the explicit legacy
 * adapter case.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { signJWT } from "@aivo/security";
import { createSchoolScopeFakeDb } from "@aivo/db";
import {
  requireSchoolAdmin,
  resolveSchoolScope,
} from "../src/hooks/require-school-admin.js";

// Organizations — never used as school ids.
const TENANT = "aaaa1111-0000-4000-8000-0000000000a1";
const OTHER_TENANT = "bbbb2222-0000-4000-8000-0000000000b2";
// Schools — never equal to any tenant id.
const SCHOOL_A = "11110000-aaaa-4aaa-8aaa-0000000000a1";
const SCHOOL_B = "22220000-aaaa-4aaa-8aaa-0000000000b1";
const FOREIGN_SCHOOL = "33330000-bbbb-4bbb-8bbb-0000000000c1";
// A legacy single-school tenant (B2B_SCHOOL) acting as its own campus.
const LEGACY_SCHOOL_TENANT = "cccc3333-0000-4000-8000-0000000000c3";

const U1 = "99990000-0000-4000-8000-000000000001";

function fixtureDb(extra?: Parameters<typeof createSchoolScopeFakeDb>[0]) {
  return createSchoolScopeFakeDb({
    tenants: [
      { id: TENANT, type: "B2B_DISTRICT" },
      { id: OTHER_TENANT, type: "B2B_DISTRICT" },
      { id: LEGACY_SCHOOL_TENANT, type: "B2B_SCHOOL", name: "Legacy School" },
      ...(extra?.tenants ?? []),
    ],
    schools: [
      { id: SCHOOL_A, tenantId: TENANT, name: "School A" },
      { id: SCHOOL_B, tenantId: TENANT, name: "School B" },
      { id: FOREIGN_SCHOOL, tenantId: OTHER_TENANT, name: "Foreign School" },
      ...(extra?.schools ?? []),
    ],
    aliases: extra?.aliases ?? [],
    assignments: extra?.assignments ?? [],
    users: extra?.users ?? [],
  });
}

// ---------- Pure resolver ----------

test("resolveSchoolScope rejects unknown roles before any school resolution", async () => {
  const result = await resolveSchoolScope(
    fixtureDb(),
    { role: "PARENT", tenantId: TENANT, sub: U1 },
    undefined,
  );
  assert.equal(result.ok, false);
  if (!result.ok) {
    assert.equal(result.status, 403);
    assert.equal(result.error, "invalid_scope");
  }
});

test("resolveSchoolScope rejects when no role is present", async () => {
  const result = await resolveSchoolScope(fixtureDb(), { tenantId: TENANT, sub: U1 }, undefined);
  assert.equal(result.ok, false);
  if (!result.ok) assert.equal(result.status, 403);
});

test("resolveSchoolScope requires a tenant for every admitted role", async () => {
  const result = await resolveSchoolScope(
    fixtureDb(),
    { role: "SCHOOL_ADMIN", sub: U1, schoolId: SCHOOL_A },
    undefined,
  );
  assert.equal(result.ok, false);
  if (!result.ok) {
    assert.equal(result.status, 400);
    assert.equal(result.error, "invalid_scope");
  }
});

test("resolveSchoolScope admits SCHOOL_ADMIN whose JWT schoolId matches a durable assignment", async () => {
  const db = fixtureDb({
    assignments: [{ userId: U1, tenantId: TENANT, schoolId: SCHOOL_A, role: "SCHOOL_ADMIN" }],
  });
  const result = await resolveSchoolScope(
    db,
    { role: "SCHOOL_ADMIN", tenantId: TENANT, sub: U1, schoolId: SCHOOL_A },
    undefined,
  );
  assert.equal(result.ok, true, JSON.stringify(result));
  if (result.ok) {
    assert.equal(result.tenantId, TENANT);
    assert.equal(result.schoolId, SCHOOL_A);
    assert.notEqual(result.schoolId, result.tenantId);
  }
});

test("resolveSchoolScope admits SCHOOL_ADMIN via the legacy users.school_id pin (pre-assignments)", async () => {
  const db = fixtureDb({
    users: [{ id: U1, tenantId: TENANT, role: "SCHOOL_ADMIN", schoolId: SCHOOL_A }],
  });
  const result = await resolveSchoolScope(
    db,
    { role: "SCHOOL_ADMIN", tenantId: TENANT, sub: U1, schoolId: SCHOOL_A },
    undefined,
  );
  assert.equal(result.ok, true, JSON.stringify(result));
});

test("resolveSchoolScope admits SPED_LEAD on a non-primary school via the assignments table", async () => {
  const db = fixtureDb({
    assignments: [
      { userId: U1, tenantId: TENANT, schoolId: SCHOOL_A, role: "SPED_LEAD" },
      { userId: U1, tenantId: TENANT, schoolId: SCHOOL_B, role: "SPED_LEAD" },
    ],
  });
  const result = await resolveSchoolScope(
    db,
    { role: "SPED_LEAD", tenantId: TENANT, sub: U1, schoolId: SCHOOL_A },
    SCHOOL_B,
  );
  assert.equal(result.ok, true, JSON.stringify(result));
  if (result.ok) assert.equal(result.schoolId, SCHOOL_B);
});

test("resolveSchoolScope rejects SPED_LEAD requesting a school they're not assigned to", async () => {
  const db = fixtureDb({
    assignments: [{ userId: U1, tenantId: TENANT, schoolId: SCHOOL_A, role: "SPED_LEAD" }],
  });
  const result = await resolveSchoolScope(
    db,
    { role: "SPED_LEAD", tenantId: TENANT, sub: U1, schoolId: SCHOOL_A },
    SCHOOL_B,
  );
  assert.equal(result.ok, false);
  if (!result.ok) {
    assert.equal(result.status, 403);
    assert.equal(result.error, "school_not_assigned");
  }
});

test("resolveSchoolScope rejects SPED_LEAD with no schoolId in request AND no schoolId on token", async () => {
  const result = await resolveSchoolScope(
    fixtureDb(),
    { role: "SPED_LEAD", tenantId: TENANT, sub: U1 },
    undefined,
  );
  assert.equal(result.ok, false);
  if (!result.ok) {
    assert.equal(result.status, 400);
    assert.equal(result.error, "school_not_selected");
  }
});

test("resolveSchoolScope rejects SCHOOL_ADMIN whose assignment was soft-deleted (stale JWT)", async () => {
  const db = fixtureDb({
    assignments: [
      {
        userId: U1,
        tenantId: TENANT,
        schoolId: SCHOOL_A,
        role: "SCHOOL_ADMIN",
        removedAt: new Date("2026-01-01T00:00:00Z"),
      },
    ],
  });
  const result = await resolveSchoolScope(
    db,
    { role: "SCHOOL_ADMIN", tenantId: TENANT, sub: U1, schoolId: SCHOOL_A },
    undefined,
  );
  assert.equal(result.ok, false);
  if (!result.ok) {
    assert.equal(result.status, 403);
    assert.equal(result.error, "assignment_revoked");
  }
});

test("resolveSchoolScope verifies a DISTRICT_ADMIN's requested school belongs to their tenant", async () => {
  const ownSchool = await resolveSchoolScope(
    fixtureDb(),
    { role: "DISTRICT_ADMIN", tenantId: TENANT, sub: U1 },
    SCHOOL_B,
  );
  assert.equal(ownSchool.ok, true, JSON.stringify(ownSchool));
  if (ownSchool.ok) assert.equal(ownSchool.schoolId, SCHOOL_B);

  const foreign = await resolveSchoolScope(
    fixtureDb(),
    { role: "DISTRICT_ADMIN", tenantId: TENANT, sub: U1 },
    FOREIGN_SCHOOL,
  );
  assert.equal(foreign.ok, false);
  if (!foreign.ok) assert.equal(foreign.error, "school_not_in_tenant");
});

test("resolveSchoolScope admits DISTRICT_ADMIN tenant-wide when no school is addressed", async () => {
  const result = await resolveSchoolScope(
    fixtureDb(),
    { role: "DISTRICT_ADMIN", tenantId: TENANT, sub: U1 },
    undefined,
  );
  assert.equal(result.ok, true);
  if (result.ok) {
    assert.equal(result.tenantId, TENANT);
    assert.equal(result.schoolId, undefined);
    assert.equal(result.ctx, null);
  }
});

test("resolveSchoolScope admits a legacy school-tenant admin via the typed adapter, never id equality", async () => {
  const result = await resolveSchoolScope(
    fixtureDb(),
    { role: "SCHOOL_ADMIN", tenantId: LEGACY_SCHOOL_TENANT, sub: U1 },
    LEGACY_SCHOOL_TENANT,
  );
  assert.equal(result.ok, true, JSON.stringify(result));
  if (result.ok) assert.equal(result.ctx?.mapping, "legacy_school_tenant");

  // The SAME id requested by an actor of a DIFFERENT tenant fails closed —
  // proof the adapter is a mapping, not an equality bypass.
  const foreign = await resolveSchoolScope(
    fixtureDb(),
    { role: "SCHOOL_ADMIN", tenantId: TENANT, sub: U1, schoolId: SCHOOL_A },
    LEGACY_SCHOOL_TENANT,
  );
  assert.equal(foreign.ok, false);
  if (!foreign.ok) assert.equal(foreign.error, "school_not_in_tenant");
});

test("resolveSchoolScope refuses PLATFORM_ADMIN outright (impersonation-only, P0-4)", async () => {
  const result = await resolveSchoolScope(
    fixtureDb(),
    { role: "PLATFORM_ADMIN", tenantId: TENANT, sub: U1 },
    SCHOOL_A,
  );
  assert.equal(result.ok, false);
  if (!result.ok) assert.equal(result.status, 403);
});

// ---------- Fastify-aware preHandler ----------

type FakeReply = {
  status: (n: number) => FakeReply;
  send: (body: any) => any;
  _status: number | null;
  _body: any;
};

function makeReply(): FakeReply {
  const r: any = {
    _status: null,
    _body: null,
    status(n: number) {
      r._status = n;
      return r;
    },
    send(body: any) {
      r._body = body;
      return body;
    },
  };
  return r;
}

function makeReq(
  headers: Record<string, string>,
  extras: {
    query?: any;
    body?: any;
    params?: any;
    db?: unknown;
  } = {},
) {
  return {
    headers,
    query: extras.query || {},
    body: extras.body || {},
    params: extras.params || {},
    server: { db: extras.db ?? fixtureDb() },
  } as any;
}

async function bearer(claims: Record<string, unknown>): Promise<Record<string, string>> {
  const token = await signJWT(claims as any);
  return { authorization: `Bearer ${token}` };
}

test("requireSchoolAdmin rejects missing authorization header with 401", async () => {
  const req = makeReq({});
  const reply = makeReply();
  await requireSchoolAdmin(req, reply);
  assert.equal(reply._status, 401);
});

test("requireSchoolAdmin rejects an invalid bearer token with 401", async () => {
  const req = makeReq({ authorization: "Bearer not-a-real-token" });
  const reply = makeReply();
  await requireSchoolAdmin(req, reply);
  assert.equal(reply._status, 401);
});

test("requireSchoolAdmin rejects PARENT role with 403", async () => {
  const headers = await bearer({ sub: U1, role: "PARENT", tenantId: TENANT });
  const req = makeReq(headers);
  const reply = makeReply();
  await requireSchoolAdmin(req, reply);
  assert.equal(reply._status, 403);
  assert.equal(reply._body?.error, "invalid_scope");
});

test("requireSchoolAdmin admits SCHOOL_ADMIN with a matching assignment and injects canonical scope", async () => {
  const headers = await bearer({
    sub: U1,
    role: "SCHOOL_ADMIN",
    tenantId: TENANT,
    schoolId: SCHOOL_A,
  });
  const db = fixtureDb({
    assignments: [{ userId: U1, tenantId: TENANT, schoolId: SCHOOL_A, role: "SCHOOL_ADMIN" }],
  });
  const req = makeReq(headers, { db });
  const reply = makeReply();
  await requireSchoolAdmin(req, reply);
  assert.equal(reply._status, null, JSON.stringify(reply._body));
  assert.equal(req.tenantId, TENANT);
  assert.equal(req.schoolId, SCHOOL_A);
  assert.notEqual(req.schoolId, req.tenantId);
  assert.equal(req.schoolScope?.schoolName, "School A");
});

test("requireSchoolAdmin rejects SCHOOL_ADMIN token without schoolId and no request override with 400", async () => {
  const headers = await bearer({ sub: U1, role: "SCHOOL_ADMIN", tenantId: TENANT });
  const req = makeReq(headers);
  const reply = makeReply();
  await requireSchoolAdmin(req, reply);
  assert.equal(reply._status, 400);
  assert.equal(reply._body?.error, "school_not_selected");
});

test("requireSchoolAdmin admits SPED_LEAD on an assigned school (new in Inc 24)", async () => {
  const headers = await bearer({
    sub: U1,
    role: "SPED_LEAD",
    tenantId: TENANT,
    schoolId: SCHOOL_A,
  });
  const db = fixtureDb({
    assignments: [{ userId: U1, tenantId: TENANT, schoolId: SCHOOL_A, role: "SPED_LEAD" }],
  });
  const req = makeReq(headers, { db });
  const reply = makeReply();
  await requireSchoolAdmin(req, reply);
  assert.equal(reply._status, null, JSON.stringify(reply._body));
  assert.equal(req.schoolId, SCHOOL_A);
});

test("requireSchoolAdmin rejects SPED_LEAD requesting a school they're not assigned to", async () => {
  const headers = await bearer({
    sub: U1,
    role: "SPED_LEAD",
    tenantId: TENANT,
    schoolId: SCHOOL_A,
  });
  const db = fixtureDb({
    assignments: [{ userId: U1, tenantId: TENANT, schoolId: SCHOOL_A, role: "SPED_LEAD" }],
  });
  const req = makeReq(headers, { db, query: { schoolId: SCHOOL_B } });
  const reply = makeReply();
  await requireSchoolAdmin(req, reply);
  assert.equal(reply._status, 403);
  assert.equal(reply._body?.error, "school_not_assigned");
});

test("requireSchoolAdmin admits DISTRICT_ADMIN and reads schoolId from query (own tenant only)", async () => {
  const headers = await bearer({ sub: U1, role: "DISTRICT_ADMIN", tenantId: TENANT });
  const req = makeReq(headers, { query: { schoolId: SCHOOL_B } });
  const reply = makeReply();
  await requireSchoolAdmin(req, reply);
  assert.equal(reply._status, null, JSON.stringify(reply._body));
  assert.equal(req.schoolId, SCHOOL_B);
});

test("requireSchoolAdmin refuses DISTRICT_ADMIN naming another tenant's school", async () => {
  const headers = await bearer({ sub: U1, role: "DISTRICT_ADMIN", tenantId: TENANT });
  const req = makeReq(headers, { query: { schoolId: FOREIGN_SCHOOL } });
  const reply = makeReply();
  await requireSchoolAdmin(req, reply);
  assert.equal(reply._status, 403);
  assert.equal(reply._body?.error, "school_not_in_tenant");
});

test("requireSchoolAdmin refuses a raw PLATFORM_ADMIN token (403, P0-4)", async () => {
  const headers = await bearer({ sub: U1, role: "PLATFORM_ADMIN", tenantId: TENANT });
  const req = makeReq(headers, { query: { schoolId: SCHOOL_A } });
  const reply = makeReply();
  await requireSchoolAdmin(req, reply);
  assert.equal(reply._status, 403);
});
