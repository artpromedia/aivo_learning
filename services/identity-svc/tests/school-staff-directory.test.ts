/**
 * The paged, server-searched school STAFF directory (GET /api/school/teachers
 * with directory params) — the staff mirror of contract C-1, added for the
 * Prompt 5 performance target: a 5,000-staff tenant answers one PAGE with an
 * honest total; the browser never downloads the roster for search or the
 * command palette. No directory params → the legacy full shape, unchanged.
 *
 * Fixtures use DISTINCT UUIDs for tenant and school (school-scope
 * canonicalization). DATABASE_URL required.
 */
import { test } from "node:test";
import assert from "node:assert/strict";

const SKIP = !process.env.DATABASE_URL;

async function bootstrap(staffCount: number) {
  const Fastify = (await import("fastify")).default;
  const { createDb, users, tenants, schools, schoolAdminAssignments, districtAdminInvites } =
    await import("@aivo/db");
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
    .values({ name: `C5 District ${stamp}`, type: "B2B_DISTRICT" } as any)
    .returning();
  const [school] = await db
    .insert(schools)
    .values({ tenantId: tenant.id, name: `C5 Campus ${stamp}` } as any)
    .returning();
  assert.notEqual(school.id, tenant.id);

  const [admin] = await db
    .insert(users)
    .values({
      email: `c5-admin-${stamp}@aivo.dev`,
      name: "C5 Admin",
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

  const BATCH = 1000;
  for (let start = 0; start < staffCount; start += BATCH) {
    const size = Math.min(BATCH, staffCount - start);
    const values = Array.from({ length: size }, (_, i) => {
      const n = start + i;
      return {
        // Zero-padded so lexical name order is deterministic.
        name: `C5 Staff ${String(n).padStart(5, "0")}`,
        email: `c5-staff-${stamp}-${String(n).padStart(5, "0")}@aivo.dev`,
        role: "TEACHER",
        tenantId: tenant.id,
        schoolId: school.id,
        passwordHash: "x",
      };
    });
    await db.insert(users).values(values as any);
  }

  // One live pending teacher invite — must ride the FIRST page only.
  await db.insert(districtAdminInvites).values({
    tenantId: tenant.id,
    email: `c5-pending-${stamp}@aivo.dev`,
    name: "C5 Pending Teacher",
    role: "TEACHER",
    schoolId: school.id,
    invitedBy: admin.id,
    tokenHash: `c5-hash-${stamp}`,
    expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
  } as any);

  const token = await signJWT({
    sub: admin.id,
    role: "SCHOOL_ADMIN",
    email: admin.email,
    tenantId: tenant.id,
    schoolId: school.id,
  } as any);

  return { app, db, school, tenant, headers: { authorization: `Bearer ${token}` } };
}

async function teardown(app: any, db: any) {
  const { closeDb } = await import("@aivo/db");
  await app.close();
  await closeDb(db);
}

test("legacy staff shape is untouched when no directory params are sent", { skip: SKIP }, async () => {
  const ctx = await bootstrap(3);
  try {
    const res = await ctx.app.inject({
      method: "GET",
      url: `/api/school/teachers?schoolId=${ctx.school.id}`,
      headers: ctx.headers,
    });
    assert.equal(res.statusCode, 200, res.body);
    const body = res.json() as {
      school: { id: string };
      teachers: unknown[];
      pendingInvites: unknown[];
      rows?: unknown;
      total?: unknown;
    };
    assert.equal(body.school.id, ctx.school.id);
    assert.equal(body.teachers.length, 3);
    assert.equal(body.pendingInvites.length, 1);
    assert.equal(body.rows, undefined);
    assert.equal(body.total, undefined);
  } finally {
    await teardown(ctx.app, ctx.db);
  }
});

test("5,000 staff: one page, honest total, cursors, invites on first page only", { skip: SKIP }, async () => {
  const ctx = await bootstrap(5_000);
  try {
    const first = await ctx.app.inject({
      method: "GET",
      url: `/api/school/teachers?schoolId=${ctx.school.id}&limit=50`,
      headers: ctx.headers,
    });
    assert.equal(first.statusCode, 200, first.body);
    const firstBody = first.json() as {
      school: { id: string };
      rows: Array<{ name: string; email: string }>;
      total: number;
      offset: number;
      serverSearched: boolean;
      nextCursor: string | null;
      prevCursor: string | null;
      pendingInvites?: Array<{ email: string; state: string; delivery: unknown }>;
      teachers?: unknown;
    };
    assert.equal(firstBody.school.id, ctx.school.id);
    assert.equal(firstBody.total, 5_000);
    assert.equal(firstBody.rows.length, 50);
    assert.equal(firstBody.offset, 0);
    assert.equal(firstBody.rows[0].name, "C5 Staff 00000");
    assert.equal(firstBody.serverSearched, true);
    assert.ok(firstBody.nextCursor);
    assert.equal(firstBody.prevCursor, null);
    assert.equal(firstBody.teachers, undefined);
    // The bounded invite panel rides page 1 with a derived lifecycle state.
    assert.equal(firstBody.pendingInvites?.length, 1);
    assert.ok(firstBody.pendingInvites![0].state);

    // Follow the cursor: page 2 starts where page 1 ended, carries no invites.
    const second = await ctx.app.inject({
      method: "GET",
      url: `/api/school/teachers?schoolId=${ctx.school.id}&limit=50&cursor=${encodeURIComponent(firstBody.nextCursor!)}`,
      headers: ctx.headers,
    });
    const secondBody = second.json() as {
      rows: Array<{ name: string }>;
      offset: number;
      prevCursor: string | null;
      pendingInvites?: unknown;
    };
    assert.equal(secondBody.rows[0].name, "C5 Staff 00050");
    assert.equal(secondBody.offset, 50);
    assert.ok(secondBody.prevCursor);
    assert.equal(secondBody.pendingInvites, undefined);

    // Server-side search narrows by name…
    const byName = await ctx.app.inject({
      method: "GET",
      url: `/api/school/teachers?schoolId=${ctx.school.id}&q=${encodeURIComponent("Staff 00042")}&limit=50`,
      headers: ctx.headers,
    });
    const byNameBody = byName.json() as { rows: Array<{ name: string }>; total: number; nextCursor: string | null };
    assert.equal(byNameBody.total, 1);
    assert.equal(byNameBody.rows[0].name, "C5 Staff 00042");
    assert.equal(byNameBody.nextCursor, null);

    // …and by email.
    const byEmail = await ctx.app.inject({
      method: "GET",
      url: `/api/school/teachers?schoolId=${ctx.school.id}&q=${encodeURIComponent("c5-staff-")}&limit=10`,
      headers: ctx.headers,
    });
    assert.equal((byEmail.json() as { total: number }).total, 5_000);

    // ILIKE metacharacters are escaped: a literal "%" matches nothing rather
    // than everything.
    const wildcard = await ctx.app.inject({
      method: "GET",
      url: `/api/school/teachers?schoolId=${ctx.school.id}&q=${encodeURIComponent("%")}&limit=10`,
      headers: ctx.headers,
    });
    assert.equal((wildcard.json() as { total: number }).total, 0);

    // Descending name sort.
    const sorted = await ctx.app.inject({
      method: "GET",
      url: `/api/school/teachers?schoolId=${ctx.school.id}&sort=name&dir=desc&limit=1`,
      headers: ctx.headers,
    });
    assert.equal((sorted.json() as { rows: Array<{ name: string }> }).rows[0].name, "C5 Staff 04999");

    // A garbage cursor clamps to the first page rather than erroring.
    const garbage = await ctx.app.inject({
      method: "GET",
      url: `/api/school/teachers?schoolId=${ctx.school.id}&limit=10&cursor=not-a-cursor`,
      headers: ctx.headers,
    });
    assert.equal(garbage.statusCode, 200, garbage.body);
    assert.equal((garbage.json() as { offset: number }).offset, 0);
  } finally {
    await teardown(ctx.app, ctx.db);
  }
});
