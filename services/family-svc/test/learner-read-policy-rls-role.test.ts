/**
 * Audit A01 / slice C01 — the family learner READ matrix on the
 * PRODUCTION-EQUIVALENT database role.
 *
 * family-svc deploys on the non-bypassing `app_runtime` role (migration 0106:
 * LOGIN, no BYPASSRLS, RLS on learners/users/…), so this suite mounts the
 * same route modules on a connection AS THAT ROLE and drives the same
 * scenario matrix as learner-read-policy-routes.test.ts. Fixtures are seeded
 * on the owner connection (DATABASE_URL), the way the migration/seed role
 * writes production rows. Two things are proven here that the owner-role
 * suite cannot:
 *
 *   1. the application policy (grant keys, expiry, tombstones, sensitivity)
 *      decides the read — RLS tenant isolation alone would let every
 *      same-tenant principal through;
 *   2. the routes still WORK on the RLS role for every legitimate reader
 *      (parent, self, in-tenant grants, teacher, caseload, and the
 *      cross-tenant legacy caregiver via learners_collaboration_read).
 *
 * The runtime URL is AIVO_RLS_RUNTIME_DATABASE_URL when set, otherwise
 * DATABASE_URL with the user swapped to `app_runtime` and no password (the
 * local cluster trusts it). Skips — loudly, with the reason — when there is
 * no DATABASE_URL, when the role cannot log in, or when the connected role
 * is not the production-equivalent one (superuser, BYPASSRLS, not
 * `app_runtime`, or the OWNER of `learners` — RLS without FORCE does not
 * bind owners): then the suite would prove nothing.
 *
 * Under AIVO_REQUIRE_DB_CERTIFICATION=1 (the CI DB-certification job, which
 * provisions a disposable `app_runtime` login and exports it as
 * AIVO_RLS_RUNTIME_DATABASE_URL) every one of those skips is a FAILURE, and
 * the implicit passwordless fallback is refused — the matrix must run on the
 * explicitly provisioned non-bypassing role, never on the owner.
 */
import { test, after } from "node:test";
import assert from "node:assert/strict";
import { seedMatrix, mountReadRoutes, runReadMatrix, get, type MatrixFixture } from "./helpers/learner-read-matrix.js";
import { DB_CERTIFICATION_REQUIRED, dbSuiteSkip, prerequisiteSkipOrFail } from "./helpers/db-gate.js";

const OWNER_URL = process.env.DATABASE_URL;
const SKIP = dbSuiteSkip();

function runtimeUrl(): string {
  if (process.env.AIVO_RLS_RUNTIME_DATABASE_URL) return process.env.AIVO_RLS_RUNTIME_DATABASE_URL;
  if (DB_CERTIFICATION_REQUIRED) {
    throw new Error(
      "AIVO_REQUIRE_DB_CERTIFICATION=1 requires an explicitly provisioned AIVO_RLS_RUNTIME_DATABASE_URL (a disposable app_runtime login); " +
        "the passwordless app_runtime fallback is for local trust-auth clusters only",
    );
  }
  const u = new URL(OWNER_URL!);
  u.username = "app_runtime";
  u.password = "";
  return u.toString();
}

let _shared: { app: any; ownerDb: any; runtimeDb: any; fx: MatrixFixture; skipReason: string | null } | null = null;
let _teardown: (() => Promise<void>) | null = null;

async function bootstrap() {
  if (_shared) return _shared;
  const { provisionTestDatabase, createDb, closeDb } = await import("@aivo/db");
  const { sql } = await import("drizzle-orm");
  const { initKeys } = await import("@aivo/security");
  await initKeys();
  const { db: ownerDb, teardown } = await provisionTestDatabase();

  let runtimeDb: any = null;
  let skipReason: string | null = null;
  try {
    runtimeDb = createDb(runtimeUrl());
    const rows = (await runtimeDb.execute(
      sql`select current_user as u, r.rolsuper as s, r.rolbypassrls as b,
                 (select tableowner from pg_tables where schemaname = 'public' and tablename = 'learners') as owner
            from pg_roles r where r.rolname = current_user`,
    )) as any;
    const row = (rows.rows ?? rows)[0] as { u: string; s: boolean; b: boolean; owner: string | null };
    if (row.s || row.b) {
      skipReason = `runtime role ${row.u} is superuser/bypassrls — RLS would not be enforced`;
    } else if (row.u !== "app_runtime") {
      skipReason = `runtime role is ${row.u}, not the production-equivalent app_runtime role`;
    } else if (row.owner === row.u) {
      skipReason = `runtime role ${row.u} owns learners — RLS without FORCE does not bind the owner`;
    }
  } catch (err) {
    skipReason = `cannot connect as the RLS runtime role: ${(err as Error).message}`;
  }
  if (skipReason) {
    if (DB_CERTIFICATION_REQUIRED) {
      // Close both pools first — an open pool keeps the test process alive.
      if (runtimeDb) await closeDb(runtimeDb);
      await teardown();
      prerequisiteSkipOrFail(skipReason); // throws: a certification run never skips this matrix
    }
    console.warn(`[learner-read-policy-rls-role] SKIP: ${skipReason}`);
  }

  const app = skipReason ? null : await mountReadRoutes(runtimeDb);
  const fx = skipReason ? (null as unknown as MatrixFixture) : await seedMatrix(ownerDb);
  _teardown = async () => {
    if (app) await app.close();
    if (runtimeDb) await closeDb(runtimeDb);
    await teardown();
  };
  _shared = { app, ownerDb, runtimeDb, fx, skipReason };
  return _shared;
}

after(async () => {
  if (_teardown) await _teardown();
  _shared = null;
  _teardown = null;
});

test("RLS role sanity: the runtime connection is bound by learners RLS", { skip: SKIP }, async (t) => {
  const { runtimeDb, ownerDb, skipReason, fx } = await bootstrap();
  if (skipReason) return t.skip(skipReason);
  const { sql } = await import("drizzle-orm");
  // Without a tenant context the RLS role sees NO learner rows at all, while
  // the owner sees the fixture — the two connections really are different.
  const unscoped = (await runtimeDb.execute(sql`select count(*)::int as n from learners where id = ${fx.learnerId}`)) as any;
  const owner = (await ownerDb.execute(sql`select count(*)::int as n from learners where id = ${fx.learnerId}`)) as any;
  assert.equal(((unscoped.rows ?? unscoped)[0] as any).n, 0, "app_runtime must see zero learners without app.tenant_id");
  assert.equal(((owner.rows ?? owner)[0] as any).n, 1, "owner connection sees the seeded learner");
});

test("family learner reads: per-action policy matrix on the app_runtime (RLS) role", { skip: SKIP }, async (t) => {
  const { app, fx, skipReason } = await bootstrap();
  if (skipReason) return t.skip(skipReason);
  await runReadMatrix(app, fx, "app_runtime");
});

test("curriculum target authorization respects teacher links under RLS", { skip: SKIP }, async (t) => {
  const { runtimeDb, ownerDb, fx, skipReason } = await bootstrap();
  if (skipReason) return t.skip(skipReason);
  const { verifyJWT } = await import("@aivo/security");
  const { learnerTeachers } = await import("@aivo/db");
  const { eq } = await import("drizzle-orm");
  const { unauthorizedLearners } = await import("../src/routes/curriculum-workspace.js");
  const teacher = await verifyJWT<{ sub: string; tenantId: string }>(fx.principals.teacher.token);
  const revoked = await verifyJWT<{ sub: string; tenantId: string }>(fx.principals.teacherRevoked.token);
  const expired = await verifyJWT<{ sub: string; tenantId: string }>(fx.principals.teacherExpired.token);
  const stranger = await verifyJWT<{ sub: string; tenantId: string }>(fx.principals.stranger.token);
  const crossTenant = await verifyJWT<{ sub: string; tenantId: string; email: string }>(fx.principals.crossTenant.token);
  const parent = await verifyJWT<{ sub: string }>(fx.principals.parent.token);
  assert.deepEqual(await unauthorizedLearners(runtimeDb, teacher.sub, teacher.tenantId, [fx.learnerId]), []);
  assert.deepEqual(await unauthorizedLearners(runtimeDb, revoked.sub, revoked.tenantId, [fx.learnerId]), [fx.learnerId]);
  assert.deepEqual(await unauthorizedLearners(runtimeDb, expired.sub, expired.tenantId, [fx.learnerId]), [fx.learnerId]);
  assert.deepEqual(await unauthorizedLearners(runtimeDb, stranger.sub, stranger.tenantId, [fx.learnerId]), [fx.learnerId]);
  const [link] = await ownerDb.insert(learnerTeachers).values({
    tenantId: teacher.tenantId,
    learnerId: fx.learnerId,
    teacherUserId: crossTenant.sub,
    teacherEmail: crossTenant.email,
    invitedBy: parent.sub,
    status: "ACCEPTED",
    acceptedAt: new Date(),
  }).returning();
  assert.deepEqual(await unauthorizedLearners(runtimeDb, crossTenant.sub, crossTenant.tenantId, [fx.learnerId]), []);
  await ownerDb.update(learnerTeachers).set({ source: "district" }).where(eq(learnerTeachers.id, link.id));
  assert.deepEqual(await unauthorizedLearners(runtimeDb, crossTenant.sub, crossTenant.tenantId, [fx.learnerId]), [fx.learnerId]);
});

test("RLS role: tenant separation alone is not the gate — same-tenant stranger is still denied", { skip: SKIP }, async (t) => {
  const { app, fx, skipReason } = await bootstrap();
  if (skipReason) return t.skip(skipReason);
  // The stranger is IN the learner's tenant, so a tenant-isolation policy
  // would show them the row; the per-action policy is what denies.
  const res = await get(app, `/api/family/learners/${fx.learnerId}/detail`, fx.principals.stranger.token);
  assert.equal(res.statusCode, 403, res.body);
  assert.deepEqual(res.json(), { error: "Access denied", code: "policy.denied_no_grant" });
});
