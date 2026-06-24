/**
 * Per-therapist caseload drilldown — tenant-ownership authorization
 * (Inc 36).
 *
 * The Inc 34c endpoint `GET /admin/schools/:schoolId/caseload/:therapistId`
 * returns the full active learner roster for one therapist. Tenant
 * isolation is critical: a SCHOOL_ADMIN in tenant A must not be able to
 * read a therapist roster in tenant B even when handed a guessed
 * therapist uuid that happens to exist in tenant B.
 *
 * Coverage:
 *   - admin reads OWN-tenant therapist → 200
 *   - admin reads OTHER-tenant therapist → 404 (the cross-tenant guard
 *     in the route refuses to acknowledge therapists outside the
 *     caller's scope; 404 rather than 403 to avoid leaking existence)
 *   - admin in tenant A requesting :schoolId of tenant B → 403
 *     (forbidden_cross_tenant, caught by requireSchoolAdmin before the
 *     route handler even runs)
 *   - PLATFORM_ADMIN may read across tenants → 200
 *   - non-admin role (TEACHER) → 403
 *
 * DATABASE_URL required; skipped otherwise so the suite runs in CI
 * without a real Postgres but still gives full coverage when one's
 * available.
 */
import { test } from "node:test";
import assert from "node:assert";

const SKIP = !process.env.DATABASE_URL;

async function bootstrap() {
  const Fastify = (await import("fastify")).default;
  const { createDb, users, tenants, learners, caseloadAssignments } = await import(
    "@aivo/db"
  );
  const { signJWT } = await import("@aivo/security");
  const { registerSchoolOverviewRoutes } = await import(
    "../src/routes/school-overview"
  );
  const db = createDb(process.env.DATABASE_URL!);
  const app = Fastify();
  registerSchoolOverviewRoutes(app, db);
  await app.ready();

  const stamp = Date.now();
  const [tenantA] = await db
    .insert(tenants)
    .values({ name: `Drilldown A ${stamp}`, type: "B2B_SCHOOL" } as any)
    .returning();
  const [tenantB] = await db
    .insert(tenants)
    .values({ name: `Drilldown B ${stamp}`, type: "B2B_SCHOOL" } as any)
    .returning();

  const pwd =
    "$argon2id$v=19$m=65536,t=3,p=4$AAAAAAAAAAAAAAAAAAAAAA$AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA";

  const [adminA] = await db
    .insert(users)
    .values({
      email: `drilldown-admin-a-${stamp}@aivo.dev`,
      name: "School Admin A",
      role: "SCHOOL_ADMIN",
      tenantId: tenantA.id,
      passwordHash: pwd,
    } as any)
    .returning();

  // Two therapists — one in each tenant. The cross-tenant test will
  // hand admin A therapist B's uuid to verify the guard treats it as
  // not-found.
  const [therapistA] = await db
    .insert(users)
    .values({
      email: `drilldown-ot-a-${stamp}@aivo.dev`,
      name: "Therapist A",
      role: "THERAPIST",
      tenantId: tenantA.id,
      passwordHash: pwd,
    } as any)
    .returning();
  const [therapistB] = await db
    .insert(users)
    .values({
      email: `drilldown-ot-b-${stamp}@aivo.dev`,
      name: "Therapist B",
      role: "THERAPIST",
      tenantId: tenantB.id,
      passwordHash: pwd,
    } as any)
    .returning();

  // Tenant A has one learner under therapist A — enough to verify the
  // happy-path returns a non-empty roster.
  // Learners require parent_id + user_id. We reuse adminA as parent and
  // create a learner user to satisfy the FKs.
  const [learnerUserA] = await db
    .insert(users)
    .values({
      email: `drilldown-learner-a-${stamp}@aivo.dev`,
      name: "Learner User A",
      role: "LEARNER",
      tenantId: tenantA.id,
      passwordHash: pwd,
    } as any)
    .returning();
  const [learnerA] = await db
    .insert(learners)
    .values({
      tenantId: tenantA.id,
      userId: learnerUserA.id,
      parentId: adminA.id,
      name: "Alex Learner",
      gradeLevel: "K",
    } as any)
    .returning();
  await db.insert(caseloadAssignments).values({
    tenantId: tenantA.id,
    therapistUserId: therapistA.id,
    learnerId: learnerA.id,
    status: "active",
    assignedBy: adminA.id,
  } as any);

  const tokenA = await signJWT({
    sub: adminA.id,
    role: "SCHOOL_ADMIN",
    email: adminA.email,
    tenantId: tenantA.id,
  } as any);
  const tokenPlatform = await signJWT({
    sub: adminA.id,
    role: "PLATFORM_ADMIN",
    email: adminA.email,
    tenantId: tenantA.id,
  } as any);

  return {
    app,
    db,
    tenantA,
    tenantB,
    therapistA,
    therapistB,
    authA: { Authorization: `Bearer ${tokenA}` },
    authPlatform: { Authorization: `Bearer ${tokenPlatform}` },
  };
}

async function teardown(app: any, db: any) {
  const { closeDb } = await import("@aivo/db");
  await app.close();
  await closeDb(db);
}

test(
  "caseload drilldown: admin reads their OWN therapist (200)",
  { skip: SKIP },
  async () => {
    const { app, db, tenantA, therapistA, authA } = await bootstrap();
    try {
      const res = await app.inject({
        method: "GET",
        url: `/admin/schools/${tenantA.id}/caseload/${therapistA.id}`,
        headers: authA,
      });
      assert.equal(res.statusCode, 200, res.body);
      const body = res.json() as {
        schoolId: string;
        therapist: { id: string };
        learners: unknown[];
      };
      assert.equal(body.therapist.id, therapistA.id);
      // The seeded caseload row should round-trip — at least one
      // learner is present.
      assert.ok(body.learners.length >= 1);
    } finally {
      await teardown(app, db);
    }
  },
);

test(
  "caseload drilldown: admin handed a CROSS-tenant therapist id gets 404",
  { skip: SKIP },
  async () => {
    // The guard refuses to acknowledge therapists outside the caller's
    // tenant; 404 (not 403) so the response doesn't leak the existence
    // of a therapist in another tenant.
    const { app, db, tenantA, therapistB, authA } = await bootstrap();
    try {
      const res = await app.inject({
        method: "GET",
        url: `/admin/schools/${tenantA.id}/caseload/${therapistB.id}`,
        headers: authA,
      });
      assert.equal(res.statusCode, 404, res.body);
    } finally {
      await teardown(app, db);
    }
  },
);

test(
  "caseload drilldown: admin requesting ANOTHER tenant's :schoolId is refused (403)",
  { skip: SKIP },
  async () => {
    const { app, db, tenantB, therapistA, authA } = await bootstrap();
    try {
      const res = await app.inject({
        method: "GET",
        url: `/admin/schools/${tenantB.id}/caseload/${therapistA.id}`,
        headers: authA,
      });
      assert.equal(res.statusCode, 403, res.body);
      assert.equal(
        (res.json() as any).error,
        "forbidden_cross_tenant",
        res.body,
      );
    } finally {
      await teardown(app, db);
    }
  },
);

test(
  "caseload drilldown: platform admin may read across tenants (200)",
  { skip: SKIP },
  async () => {
    const { app, db, tenantB, therapistB, authPlatform } = await bootstrap();
    try {
      const res = await app.inject({
        method: "GET",
        url: `/admin/schools/${tenantB.id}/caseload/${therapistB.id}`,
        headers: authPlatform,
      });
      assert.equal(res.statusCode, 200, res.body);
    } finally {
      await teardown(app, db);
    }
  },
);

test(
  "caseload drilldown: a non-admin role (TEACHER) is forbidden (403)",
  { skip: SKIP },
  async () => {
    const { app, db, tenantA, therapistA } = await bootstrap();
    const { signJWT } = await import("@aivo/security");
    try {
      const token = await signJWT({
        sub: "00000000-0000-0000-0000-000000000000",
        role: "TEACHER",
        tenantId: tenantA.id,
      } as any);
      const res = await app.inject({
        method: "GET",
        url: `/admin/schools/${tenantA.id}/caseload/${therapistA.id}`,
        headers: { Authorization: `Bearer ${token}` },
      });
      assert.equal(res.statusCode, 403, res.body);
    } finally {
      await teardown(app, db);
    }
  },
);
