/**
 * Contract C-1 — the paged, server-searched school learner directory
 * (GET /api/school/learners with directory params), plus the legacy roster
 * shape staying byte-compatible for existing consumers.
 *
 * Fixtures use DISTINCT UUIDs for tenant and school (school-scope
 * canonicalization). Scale case: 10,000 learners inserted in bulk — the
 * endpoint must answer one PAGE with an honest total, never the roster.
 * DATABASE_URL required.
 */
import { test } from "node:test";
import assert from "node:assert/strict";

const SKIP = !process.env.DATABASE_URL;

async function bootstrap(learnerCount: number, opts?: { withBaselineFirst?: number }) {
  const Fastify = (await import("fastify")).default;
  const {
    createDb,
    users,
    tenants,
    schools,
    learners,
    learnerProfiles,
    iepProfiles,
    schoolAdminAssignments,
  } = await import("@aivo/db");
  const { signJWT } = await import("@aivo/security");
  const { registerSchoolRoutes } = await import("../src/routes/school");
  const db = createDb(process.env.DATABASE_URL!);
  const app = Fastify();
  (app as any).db = db;
  await registerSchoolRoutes(app as any);
  await app.ready();

  const stamp = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
  const [tenant] = await db
    .insert(tenants)
    .values({ name: `C1 District ${stamp}`, type: "B2B_DISTRICT" } as any)
    .returning();
  const [school] = await db
    .insert(schools)
    .values({ tenantId: tenant.id, name: `C1 Campus ${stamp}` } as any)
    .returning();
  assert.notEqual(school.id, tenant.id);

  const [admin] = await db
    .insert(users)
    .values({
      email: `c1-admin-${stamp}@aivo.dev`,
      name: "C1 Admin",
      role: "SCHOOL_ADMIN",
      tenantId: tenant.id,
      schoolId: school.id,
      passwordHash: "x",
    } as any)
    .returning();
  await db.insert(schoolAdminAssignments).values({
    tenantId: tenant.id,
    userId: admin.id,
    schoolId: school.id,
    role: "SCHOOL_ADMIN",
  } as any);

  // One anchor user satisfies the learner FK columns for bulk fixtures.
  const [anchor] = await db
    .insert(users)
    .values({
      email: `c1-anchor-${stamp}@aivo.dev`,
      name: "C1 Anchor",
      role: "PARENT",
      tenantId: tenant.id,
      passwordHash: "x",
    } as any)
    .returning();

  const learnerIds: string[] = [];
  const BATCH = 1000;
  for (let start = 0; start < learnerCount; start += BATCH) {
    const size = Math.min(BATCH, learnerCount - start);
    const values = Array.from({ length: size }, (_, i) => {
      const n = start + i;
      return {
        tenantId: tenant.id,
        userId: anchor.id,
        parentId: anchor.id,
        schoolId: school.id,
        // Zero-padded so lexical name order is deterministic.
        name: `C1 Learner ${String(n).padStart(5, "0")}`,
        gradeLevel: String((n % 12) + 1),
      };
    });
    const inserted = await db.insert(learners).values(values as any).returning({ id: learners.id, name: learners.name });
    for (const row of inserted as Array<{ id: string }>) learnerIds.push(row.id);
  }

  // Baselines for the first N learners (by insertion order == name order).
  const withBaseline = opts?.withBaselineFirst ?? 0;
  if (withBaseline > 0) {
    const sorted = [...learnerIds].slice(0, withBaseline);
    await db.insert(learnerProfiles).values(
      sorted.map((learnerId) => ({ tenantId: tenant.id, learnerId })) as any,
    );
    // The first baseline learner also receives services (finalised IEP).
    await db.insert(iepProfiles).values({ learnerId: sorted[0], lifecycleState: "finalised" } as any);
  }

  const token = await signJWT({
    sub: admin.id,
    role: "SCHOOL_ADMIN",
    email: admin.email,
    tenantId: tenant.id,
    schoolId: school.id,
  } as any);

  return {
    app,
    db,
    school,
    tenant,
    learnerIds,
    headers: { authorization: `Bearer ${token}` },
  };
}

async function teardown(app: any, db: any) {
  const { closeDb } = await import("@aivo/db");
  await app.close();
  await closeDb(db);
}

test("legacy roster shape is untouched when no directory params are sent", { skip: SKIP }, async () => {
  const ctx = await bootstrap(3);
  try {
    const res = await ctx.app.inject({
      method: "GET",
      url: `/api/school/learners?schoolId=${ctx.school.id}`,
      headers: ctx.headers,
    });
    assert.equal(res.statusCode, 200, res.body);
    const body = res.json() as { school: { id: string }; learners: unknown[]; rows?: unknown };
    assert.equal(body.school.id, ctx.school.id);
    assert.equal(body.learners.length, 3);
    assert.equal(body.rows, undefined);
  } finally {
    await teardown(ctx.app, ctx.db);
  }
});

test("paged envelope at 0 and 1 learners", { skip: SKIP }, async () => {
  for (const n of [0, 1]) {
    const ctx = await bootstrap(n);
    try {
      const res = await ctx.app.inject({
        method: "GET",
        url: `/api/school/learners?schoolId=${ctx.school.id}&limit=50`,
        headers: ctx.headers,
      });
      assert.equal(res.statusCode, 200, res.body);
      const body = res.json() as {
        rows: unknown[];
        total: number;
        serverSearched: boolean;
        nextCursor: string | null;
        missingSources: string[];
      };
      assert.equal(body.total, n);
      assert.equal(body.rows.length, n);
      assert.equal(body.serverSearched, true);
      assert.equal(body.nextCursor, null);
      assert.deepEqual(body.missingSources, ["enrollment"]);
    } finally {
      await teardown(ctx.app, ctx.db);
    }
  }
});

test("100 learners: search, sort, views and honest baseline flags", { skip: SKIP }, async () => {
  const ctx = await bootstrap(100, { withBaselineFirst: 30 });
  try {
    // Server-side search narrows by name.
    const search = await ctx.app.inject({
      method: "GET",
      url: `/api/school/learners?schoolId=${ctx.school.id}&q=${encodeURIComponent("Learner 00042")}&limit=50`,
      headers: ctx.headers,
    });
    assert.equal(search.statusCode, 200, search.body);
    const searchBody = search.json() as { rows: Array<{ name: string; baseline: string }>; total: number };
    assert.equal(searchBody.total, 1);
    assert.equal(searchBody.rows[0].name, "C1 Learner 00042");

    // needsBaseline view = learners WITHOUT a learner_profiles row (70).
    const needs = await ctx.app.inject({
      method: "GET",
      url: `/api/school/learners?schoolId=${ctx.school.id}&view=needsBaseline&limit=10`,
      headers: ctx.headers,
    });
    const needsBody = needs.json() as { rows: Array<{ baseline: string }>; total: number };
    assert.equal(needsBody.total, 70, JSON.stringify(needsBody.total));
    for (const row of needsBody.rows) assert.equal(row.baseline, "notStarted");

    // services view = finalised IEP (exactly 1 seeded).
    const services = await ctx.app.inject({
      method: "GET",
      url: `/api/school/learners?schoolId=${ctx.school.id}&view=services&limit=10`,
      headers: ctx.headers,
    });
    assert.equal((services.json() as { total: number }).total, 1);

    // Descending name sort.
    const sorted = await ctx.app.inject({
      method: "GET",
      url: `/api/school/learners?schoolId=${ctx.school.id}&sort=name&dir=desc&limit=1`,
      headers: ctx.headers,
    });
    assert.equal((sorted.json() as { rows: Array<{ name: string }> }).rows[0].name, "C1 Learner 00099");
  } finally {
    await teardown(ctx.app, ctx.db);
  }
});

test("10,000 learners: one page + cursors, never the roster", { skip: SKIP }, async () => {
  const ctx = await bootstrap(10_000);
  try {
    const first = await ctx.app.inject({
      method: "GET",
      url: `/api/school/learners?schoolId=${ctx.school.id}&limit=50`,
      headers: ctx.headers,
    });
    assert.equal(first.statusCode, 200);
    const firstBody = first.json() as {
      rows: Array<{ name: string; enrollment: null }>;
      total: number;
      nextCursor: string | null;
      prevCursor: string | null;
    };
    assert.equal(firstBody.total, 10_000);
    assert.equal(firstBody.rows.length, 50);
    assert.equal(firstBody.rows[0].name, "C1 Learner 00000");
    assert.equal(firstBody.rows[0].enrollment, null);
    assert.ok(firstBody.nextCursor);
    assert.equal(firstBody.prevCursor, null);

    // Follow the cursor: the next page starts where the first ended.
    const second = await ctx.app.inject({
      method: "GET",
      url: `/api/school/learners?schoolId=${ctx.school.id}&limit=50&cursor=${encodeURIComponent(firstBody.nextCursor!)}`,
      headers: ctx.headers,
    });
    const secondBody = second.json() as { rows: Array<{ name: string }>; prevCursor: string | null };
    assert.equal(secondBody.rows[0].name, "C1 Learner 00050");
    assert.ok(secondBody.prevCursor);
  } finally {
    await teardown(ctx.app, ctx.db);
  }
});

test("a garbage cursor clamps to the first page rather than erroring", { skip: SKIP }, async () => {
  const ctx = await bootstrap(2);
  try {
    const res = await ctx.app.inject({
      method: "GET",
      url: `/api/school/learners?schoolId=${ctx.school.id}&limit=50&cursor=not-a-cursor`,
      headers: ctx.headers,
    });
    assert.equal(res.statusCode, 200, res.body);
    assert.equal((res.json() as { rows: unknown[] }).rows.length, 2);
  } finally {
    await teardown(ctx.app, ctx.db);
  }
});
