/**
 * School-scoped admin gate (Inc 24).
 *
 * Two layers of coverage:
 *
 *   1. The pure `resolveSchoolScope` decision function — every admit/deny
 *      branch, no Fastify involved, no real JWT.
 *   2. The Fastify-aware `requireSchoolAdmin` preHandler — real signed
 *      JWTs through `@aivo/security`, a mocked `req.server.db` that
 *      stands in for the assignments table.
 *
 * The hook admits SCHOOL_ADMIN / SPED_LEAD / DISTRICT_ADMIN. PLATFORM_ADMIN
 * is refused outright (redesign P0-4 — operators arrive via audited
 * impersonation carrying a customer role); SPED_LEAD is admitted at the
 * role-gate, with the
 * per-route `ensureSchoolPermission` enforcing fine-grained boundaries
 * (Staff/Teacher/UserManage remain denied because SPED_LEAD doesn't carry
 * those permissions).
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { signJWT } from "@aivo/security";
import {
  requireSchoolAdmin,
  resolveSchoolScope,
} from "../src/hooks/require-school-admin.js";

// ---------- Pure resolver ----------

interface AssignmentRow {
  schoolId: string;
  role: string;
}

/**
 * Mocked drizzle-style query builder: the resolver calls
 * `db.select(...).from(table)...` twice — first for the assignments
 * table, then for the legacy users.school_id lookup. We distinguish them
 * by call order on the mockDb instance.
 */
function mockDb(scenario: {
  assignments: AssignmentRow[];
  userRow?: { schoolId: string; role: string; tenantId: string } | null;
}) {
  let calls = 0;
  return {
    select(_columns?: unknown) {
      const which = calls === 0 ? "assignments" : "users";
      calls += 1;
      const api: any = {
        from(_t: unknown) {
          return api;
        },
        where(_w: unknown) {
          return api;
        },
        limit(_n: number) {
          return api;
        },
        then(resolve: (rows: unknown[]) => void) {
          if (which === "assignments") {
            resolve(scenario.assignments);
            return;
          }
          resolve(scenario.userRow ? [scenario.userRow] : []);
        },
      };
      return api;
    },
  };
}

test("resolveSchoolScope rejects unknown roles before any DB lookup", async () => {
  const db = mockDb({ assignments: [] });
  const result = await resolveSchoolScope(
    db,
    { role: "PARENT", tenantId: "t1", sub: "u1" },
    undefined,
  );
  assert.equal(result.ok, false);
  if (!result.ok) assert.equal(result.status, 403);
});

test("resolveSchoolScope rejects when no role is present", async () => {
  const db = mockDb({ assignments: [] });
  const result = await resolveSchoolScope(db, { tenantId: "t1" }, undefined);
  assert.equal(result.ok, false);
  if (!result.ok) assert.equal(result.status, 403);
});

test("resolveSchoolScope requires a tenant for every admitted role", async () => {
  const db = mockDb({ assignments: [] });
  for (const role of ["SCHOOL_ADMIN", "SPED_LEAD", "DISTRICT_ADMIN"]) {
    const result = await resolveSchoolScope(db, { role, sub: "u1" }, undefined);
    assert.equal(result.ok, false, `${role} without tenantId must fail`);
    if (!result.ok) assert.equal(result.status, 400);
  }
});

test("resolveSchoolScope admits SCHOOL_ADMIN whose JWT schoolId matches a durable assignment", async () => {
  const db = mockDb({
    assignments: [{ schoolId: "school-a", role: "SCHOOL_ADMIN" }],
  });
  const result = await resolveSchoolScope(
    db,
    { role: "SCHOOL_ADMIN", tenantId: "t1", sub: "u1", schoolId: "school-a" },
    undefined,
  );
  assert.equal(result.ok, true);
  if (result.ok) {
    assert.equal(result.tenantId, "t1");
    assert.equal(result.schoolId, "school-a");
  }
});

test("resolveSchoolScope admits SCHOOL_ADMIN via the legacy users.school_id pin (pre-migration)", async () => {
  const db = mockDb({
    assignments: [],
    userRow: { schoolId: "school-x", role: "SCHOOL_ADMIN", tenantId: "t1" },
  });
  const result = await resolveSchoolScope(
    db,
    { role: "SCHOOL_ADMIN", tenantId: "t1", sub: "u1", schoolId: "school-x" },
    undefined,
  );
  assert.equal(result.ok, true);
  if (result.ok) assert.equal(result.schoolId, "school-x");
});

test("resolveSchoolScope admits SPED_LEAD on a non-primary school via the assignments table", async () => {
  // A multi-school SPED lead: their JWT primary is school-a, but they
  // explicitly request school-b which they're also assigned to.
  const db = mockDb({
    assignments: [
      { schoolId: "school-a", role: "SPED_LEAD" },
      { schoolId: "school-b", role: "SPED_LEAD" },
    ],
  });
  const result = await resolveSchoolScope(
    db,
    { role: "SPED_LEAD", tenantId: "t1", sub: "u1", schoolId: "school-a" },
    "school-b",
  );
  assert.equal(result.ok, true);
  if (result.ok) assert.equal(result.schoolId, "school-b");
});

test("resolveSchoolScope rejects SPED_LEAD requesting a school they're not assigned to", async () => {
  const db = mockDb({
    assignments: [{ schoolId: "school-a", role: "SPED_LEAD" }],
  });
  const result = await resolveSchoolScope(
    db,
    { role: "SPED_LEAD", tenantId: "t1", sub: "u1", schoolId: "school-a" },
    "school-b",
  );
  assert.equal(result.ok, false);
  if (!result.ok) assert.equal(result.status, 403);
});

test("resolveSchoolScope rejects SPED_LEAD with no schoolId in request AND no schoolId on token", async () => {
  const db = mockDb({ assignments: [] });
  const result = await resolveSchoolScope(
    db,
    { role: "SPED_LEAD", tenantId: "t1", sub: "u1" },
    undefined,
  );
  assert.equal(result.ok, false);
  if (!result.ok) assert.equal(result.status, 400);
});

test("resolveSchoolScope rejects SCHOOL_ADMIN whose assignment was soft-deleted (stale JWT)", async () => {
  // The JWT still names school-a but the assignment was removed. Neither
  // the durable lookup nor the legacy pin returns the school → 403.
  const db = mockDb({ assignments: [] });
  const result = await resolveSchoolScope(
    db,
    { role: "SCHOOL_ADMIN", tenantId: "t1", sub: "u1", schoolId: "school-a" },
    undefined,
  );
  assert.equal(result.ok, false);
  if (!result.ok) assert.equal(result.status, 403);
});

test("resolveSchoolScope passes through DISTRICT_ADMIN's requested schoolId unchanged", async () => {
  const db = mockDb({ assignments: [] });
  const result = await resolveSchoolScope(
    db,
    { role: "DISTRICT_ADMIN", tenantId: "t1", sub: "u1" },
    "any-school",
  );
  assert.equal(result.ok, true);
  if (result.ok) {
    assert.equal(result.tenantId, "t1");
    assert.equal(result.schoolId, "any-school");
  }
});

// Redesign P0-4: a raw PLATFORM_ADMIN token is refused at this gate. The
// audited impersonation workflow mints a token carrying the CUSTOMER role
// (SCHOOL_ADMIN / SPED_LEAD / DISTRICT_ADMIN) + tenant + schoolId, so
// operators pass through the same branches as customer staff above.
test("resolveSchoolScope refuses PLATFORM_ADMIN outright (impersonation-only, P0-4)", async () => {
  const db = mockDb({ assignments: [] });
  for (const requested of [undefined, "any-school"]) {
    const result = await resolveSchoolScope(
      db,
      { role: "PLATFORM_ADMIN", sub: "u1", tenantId: "t-platform" },
      requested,
    );
    assert.equal(result.ok, false, "PLATFORM_ADMIN must be refused");
    if (!result.ok) assert.equal(result.status, 403);
  }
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

/**
 * The hook reads `(req.server as any)?.db` to call into the assignments
 * resolver. We attach a fresh mockDb per request so the call counter is
 * scoped correctly.
 */
function makeReq(
  headers: Record<string, string>,
  extras: {
    query?: any;
    body?: any;
    params?: any;
    db?: ReturnType<typeof mockDb>;
  } = {},
) {
  return {
    headers,
    query: extras.query || {},
    body: extras.body || {},
    params: extras.params || {},
    server: { db: extras.db ?? mockDb({ assignments: [] }) },
  } as any;
}

test("requireSchoolAdmin rejects missing authorization header with 401", async () => {
  const req = makeReq({});
  const reply = makeReply();
  await requireSchoolAdmin(req, reply);
  assert.equal(reply._status, 401);
});

test("requireSchoolAdmin rejects an invalid bearer token with 401", async () => {
  const req = makeReq({ authorization: "Bearer not-a-jwt" });
  const reply = makeReply();
  await requireSchoolAdmin(req, reply);
  assert.equal(reply._status, 401);
});

test("requireSchoolAdmin rejects PARENT role with 403", async () => {
  const token = await signJWT({
    sub: "u1",
    role: "PARENT",
    tenantId: "t1",
    email: "p@aivo.test",
  });
  const req = makeReq({ authorization: `Bearer ${token}` });
  const reply = makeReply();
  await requireSchoolAdmin(req, reply);
  assert.equal(reply._status, 403);
});

test("requireSchoolAdmin admits SCHOOL_ADMIN with a matching assignment and injects scope", async () => {
  const token = await signJWT({
    sub: "u1",
    role: "SCHOOL_ADMIN",
    tenantId: "t1",
    schoolId: "s1",
    email: "sa@aivo.test",
  });
  const req = makeReq(
    { authorization: `Bearer ${token}` },
    {
      db: mockDb({
        assignments: [{ schoolId: "s1", role: "SCHOOL_ADMIN" }],
      }),
    },
  );
  const reply = makeReply();
  await requireSchoolAdmin(req, reply);
  assert.equal(reply._status, null, "should not reject");
  assert.equal(req.tenantId, "t1");
  assert.equal(req.schoolId, "s1");
});

test("requireSchoolAdmin rejects SCHOOL_ADMIN token without schoolId and no request override with 400", async () => {
  const token = await signJWT({
    sub: "u1",
    role: "SCHOOL_ADMIN",
    tenantId: "t1",
    email: "sa@aivo.test",
  });
  const req = makeReq({ authorization: `Bearer ${token}` });
  const reply = makeReply();
  await requireSchoolAdmin(req, reply);
  assert.equal(reply._status, 400);
});

test("requireSchoolAdmin admits SPED_LEAD on an assigned school (new in Inc 24)", async () => {
  const token = await signJWT({
    sub: "u-sped",
    role: "SPED_LEAD",
    tenantId: "t1",
    schoolId: "school-a",
    email: "sped@aivo.test",
  });
  const req = makeReq(
    { authorization: `Bearer ${token}` },
    {
      db: mockDb({
        assignments: [{ schoolId: "school-a", role: "SPED_LEAD" }],
      }),
    },
  );
  const reply = makeReply();
  await requireSchoolAdmin(req, reply);
  assert.equal(reply._status, null);
  assert.equal(req.tenantId, "t1");
  assert.equal(req.schoolId, "school-a");
});

test("requireSchoolAdmin rejects SPED_LEAD requesting a school they're not assigned to", async () => {
  const token = await signJWT({
    sub: "u-sped",
    role: "SPED_LEAD",
    tenantId: "t1",
    schoolId: "school-a",
    email: "sped@aivo.test",
  });
  const req = makeReq(
    { authorization: `Bearer ${token}` },
    {
      query: { schoolId: "school-z" },
      db: mockDb({
        assignments: [{ schoolId: "school-a", role: "SPED_LEAD" }],
      }),
    },
  );
  const reply = makeReply();
  await requireSchoolAdmin(req, reply);
  assert.equal(reply._status, 403);
});

test("requireSchoolAdmin admits DISTRICT_ADMIN and reads schoolId from query", async () => {
  const token = await signJWT({
    sub: "u1",
    role: "DISTRICT_ADMIN",
    tenantId: "t1",
    email: "da@aivo.test",
  });
  const req = makeReq({ authorization: `Bearer ${token}` }, { query: { schoolId: "s2" } });
  const reply = makeReply();
  await requireSchoolAdmin(req, reply);
  assert.equal(reply._status, null);
  assert.equal(req.tenantId, "t1");
  assert.equal(req.schoolId, "s2");
});

test("requireSchoolAdmin refuses a raw PLATFORM_ADMIN token (403, P0-4)", async () => {
  const token = await signJWT({
    sub: "u1",
    role: "PLATFORM_ADMIN",
    email: "pa@aivo.test",
  });
  const req = makeReq({ authorization: `Bearer ${token}` }, { query: { schoolId: "s3" } });
  const reply = makeReply();
  await requireSchoolAdmin(req, reply);
  assert.equal(reply._status, 403);
});
