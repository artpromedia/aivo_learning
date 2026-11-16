/**
 * X29 — the homework district-admin scope lookups under the REAL
 * non-bypassing role (`app_runtime`).
 *
 * `users` and `learners` carry row-level security (0106) that the owner role
 * never feels. routes/homework.ts looked the learner up (verifyLearnerOwnership,
 * every single-learner drilldown) and the parent and its children up (GET
 * /api/tutors/homework/parent/:parentId) on the bare connection, so under
 * app_runtime a same-tenant DISTRICT_ADMIN found nobody and was refused. The
 * lookups now run inside the admin's own tenant context (withTenantContext).
 * Mounted on an app_runtime connection, this suite proves:
 *
 *   - a same-tenant district admin with a support reason reads one learner's
 *     homework and the parent's children list (both were a 403);
 *   - another tenant's district admin is still refused on both;
 *   - X30: a learner the district has released is refused on the single-learner
 *     drilldown, as on the list.
 *
 * Fixtures are written through the owner connection (DATABASE_URL). Gated on
 * AIVO_C02_PG_RUNTIME_URL — a URL for the SAME database that runs as
 * `app_runtime` (comms-svc thread-access-rls-role.test.ts uses the same gate;
 * locally `postgres://<owner>@127.0.0.1:5432/<db>?role=app_runtime` works,
 * since postgres.js sends `role` as a startup parameter). Skipped without it.
 */
import { after, before, describe, it } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import Fastify, { type FastifyInstance } from "fastify";
import { dbSuiteRuntimeUrl, dbSuiteSkip } from "./helpers/db-gate.js";

// Both skip without their URL; both FAIL without it under AIVO_REQUIRE_DB_CERTIFICATION=1.
const SKIP_NO_DB = dbSuiteSkip();
const RUNTIME_URL = dbSuiteRuntimeUrl();
const SKIP = SKIP_NO_DB || !RUNTIME_URL;
const REASON = { "x-support-reason": "district ticket 7781" };

let app: FastifyInstance;
let h: any = null;

before(async () => {
  if (SKIP) return;
  const s: any = await import("@aivo/db");
  const sec: any = await import("@aivo/security");
  const { eq, inArray, sql } = await import("drizzle-orm");
  const { registerHomeworkRoutes } = await import("../src/routes/homework.js");
  const { registerAuthHook } = await import("../src/lib/tenant.js");
  await sec.initKeys();
  const owner = s.createDb(process.env.DATABASE_URL!);
  const runtime = s.createDb(RUNTIME_URL!);
  const who: any = await runtime.execute(
    sql`SELECT current_user AS u, (SELECT rolbypassrls FROM pg_roles WHERE rolname = current_user) AS bypass`,
  );
  const row = (Array.isArray(who) ? who : (who.rows ?? []))[0];
  assert.equal(row.u, "app_runtime");
  assert.equal(row.bypass, false);

  const tenantA = randomUUID();
  const tenantB = randomUUID();
  const parentId = randomUUID();
  const kid = { own: randomUUID(), released: randomUUID() };
  const kidUser = { own: randomUUID(), released: randomUUID() };
  const adminA = randomUUID();
  const adminB = randomUUID();
  await owner.insert(s.tenants).values([
    { id: tenantA, name: "X29 A", slug: `x29-a-${tenantA.slice(0, 8)}` },
    { id: tenantB, name: "X29 B", slug: `x29-b-${tenantB.slice(0, 8)}` },
  ]);
  await owner.insert(s.users).values([
    { id: parentId, tenantId: tenantA, name: "X29 parent", email: `${parentId}@t.test`, role: "PARENT" },
    { id: kidUser.own, tenantId: tenantA, name: "Kid own", role: "LEARNER" },
    { id: kidUser.released, tenantId: tenantA, name: "Kid released", role: "LEARNER" },
  ]);
  await owner.insert(s.learners).values([
    { id: kid.own, tenantId: tenantA, userId: kidUser.own, name: "Kid own", parentId },
    {
      id: kid.released,
      tenantId: tenantA,
      userId: kidUser.released,
      name: "Kid released",
      parentId,
      districtReleasedAt: new Date(Date.now() - 86_400_000),
    },
  ]);
  const assignments = await owner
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

  // Without a tenant context the runtime role sees no learner — the failure
  // X29 fixes.
  const bare = await runtime.select({ id: s.learners.id }).from(s.learners).where(eq(s.learners.id, kid.own));
  assert.equal(bare.length, 0, "RLS is live on this connection");

  app = Fastify({ logger: false });
  registerAuthHook(app);
  registerHomeworkRoutes(app, runtime);
  await app.ready();

  const kidIds = Object.values(kid);
  const cleanup = async () => {
    await owner.delete(s.homeworkAssignments).where(inArray(s.homeworkAssignments.id, assignments.map((a: any) => a.id)));
    await owner.delete(s.learners).where(inArray(s.learners.id, kidIds));
    await owner.delete(s.users).where(inArray(s.users.tenantId, [tenantA, tenantB]));
    await owner.delete(s.tenants).where(inArray(s.tenants.id, [tenantA, tenantB]));
    await owner.$client?.end?.();
    await runtime.$client?.end?.();
  };
  h = { sec, tenantA, tenantB, parentId, kid, adminA, adminB, cleanup };
});

after(async () => {
  if (!h) return;
  await app.close();
  await h.cleanup();
});

async function get(url: string, caller: { sub: string; role: string; tenantId: string }, headers: Record<string, string> = {}) {
  const token = await h.sec.signJWT(caller, "5m");
  const res = await app.inject({ method: "GET", url, headers: { authorization: `Bearer ${token}`, ...headers } });
  return { status: res.statusCode, body: res.json() };
}

describe("homework district-admin scope under app_runtime (X29)", { skip: SKIP }, () => {
  it("a same-tenant district admin reads one learner's homework", async () => {
    const r = await get(`/api/tutors/homework/learner/${h.kid.own}`, { sub: h.adminA, role: "DISTRICT_ADMIN", tenantId: h.tenantA }, REASON);
    assert.equal(r.status, 200, JSON.stringify(r.body));
    assert.equal(r.body.assignments.length, 1);
  });

  it("a same-tenant district admin reads the parent's children list (the district's unreleased child only)", async () => {
    const r = await get(`/api/tutors/homework/parent/${h.parentId}`, { sub: h.adminA, role: "DISTRICT_ADMIN", tenantId: h.tenantA }, REASON);
    assert.equal(r.status, 200, JSON.stringify(r.body));
    assert.deepEqual(r.body.children.map((c: any) => c.learnerId), [h.kid.own]);
  });

  it("another tenant's district admin is refused on both", async () => {
    const caller = { sub: h.adminB, role: "DISTRICT_ADMIN", tenantId: h.tenantB };
    assert.equal((await get(`/api/tutors/homework/learner/${h.kid.own}`, caller, REASON)).status, 403);
    assert.equal((await get(`/api/tutors/homework/parent/${h.parentId}`, caller, REASON)).status, 403);
  });

  it("X30: a released learner is refused on the single-learner drilldown, as on the list", async () => {
    const r = await get(`/api/tutors/homework/learner/${h.kid.released}`, { sub: h.adminA, role: "DISTRICT_ADMIN", tenantId: h.tenantA }, REASON);
    assert.equal(r.status, 403, JSON.stringify(r.body));
  });
});
