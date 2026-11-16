/**
 * GET /api/tutors/homework/parent/:parentId — the admin drilldown fence on
 * real Postgres (ported from PR #429, source 1119f377c; skips without
 * DATABASE_URL).
 *
 * The fake-db suite (homework-parent-route-admin-fence.test.ts) ignores
 * WHERE clauses, so it can only see the fence through the rows it returns.
 * This suite runs the real queries and the real hash-chained audit append,
 * with the service's own auth hook registered so the audit row's `userId`
 * is the acting admin — exactly as in production.
 *
 * Synthetic family: one parent in tenant A with three children —
 *   - `own`       in tenant A (the district's learner);
 *   - `released`  in tenant A, released from the district;
 *   - `elsewhere` in tenant B.
 *
 * Covered: the parent's own read (unchanged) · PLATFORM_ADMIN with and
 * without `x-support-reason` · DISTRICT_ADMIN own tenant / other tenant /
 * no tenant · unknown parent · delegated access (caregiver grant, co-parent
 * seat, teacher link) which is single-learner authority and never opens
 * this parent-keyed list · one durable TUTOR_SUPPORT_ACCESS_READ row per
 * child actually served, and none for a refusal.
 */
import { after, before, describe, it } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import Fastify, { type FastifyInstance } from "fastify";
import { dbSuiteSkip } from "./helpers/db-gate.js";

const SKIP = dbSuiteSkip(); // skips without a DB; FAILS without one under AIVO_REQUIRE_DB_CERTIFICATION=1

let app: FastifyInstance;
let h: any = null;

before(async () => {
  if (SKIP) return;
  const s: any = await import("@aivo/db");
  const sec: any = await import("@aivo/security");
  const { eq, inArray } = await import("drizzle-orm");
  const { registerHomeworkRoutes } = await import("../src/routes/homework.js");
  const { registerAuthHook } = await import("../src/lib/tenant.js");
  await sec.initKeys();
  const { db, teardown } = await s.provisionTestDatabase();
  app = Fastify({ logger: false });
  registerAuthHook(app);
  registerHomeworkRoutes(app, db);
  await app.ready();

  const tenantA = randomUUID();
  const tenantB = randomUUID();
  const parentId = randomUUID();
  const kid = { own: randomUUID(), released: randomUUID(), elsewhere: randomUUID() };
  const kidUser = { own: randomUUID(), released: randomUUID(), elsewhere: randomUUID() };
  const ids = {
    platformAdmin: randomUUID(),
    districtAdminA: randomUUID(),
    districtAdminB: randomUUID(),
    schoolAdmin: randomUUID(),
    caregiver: randomUUID(),
    coParent: randomUUID(),
    teacher: randomUUID(),
    otherParent: randomUUID(),
  };
  await db.insert(s.tenants).values([
    { id: tenantA, name: "Parent fence A", slug: `pf-a-${tenantA.slice(0, 8)}` },
    { id: tenantB, name: "Parent fence B", slug: `pf-b-${tenantB.slice(0, 8)}` },
  ]);
  const user = (id: string, tenantId: string, role: string) => ({
    id,
    tenantId,
    name: `Synthetic ${role}`,
    email: `${id}@t.test`,
    role,
  });
  await db.insert(s.users).values([
    user(parentId, tenantA, "PARENT"),
    user(ids.otherParent, tenantA, "PARENT"),
    user(ids.platformAdmin, tenantB, "PLATFORM_ADMIN"),
    user(ids.districtAdminA, tenantA, "DISTRICT_ADMIN"),
    user(ids.districtAdminB, tenantB, "DISTRICT_ADMIN"),
    user(ids.schoolAdmin, tenantA, "SCHOOL_ADMIN"),
    user(ids.caregiver, tenantA, "CAREGIVER"),
    user(ids.coParent, tenantA, "PARENT"),
    user(ids.teacher, tenantA, "TEACHER"),
    { id: kidUser.own, tenantId: tenantA, name: "Kid own", role: "LEARNER" },
    { id: kidUser.released, tenantId: tenantA, name: "Kid released", role: "LEARNER" },
    { id: kidUser.elsewhere, tenantId: tenantB, name: "Kid elsewhere", role: "LEARNER" },
  ]);
  await db.insert(s.learners).values([
    { id: kid.own, tenantId: tenantA, userId: kidUser.own, name: "Kid own", parentId },
    {
      id: kid.released,
      tenantId: tenantA,
      userId: kidUser.released,
      name: "Kid released",
      parentId,
      districtReleasedAt: new Date(Date.now() - 86_400_000),
    },
    { id: kid.elsewhere, tenantId: tenantB, userId: kidUser.elsewhere, name: "Kid elsewhere", parentId },
  ]);

  // Delegated access the platform models, all on the district's own child.
  const [grant] = await db
    .insert(s.learnerAccessGrants)
    .values({
      tenantId: tenantA,
      learnerId: kid.own,
      grantedBy: parentId,
      userId: ids.caregiver,
      relationship: "caregiver",
      invitationSource: "parent_invited",
      status: "ACCEPTED",
      acceptedAt: new Date(),
    })
    .returning();
  await db
    .insert(s.accessGrantPermissions)
    .values({ grantId: grant.id, permissionKey: "caregiver.assignments.view", grantedBy: parentId });
  await db.insert(s.learnerParents).values({
    tenantId: tenantA,
    learnerId: kid.own,
    userId: ids.coParent,
    parentEmail: `${ids.coParent}@t.test`,
    status: "ACCEPTED",
    invitedBy: parentId,
  });
  await db.insert(s.learnerTeachers).values({
    tenantId: tenantA,
    learnerId: kid.own,
    teacherUserId: ids.teacher,
    teacherEmail: `${ids.teacher}@t.test`,
    status: "ACCEPTED",
    acceptedAt: new Date(),
    invitedBy: parentId,
  });

  const assignments = await db
    .insert(s.homeworkAssignments)
    .values(
      Object.values(kid).map((learnerId) => ({
        learnerId,
        subject: "MATH",
        status: "READY",
        homeworkMode: "SUPPORTED",
        extractedProblems: [{ q: "2+2" }],
        adaptedProblems: [],
      })) as any,
    )
    .returning();

  const kidIds = Object.values(kid);
  // Chain order (seq), so "the rows a request added" can be read as the tail
  // of the list. Without it the order is whatever the planner returns.
  const supportRows = async () =>
    (
      await db
        .select()
        .from(s.auditEvents)
        .where(eq(s.auditEvents.eventType, "TUTOR_SUPPORT_ACCESS_READ"))
        .orderBy(s.auditEvents.seq)
    ).filter((r: any) => kidIds.includes(r.details?.learnerId));

  const cleanup = async () => {
    await db.delete(s.homeworkAssignments).where(inArray(s.homeworkAssignments.id, assignments.map((a: any) => a.id)));
    await db.delete(s.accessGrantPermissions).where(eq(s.accessGrantPermissions.grantId, grant.id));
    await db.delete(s.learnerAccessGrants).where(eq(s.learnerAccessGrants.id, grant.id));
    await db.delete(s.learnerParents).where(inArray(s.learnerParents.learnerId, kidIds));
    await db.delete(s.learnerTeachers).where(inArray(s.learnerTeachers.learnerId, kidIds));
    await db.delete(s.learners).where(inArray(s.learners.id, kidIds));
    await db.delete(s.users).where(inArray(s.users.tenantId, [tenantA, tenantB]));
    await db.delete(s.tenants).where(inArray(s.tenants.id, [tenantA, tenantB]));
  };

  h = { db, teardown, cleanup, sec, tenantA, tenantB, parentId, kid, ids, supportRows };
});

after(async () => {
  if (!h) return;
  await app.close();
  try {
    await h.cleanup();
  } finally {
    await h.teardown();
  }
});

async function readParent(
  caller: { sub: string; role: string; tenantId?: string },
  headers: Record<string, string> = {},
  parentId: string = h.parentId,
) {
  const token = await h.sec.signJWT({ ...caller, email: `${caller.sub}@t.test` }, "5m");
  const res = await app.inject({
    method: "GET",
    url: `/api/tutors/homework/parent/${parentId}`,
    headers: { authorization: `Bearer ${token}`, ...headers },
  });
  return { status: res.statusCode, body: res.json() };
}

const REASON = { "x-support-reason": "parent ticket 4821" };
const servedIds = (body: any) => body.children.map((c: any) => c.learnerId).sort();

describe("homework parent route — admin drilldown fence on real Postgres", { skip: SKIP }, () => {
  it("the parent reads all of their own children, with no support reason and no audit row", async () => {
    const before = (await h.supportRows()).length;
    const res = await readParent({ sub: h.parentId, role: "PARENT", tenantId: h.tenantA });
    assert.equal(res.status, 200, JSON.stringify(res.body));
    assert.deepEqual(servedIds(res.body), Object.values(h.kid).sort());
    assert.equal(res.body.children.every((c: any) => c.assignments.length === 1), true);
    assert.equal((await h.supportRows()).length, before, "the parent's own read is not a drilldown");
  });

  it("refusals serve nothing and write no support-access row", async () => {
    const before = (await h.supportRows()).length;
    const A = h.tenantA;
    const B = h.tenantB;
    const cases: Array<[string, { sub: string; role: string; tenantId?: string }, Record<string, string>]> = [
      ["PLATFORM_ADMIN without a reason", { sub: h.ids.platformAdmin, role: "PLATFORM_ADMIN", tenantId: B }, {}],
      ["PLATFORM_ADMIN with a blank reason", { sub: h.ids.platformAdmin, role: "PLATFORM_ADMIN", tenantId: B }, { "x-support-reason": "   " }],
      ["own-tenant DISTRICT_ADMIN without a reason", { sub: h.ids.districtAdminA, role: "DISTRICT_ADMIN", tenantId: A }, {}],
      // Tenant B's admin is refused on the PARENT's tenant, even though one
      // of this parent's children is a tenant B learner.
      ["DISTRICT_ADMIN of another tenant", { sub: h.ids.districtAdminB, role: "DISTRICT_ADMIN", tenantId: B }, REASON],
      ["DISTRICT_ADMIN without a tenant claim", { sub: h.ids.districtAdminA, role: "DISTRICT_ADMIN" }, REASON],
      ["same-tenant SCHOOL_ADMIN", { sub: h.ids.schoolAdmin, role: "SCHOOL_ADMIN", tenantId: A }, REASON],
      ["another parent in the tenant", { sub: h.ids.otherParent, role: "PARENT", tenantId: A }, REASON],
      // Delegated access is authority over ONE learner's granted surfaces;
      // it never opens the owning parent's cross-learner list.
      ["caregiver with an accepted assignments grant", { sub: h.ids.caregiver, role: "CAREGIVER", tenantId: A }, {}],
      ["co-parent with an accepted seat", { sub: h.ids.coParent, role: "PARENT", tenantId: A }, {}],
      ["teacher with a live link", { sub: h.ids.teacher, role: "TEACHER", tenantId: A }, REASON],
    ];
    for (const [label, caller, headers] of cases) {
      const res = await readParent(caller, headers);
      assert.equal(res.status, 403, label);
      assert.deepEqual(res.body, { error: "Access denied" }, label);
    }
    assert.equal((await h.supportRows()).length, before);
  });

  it("the delegated callers refused here still read the one learner they hold authority over", async () => {
    // Guards against "fixing" the parent route by breaking the single-learner
    // read policy (homework-caregiver-grant-read.test.ts owns that contract).
    for (const [sub, role] of [
      [h.ids.caregiver, "CAREGIVER"],
      [h.ids.coParent, "PARENT"],
      [h.ids.teacher, "TEACHER"],
    ] as const) {
      const token = await h.sec.signJWT({ sub, role, tenantId: h.tenantA, email: `${sub}@t.test` }, "5m");
      const res = await app.inject({
        method: "GET",
        url: `/api/tutors/homework/learner/${h.kid.own}`,
        headers: { authorization: `Bearer ${token}` },
      });
      assert.equal(res.statusCode, 200, `${role}: ${res.body}`);
    }
  });

  it("an own-tenant DISTRICT_ADMIN with a reason is served only the district's own unreleased learner, audited", async () => {
    const before = await h.supportRows();
    const res = await readParent({ sub: h.ids.districtAdminA, role: "DISTRICT_ADMIN", tenantId: h.tenantA }, REASON);
    assert.equal(res.status, 200, JSON.stringify(res.body));
    assert.deepEqual(servedIds(res.body), [h.kid.own], "not the released child, not the tenant B child");

    const added = (await h.supportRows()).slice(before.length);
    assert.equal(added.length, 1, "one row per child served — and none for a child that was not");
    const [row] = added;
    assert.equal(row.details.learnerId, h.kid.own);
    assert.equal(row.tenantId, h.tenantA);
    assert.equal(row.userId, h.ids.districtAdminA, "attributed to the acting admin");
    assert.equal(row.resourceType, "learner_scope");
    assert.equal(row.details.supportReason, REASON["x-support-reason"]);
    assert.equal(row.details.role, "DISTRICT_ADMIN");
    assert.equal(row.details.parentId, h.parentId);
    assert.equal(row.details.route, `/api/tutors/homework/parent/${h.parentId}`);
    assert.ok(row.hash && typeof row.prevHash === "string", "hash-chained through appendAudit");
    assert.ok(!("assignments" in row.details), "attribution only, never homework content");
  });

  it("PLATFORM_ADMIN with a reason is served every child, each audited under the child's own tenant", async () => {
    const before = await h.supportRows();
    const res = await readParent({ sub: h.ids.platformAdmin, role: "PLATFORM_ADMIN", tenantId: h.tenantB }, REASON);
    assert.equal(res.status, 200, JSON.stringify(res.body));
    assert.deepEqual(servedIds(res.body), Object.values(h.kid).sort());

    const added = (await h.supportRows()).slice(before.length);
    assert.equal(added.length, 3);
    const tenantByKid = new Map(added.map((r: any) => [r.details.learnerId, r.tenantId]));
    assert.equal(tenantByKid.get(h.kid.own), h.tenantA);
    assert.equal(tenantByKid.get(h.kid.released), h.tenantA);
    assert.equal(tenantByKid.get(h.kid.elsewhere), h.tenantB);
    for (const row of added) {
      assert.equal(row.userId, h.ids.platformAdmin);
      assert.equal(row.details.role, "PLATFORM_ADMIN");
      assert.equal(row.details.parentId, h.parentId);
    }
  });

  it("an unknown or malformed parent id: a district admin is refused, platform support gets an empty list", async () => {
    const before = (await h.supportRows()).length;
    const districtAdmin = { sub: h.ids.districtAdminA, role: "DISTRICT_ADMIN", tenantId: h.tenantA };
    const platformAdmin = { sub: h.ids.platformAdmin, role: "PLATFORM_ADMIN", tenantId: h.tenantB };

    assert.equal((await readParent(districtAdmin, REASON, randomUUID())).status, 403);
    assert.equal((await readParent(districtAdmin, REASON, "not-a-uuid")).status, 403);
    assert.equal((await readParent(platformAdmin, REASON, "not-a-uuid")).status, 403);

    const empty = await readParent(platformAdmin, REASON, randomUUID());
    assert.equal(empty.status, 200);
    assert.deepEqual(empty.body, { children: [] });
    assert.equal((await h.supportRows()).length, before, "no child was read, so no row is written");
  });
});
