/**
 * WS4 (redesign addendum C1/C2/C3/C5/C7) — district and school admin reads
 * and mutations in identity-svc, against a real Postgres via Fastify.inject.
 *
 * Covers: read states (ready / empty / not_configured) and readAt; 503
 * temporarily_unavailable on a failed read (never 200 + []); cursor pages;
 * staff MFA / activity / dormancy / activeTotal; families total; classroom
 * teacher {id, displayName} (never an id); grade options; activity filters
 * + cursor + actor; OperationReceipts on staff / invitation / curriculum
 * policy mutations; server step-up refusal (typed) and success on staff
 * deactivation and school-admin revocation; campus scoping.
 *
 * Set WS4_FIXTURE_DIR to capture each route's server-produced payload.
 * Skipped without DATABASE_URL.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const SKIP = !process.env.DATABASE_URL;
const SID = "55555555-5555-4555-8555-555555555555";
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function capture(name: string, res: { statusCode: number; body: string }) {
  const dir = process.env.WS4_FIXTURE_DIR;
  if (!dir) return;
  mkdirSync(dir, { recursive: true });
  let body: unknown = res.body;
  try {
    body = JSON.parse(res.body);
  } catch {
    /* keep text */
  }
  writeFileSync(join(dir, `identity.${name}.json`), JSON.stringify({ status: res.statusCode, body }, null, 2));
}

async function bootstrap() {
  const Fastify = (await import("fastify")).default;
  const db = (await import("@aivo/db")).createDb(process.env.DATABASE_URL!);
  const { signJWT } = await import("@aivo/security");
  const { registerDistrictTenantScope } = await import("../src/hooks/require-district-admin.js");
  const { registerDistrictRoutes } = await import("../src/routes/district.js");
  const { registerDistrictInvitationRoutes } = await import("../src/routes/district-invitations.js");
  const { registerDistrictCurriculumRoutes } = await import("../src/routes/district-curriculum.js");
  const { registerSchoolRoutes } = await import("../src/routes/school.js");

  const app = Fastify();
  (app as any).db = db;
  registerDistrictTenantScope(app);
  await registerDistrictRoutes(app);
  await registerDistrictInvitationRoutes(app);
  await registerDistrictCurriculumRoutes(app);
  await registerSchoolRoutes(app);
  await app.ready();

  const t = await import("@aivo/db");
  const stamp = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  const [tenant] = await db
    .insert(t.tenants)
    .values({ name: `WS4 District ${stamp}`, type: "B2B_DISTRICT" } as any)
    .returning();
  const [admin] = await db
    .insert(t.users)
    .values({
      email: `ws4-da-${stamp}@aivo.test`,
      name: "Dana District",
      role: "DISTRICT_ADMIN",
      tenantId: tenant.id,
      passwordHash: "x",
    } as any)
    .returning();
  const token = await signJWT({
    sub: admin.id,
    role: "DISTRICT_ADMIN",
    email: admin.email,
    name: admin.name,
    tenantId: tenant.id,
    token_use: "access",
    sid: SID,
  } as any);
  const stepUp = (sub: string, role: string, scope = "access:revoke", tenantId = tenant.id) =>
    signJWT({
      sub,
      purpose: "step-up",
      token_use: "step_up",
      stepUpCtx: { tenantId, role },
      sid: SID,
      scope,
      factor: "totp",
      jti: `ws4-${Date.now()}-${Math.random().toString(16).slice(2)}`,
    } as any);
  const headers = { authorization: `Bearer ${token}`, "content-type": "application/json" };
  return { app, db, t, tenant, admin, headers, stamp, signJWT, stepUp };
}

async function teardown(app: any, db: any) {
  const { closeDb } = await import("@aivo/db");
  await app.close();
  await closeDb(db);
}

/** Headers for a body-less request (no JSON content-type). */
function noBody(h: Record<string, string>): Record<string, string> {
  const { "content-type": _ct, ...rest } = h;
  return rest;
}

/** A DB whose every query throws — a failed dependency read. */
function brokenDb(): any {
  const boom = () => {
    throw new Error("connection refused");
  };
  return new Proxy({}, { get: () => boom });
}

async function withStepUpEnforced<T>(fn: () => Promise<T>): Promise<T> {
  const prev = process.env.ADMIN_ENTERPRISE_STEP_UP_AUTH;
  process.env.ADMIN_ENTERPRISE_STEP_UP_AUTH = "1";
  try {
    return await fn();
  } finally {
    if (prev === undefined) delete process.env.ADMIN_ENTERPRISE_STEP_UP_AUTH;
    else process.env.ADMIN_ENTERPRISE_STEP_UP_AUTH = prev;
  }
}

// ---------------------------------------------------------------- C1 / C5

test("C1: schools + classrooms are not_configured before any school; ready/empty after", { skip: SKIP }, async () => {
  const ctx = await bootstrap();
  try {
    const before = await ctx.app.inject({ method: "GET", url: "/api/district/schools", headers: ctx.headers });
    assert.equal(before.statusCode, 200);
    const b = before.json();
    assert.deepEqual(b.schools, []);
    assert.equal(b.state, "not_configured");
    assert.equal(b.reason, "no_schools");
    assert.ok(Date.parse(b.readAt));
    capture("district-schools.not_configured", before);

    const cls = await ctx.app.inject({ method: "GET", url: "/api/district/classrooms", headers: ctx.headers });
    assert.equal(cls.json().state, "not_configured");
    assert.equal(cls.json().reason, "no_schools");

    await ctx.db.insert(ctx.t.schools).values({ tenantId: ctx.tenant.id, name: "Maple Elementary" } as any);
    const after = await ctx.app.inject({ method: "GET", url: "/api/district/schools", headers: ctx.headers });
    const a = after.json();
    assert.equal(a.state, "ready");
    assert.equal(a.schools.length, 1);
    assert.equal(a.sourceAsOf, a.readAt);
    capture("district-schools.ready", after);

    const none = await ctx.app.inject({ method: "GET", url: "/api/district/schools?search=zzzz", headers: ctx.headers });
    assert.equal(none.json().state, "empty");
    assert.equal(none.json().filtered, true);

    const emptyCls = await ctx.app.inject({ method: "GET", url: "/api/district/classrooms", headers: ctx.headers });
    assert.equal(emptyCls.json().state, "empty");
    assert.equal(emptyCls.json().total, 0);
  } finally {
    await teardown(ctx.app, ctx.db);
  }
});

test("C1: a failed read answers 503 temporarily_unavailable, never 200 + []", { skip: SKIP }, async () => {
  const Fastify = (await import("fastify")).default;
  const { signJWT } = await import("@aivo/security");
  const { registerDistrictTenantScope } = await import("../src/hooks/require-district-admin.js");
  const { registerDistrictRoutes } = await import("../src/routes/district.js");
  const { registerDistrictInvitationRoutes } = await import("../src/routes/district-invitations.js");
  const app = Fastify();
  (app as any).db = brokenDb();
  registerDistrictTenantScope(app);
  await registerDistrictRoutes(app);
  await registerDistrictInvitationRoutes(app);
  await app.ready();
  try {
    const token = await signJWT({
      sub: "11111111-1111-4111-8111-111111111111",
      role: "DISTRICT_ADMIN",
      tenantId: "22222222-2222-4222-8222-222222222222",
    } as any);
    const paths = [
      "/api/district/schools",
      "/api/district/learners",
      "/api/district/learners/grade-options",
      "/api/district/staff",
      "/api/district/staff/invites",
      "/api/district/families",
      "/api/district/classrooms",
      "/api/district/usage",
      "/api/district/activity",
      "/api/district/activity/facets",
      "/api/district/invitations",
    ];
    for (const url of paths) {
      const res = await app.inject({ method: "GET", url, headers: { authorization: `Bearer ${token}` } });
      assert.equal(res.statusCode, 503, `${url} → ${res.statusCode} ${res.body}`);
      assert.equal(res.json().code, "temporarily_unavailable", url);
      assert.equal(res.json().retryable, true, url);
      if (url === "/api/district/staff") capture("district-staff.503", res);
    }
  } finally {
    await app.close();
  }
});

// ---------------------------------------------------------------- C7 staff

test("C7: staff rows carry mfaEnrolled / lastActiveAt / dormant; activeTotal; cursor pages", { skip: SKIP }, async () => {
  const ctx = await bootstrap();
  try {
    const old = new Date(Date.now() - 200 * 24 * 3600 * 1000);
    const recent = new Date(Date.now() - 2 * 24 * 3600 * 1000);
    const mk = (name: string, extra: Record<string, unknown>) =>
      ({
        email: `${name.toLowerCase().replace(/\s/g, "")}-${ctx.stamp}@aivo.test`,
        name,
        role: "TEACHER",
        tenantId: ctx.tenant.id,
        passwordHash: "x",
        ...extra,
      }) as any;
    await ctx.db.insert(ctx.t.users).values([
      mk("Amy Active", { mfaEnabled: true, lastLoginAt: recent }),
      mk("Bob Dormant", { lastLoginAt: old, createdAt: old }),
      mk("Cat Gone", { deactivatedAt: new Date() }),
      mk("Dan Teacher", { lastLoginAt: recent }),
    ]);

    const p1 = await ctx.app.inject({
      method: "GET",
      url: "/api/district/staff?role=TEACHER&pageSize=2",
      headers: ctx.headers,
    });
    assert.equal(p1.statusCode, 200, p1.body);
    const b1 = p1.json();
    assert.equal(b1.total, 3, "default status=active excludes the deactivated teacher");
    assert.equal(b1.activeTotal, 3);
    assert.equal(b1.staff.length, 2);
    assert.ok(b1.nextCursor);
    assert.deepEqual(b1.dormancy, { thresholdDays: 90, basis: "last_sign_in_or_created" });
    const amy = b1.staff.find((s: any) => s.name === "Amy Active");
    assert.equal(amy.mfaEnrolled, true);
    assert.equal(amy.dormant, false);
    assert.ok(amy.lastActiveAt);
    const bob = b1.staff.find((s: any) => s.name === "Bob Dormant");
    assert.equal(bob.dormant, true);
    assert.equal(bob.mfaEnrolled, false);
    capture("district-staff.page1", p1);

    const p2 = await ctx.app.inject({
      method: "GET",
      url: `/api/district/staff?role=TEACHER&pageSize=2&cursor=${encodeURIComponent(b1.nextCursor)}`,
      headers: ctx.headers,
    });
    const b2 = p2.json();
    assert.equal(b2.staff.length, 1);
    assert.equal(b2.staff[0].name, "Dan Teacher");
    assert.equal(b2.nextCursor, null);
    const ids = new Set([...b1.staff, ...b2.staff].map((s: any) => s.id));
    assert.equal(ids.size, 3, "no row repeated across pages");

    const all = await ctx.app.inject({
      method: "GET",
      url: "/api/district/staff?role=TEACHER&status=all",
      headers: ctx.headers,
    });
    assert.equal(all.json().total, 4);
    assert.equal(all.json().activeTotal, 3);
    assert.ok(all.json().staff.find((s: any) => s.name === "Cat Gone").deactivatedAt);

    const bad = await ctx.app.inject({ method: "GET", url: "/api/district/staff?cursor=nope", headers: ctx.headers });
    assert.equal(bad.statusCode, 422);
    assert.equal(bad.json().code, "invalid_cursor");

    const stats = await ctx.app.inject({ method: "GET", url: "/api/district/stats", headers: ctx.headers });
    assert.equal(stats.json().activeStaff, 3);
    assert.equal(Number(stats.json().totalStaff), 4);
  } finally {
    await teardown(ctx.app, ctx.db);
  }
});

test("C7: families carry an explicit total; classrooms carry teacher {id, displayName}, never an id", { skip: SKIP }, async () => {
  const ctx = await bootstrap();
  try {
    const [school] = await ctx.db
      .insert(ctx.t.schools)
      .values({ tenantId: ctx.tenant.id, name: "Oak Middle" } as any)
      .returning();
    const [named] = await ctx.db
      .insert(ctx.t.users)
      .values({ email: `tn-${ctx.stamp}@aivo.test`, name: "Terry Named", role: "TEACHER", tenantId: ctx.tenant.id, passwordHash: "x" } as any)
      .returning();
    // A row whose name column holds its own id (bad legacy data): the label
    // falls back to the email, never the id.
    const [idNamed] = await ctx.db
      .insert(ctx.t.users)
      .values({ email: `idn-${ctx.stamp}@aivo.test`, name: "placeholder", role: "TEACHER", tenantId: ctx.tenant.id, passwordHash: "x" } as any)
      .returning();
    await ctx.db.update(ctx.t.users).set({ name: idNamed.id } as any).where((await import("drizzle-orm")).eq(ctx.t.users.id, idNamed.id));
    await ctx.db.insert(ctx.t.classrooms).values([
      { schoolId: school.id, tenantId: ctx.tenant.id, name: "Room 1", teacherId: named.id, capacity: 24 },
      { schoolId: school.id, tenantId: ctx.tenant.id, name: "Room 2", teacherId: idNamed.id },
      { schoolId: school.id, tenantId: ctx.tenant.id, name: "Room 3" },
    ] as any);

    const res = await ctx.app.inject({ method: "GET", url: "/api/district/classrooms", headers: ctx.headers });
    assert.equal(res.statusCode, 200);
    const body = res.json();
    assert.equal(body.state, "ready");
    assert.equal(body.total, 3);
    const byName = new Map(body.classrooms.map((c: any) => [c.name, c]));
    assert.deepEqual((byName.get("Room 1") as any).teacher, { id: named.id, displayName: "Terry Named" });
    assert.equal((byName.get("Room 1") as any).capacity, 24);
    assert.equal((byName.get("Room 2") as any).teacher.displayName, idNamed.email);
    assert.equal((byName.get("Room 3") as any).teacher, null);
    for (const c of body.classrooms) {
      if (c.teacher?.displayName) assert.ok(!UUID_RE.test(c.teacher.displayName));
    }
    capture("district-classrooms.ready", res);

    const foreign = await ctx.app.inject({
      method: "GET",
      url: "/api/district/classrooms?schoolId=00000000-0000-4000-8000-000000000000",
      headers: ctx.headers,
    });
    assert.equal(foreign.statusCode, 404);
    assert.equal(foreign.json().code, "school_not_found");
    capture("district-classrooms.404", foreign);

    const [parent] = await ctx.db
      .insert(ctx.t.users)
      .values({ email: `p-${ctx.stamp}@aivo.test`, name: "Pat Parent", role: "PARENT", tenantId: ctx.tenant.id, passwordHash: "x" } as any)
      .returning();
    await ctx.db.insert(ctx.t.learners).values({
      tenantId: ctx.tenant.id,
      userId: parent.id,
      parentId: parent.id,
      name: "Kid One",
      gradeLevel: "3",
    } as any);
    const fam = await ctx.app.inject({ method: "GET", url: "/api/district/families", headers: ctx.headers });
    assert.equal(fam.json().total, 1);
    assert.equal(fam.json().families[0].learnerCount, 1);
    assert.equal(fam.json().state, "ready");
    capture("district-families.ready", fam);
    const famEmpty = await ctx.app.inject({ method: "GET", url: "/api/district/families?search=zzz", headers: ctx.headers });
    assert.equal(famEmpty.json().state, "empty");
    assert.equal(famEmpty.json().total, 0);
  } finally {
    await teardown(ctx.app, ctx.db);
  }
});

test("C7: grade options cover the whole tenant; learners page by cursor", { skip: SKIP }, async () => {
  const ctx = await bootstrap();
  try {
    const [school] = await ctx.db.insert(ctx.t.schools).values({ tenantId: ctx.tenant.id, name: "Pine" } as any).returning();
    const [parent] = await ctx.db
      .insert(ctx.t.users)
      .values({ email: `gp-${ctx.stamp}@aivo.test`, name: "G Parent", role: "PARENT", tenantId: ctx.tenant.id, passwordHash: "x" } as any)
      .returning();
    const mk = (name: string, gradeLevel: string | null, schoolId: string | null = school.id) =>
      ({ tenantId: ctx.tenant.id, userId: parent.id, parentId: parent.id, name, gradeLevel, schoolId }) as any;
    await ctx.db.insert(ctx.t.learners).values([
      mk("L1", "10"), mk("L2", "2"), mk("L3", "2"), mk("L4", null), mk("L5", "K", null),
    ]);
    const res = await ctx.app.inject({ method: "GET", url: "/api/district/learners/grade-options", headers: ctx.headers });
    assert.equal(res.statusCode, 200, res.body);
    const b = res.json();
    assert.deepEqual(b.options, [
      { value: "2", learnerCount: 2 },
      { value: "10", learnerCount: 1 },
      { value: "K", learnerCount: 1 },
    ]);
    assert.equal(b.ungradedCount, 1);
    assert.equal(b.state, "ready");
    capture("district-grade-options.ready", res);

    const scoped = await ctx.app.inject({
      method: "GET",
      url: `/api/district/learners/grade-options?school=${school.id}`,
      headers: ctx.headers,
    });
    assert.equal(scoped.json().options.find((o: any) => o.value === "K"), undefined);

    const foreign = await ctx.app.inject({
      method: "GET",
      url: "/api/district/learners/grade-options?school=00000000-0000-4000-8000-000000000000",
      headers: ctx.headers,
    });
    assert.equal(foreign.statusCode, 404);
    assert.equal(foreign.json().code, "school_not_found");
    capture("district-grade-options.404", foreign);

    const p1 = await ctx.app.inject({ method: "GET", url: "/api/district/learners?pageSize=3", headers: ctx.headers });
    const b1 = p1.json();
    assert.equal(b1.total, 5);
    assert.equal(b1.learners.length, 3);
    assert.ok(b1.nextCursor);
    assert.equal(b1.state, "ready");
    capture("district-learners.page1", p1);
    const p2 = await ctx.app.inject({
      method: "GET",
      url: `/api/district/learners?pageSize=3&cursor=${encodeURIComponent(b1.nextCursor)}`,
      headers: ctx.headers,
    });
    const b2 = p2.json();
    assert.deepEqual(b2.learners.map((l: any) => l.name), ["L4", "L5"]);
    assert.equal(b2.nextCursor, null);
  } finally {
    await teardown(ctx.app, ctx.db);
  }
});

test("C7: activity has q + filters + cursor + total and an actor that is never an id", { skip: SKIP }, async () => {
  const ctx = await bootstrap();
  try {
    const { districtActivityLog } = ctx.t;
    const [other] = await ctx.db
      .insert(ctx.t.users)
      .values({ email: `oa-${ctx.stamp}@aivo.test`, name: "Olive Other", role: "SCHOOL_ADMIN", tenantId: ctx.tenant.id, passwordHash: "x" } as any)
      .returning();
    for (let i = 0; i < 5; i++) {
      await ctx.db.insert(districtActivityLog).values({
        tenantId: ctx.tenant.id,
        action: i % 2 === 0 ? "school.created" : "staff.invited",
        actorId: i === 4 ? other.id : ctx.admin.id,
        // a null and an id-shaped stored actorName must both resolve to a label
        actorName: i === 4 ? other.id : null,
        resourceType: "school",
        resourceId: null,
        details: { n: i },
      } as any);
    }
    const p1 = await ctx.app.inject({ method: "GET", url: "/api/district/activity?limit=2", headers: ctx.headers });
    assert.equal(p1.statusCode, 200, p1.body);
    const b1 = p1.json();
    assert.equal(b1.total, 5);
    assert.equal(b1.activities.length, 2);
    assert.ok(b1.nextCursor);
    for (const a of b1.activities) {
      assert.ok(a.actor.displayName && !UUID_RE.test(a.actor.displayName), JSON.stringify(a.actor));
    }
    capture("district-activity.page1", p1);
    const seen = new Set(b1.activities.map((a: any) => a.id));
    let cursor = b1.nextCursor;
    while (cursor) {
      const p = await ctx.app.inject({
        method: "GET",
        url: `/api/district/activity?limit=2&cursor=${encodeURIComponent(cursor)}`,
        headers: ctx.headers,
      });
      for (const a of p.json().activities) {
        assert.ok(!seen.has(a.id), "no repeats across cursor pages");
        seen.add(a.id);
      }
      cursor = p.json().nextCursor;
    }
    assert.equal(seen.size, 5);

    const byActor = await ctx.app.inject({
      method: "GET",
      url: `/api/district/activity?actorId=${other.id}`,
      headers: ctx.headers,
    });
    assert.equal(byActor.json().total, 1);
    assert.equal(byActor.json().activities[0].actor.displayName, "Olive Other");
    assert.equal(byActor.json().filters.actorId, other.id);

    const q = await ctx.app.inject({ method: "GET", url: "/api/district/activity?q=staff.invited", headers: ctx.headers });
    assert.equal(q.json().total, 2);

    const bad = await ctx.app.inject({ method: "GET", url: "/api/district/activity?actorId=nope", headers: ctx.headers });
    assert.equal(bad.statusCode, 422);
    assert.equal(bad.json().code, "invalid_actor_id");
    capture("district-activity.422", bad);

    const facets = await ctx.app.inject({ method: "GET", url: "/api/district/activity/facets", headers: ctx.headers });
    assert.deepEqual(facets.json().actions.map((a: any) => a.value), ["school.created", "staff.invited"]);
    capture("district-activity-facets.ready", facets);
  } finally {
    await teardown(ctx.app, ctx.db);
  }
});

test("C5: usage carries readAt/sourceAsOf and says which limits are defaults", { skip: SKIP }, async () => {
  const ctx = await bootstrap();
  try {
    const res = await ctx.app.inject({ method: "GET", url: "/api/district/usage", headers: ctx.headers });
    assert.equal(res.statusCode, 200);
    const b = res.json();
    assert.ok(Date.parse(b.readAt));
    assert.equal(b.sourceAsOf, b.readAt);
    assert.equal(b.limitsSource.users, "default");
    assert.equal(b.planSource, "default");
    capture("district-usage.ready", res);
  } finally {
    await teardown(ctx.app, ctx.db);
  }
});

// ---------------------------------------------------------------- C3 / C7 deactivate + C2 receipts

test("C3/C7: district staff deactivate — typed step-up refusal, then receipt + sessions revoked", { skip: SKIP }, async () => {
  const ctx = await bootstrap();
  try {
    const { eq } = await import("drizzle-orm");
    const [teacher] = await ctx.db
      .insert(ctx.t.users)
      .values({ email: `dt-${ctx.stamp}@aivo.test`, name: "Tina Target", role: "TEACHER", tenantId: ctx.tenant.id, passwordHash: "x" } as any)
      .returning();
    await ctx.db.insert(ctx.t.sessions).values({
      userId: teacher.id,
      refreshToken: `rt-${ctx.stamp}`,
      expiresAt: new Date(Date.now() + 3600_000),
    } as any);

    await withStepUpEnforced(async () => {
      const refused = await ctx.app.inject({
        method: "POST",
        url: `/api/district/staff/${teacher.id}/deactivate`,
        headers: ctx.headers,
        payload: {},
      });
      assert.equal(refused.statusCode, 403);
      assert.equal(refused.json().code, "STEP_UP_REQUIRED");
      assert.equal(refused.json().scope, "access:revoke");
      capture("district-staff-deactivate.403-step-up", refused);

      // A grant for another scope is refused too (no cross-scope replay).
      const wrongScope = await ctx.app.inject({
        method: "POST",
        url: `/api/district/staff/${teacher.id}/deactivate`,
        headers: { ...ctx.headers, "x-step-up-token": await ctx.stepUp(ctx.admin.id, "DISTRICT_ADMIN", "user:delete") },
        payload: {},
      });
      assert.equal(wrongScope.statusCode, 403);

      // The legacy DELETE carries the same gate (no bypass).
      const legacy = await ctx.app.inject({ method: "DELETE", url: `/api/district/staff/${teacher.id}`, headers: noBody(ctx.headers) });
      assert.equal(legacy.statusCode, 403);
      assert.equal(legacy.json().code, "STEP_UP_REQUIRED");

      const ok = await ctx.app.inject({
        method: "POST",
        url: `/api/district/staff/${teacher.id}/deactivate`,
        headers: { ...ctx.headers, "x-step-up-token": await ctx.stepUp(ctx.admin.id, "DISTRICT_ADMIN") },
        payload: { reason: "left the district" },
      });
      assert.equal(ok.statusCode, 200, ok.body);
      const b = ok.json();
      assert.equal(b.success, true);
      assert.equal(b.sessionsRevoked, 1);
      assert.ok(UUID_RE.test(b.receipt.operationId));
      assert.equal(b.receipt.operationId, b.operation.operationId);
      assert.deepEqual(b.receipt.actor, { id: ctx.admin.id, displayName: "Dana District" });
      assert.equal(b.receipt.result, "ok");
      assert.equal(b.receipt.auditStatus, "confirmed");
      assert.ok(b.receipt.auditRef);
      assert.ok(Date.parse(b.receipt.at));
      capture("district-staff-deactivate.200", ok);

      const [row] = await ctx.db.select().from(ctx.t.users).where(eq(ctx.t.users.id, teacher.id));
      assert.ok(row.deactivatedAt);
      const left = await ctx.db.select().from(ctx.t.sessions).where(eq(ctx.t.sessions.userId, teacher.id));
      assert.equal(left.length, 0);

      const again = await ctx.app.inject({
        method: "POST",
        url: `/api/district/staff/${teacher.id}/deactivate`,
        headers: { ...ctx.headers, "x-step-up-token": await ctx.stepUp(ctx.admin.id, "DISTRICT_ADMIN") },
        payload: {},
      });
      assert.equal(again.statusCode, 409);
      assert.equal(again.json().code, "already_deactivated");

      const self = await ctx.app.inject({
        method: "POST",
        url: `/api/district/staff/${ctx.admin.id}/deactivate`,
        headers: { ...ctx.headers, "x-step-up-token": await ctx.stepUp(ctx.admin.id, "DISTRICT_ADMIN") },
        payload: {},
      });
      assert.equal(self.statusCode, 403);
      assert.equal(self.json().code, "self_action");

      const missing = await ctx.app.inject({
        method: "POST",
        url: `/api/district/staff/00000000-0000-4000-8000-000000000000/deactivate`,
        headers: { ...ctx.headers, "x-step-up-token": await ctx.stepUp(ctx.admin.id, "DISTRICT_ADMIN") },
        payload: {},
      });
      assert.equal(missing.statusCode, 404);
      assert.equal(missing.json().code, "staff_not_found");
    });
  } finally {
    await teardown(ctx.app, ctx.db);
  }
});

test("C2: staff invite / invite revoke / staff update / invitations resend+revoke return receipts", { skip: SKIP }, async () => {
  const ctx = await bootstrap();
  try {
    const invite = await ctx.app.inject({
      method: "POST",
      url: "/api/district/staff",
      headers: ctx.headers,
      payload: { name: "Ivy Invitee", email: `ivy-${ctx.stamp}@aivo.test`, role: "TEACHER" },
    });
    assert.equal(invite.statusCode, 200, invite.body);
    const ib = invite.json();
    assert.ok(ib.invite.id);
    assert.ok(ib.emailDelivery, "existing field kept");
    assert.equal(ib.receipt.actionKey, "district.staff.invite");
    assert.equal(ib.receipt.actor.displayName, "Dana District");
    assert.equal(ib.receipt.resource.id, ib.invite.id);
    capture("district-staff-invite.200", invite);

    const resend = await ctx.app.inject({
      method: "POST",
      url: `/api/district/invitations/${ib.invite.id}/resend`,
      headers: ctx.headers,
      payload: {},
    });
    assert.equal(resend.statusCode, 200, resend.body);
    assert.equal(typeof resend.json().emailed, "boolean");
    assert.equal(resend.json().receipt.actionKey, "district.invitation.resend");
    capture("district-invitation-resend.200", resend);

    const revoke = await ctx.app.inject({
      method: "POST",
      url: `/api/district/invitations/${ib.invite.id}/revoke`,
      headers: ctx.headers,
      payload: {},
    });
    assert.equal(revoke.statusCode, 200, revoke.body);
    assert.equal(revoke.json().success, true);
    assert.equal(revoke.json().receipt.actionKey, "district.invitation.revoke");
    assert.equal(revoke.json().receipt.auditStatus, "confirmed");
    capture("district-invitation-revoke.200", revoke);

    const again = await ctx.app.inject({
      method: "POST",
      url: `/api/district/invitations/${ib.invite.id}/revoke`,
      headers: ctx.headers,
      payload: {},
    });
    assert.deepEqual(again.json(), { success: true, alreadyRevoked: true });

    const missing = await ctx.app.inject({
      method: "POST",
      url: `/api/district/invitations/00000000-0000-4000-8000-000000000000/revoke`,
      headers: ctx.headers,
      payload: {},
    });
    assert.equal(missing.statusCode, 404);
    assert.equal(missing.json().code, "invite_not_found");
    capture("district-invitation-revoke.404", missing);

    // Staff-page invite revoke (DELETE …/staff/invites/:id).
    const invite2 = await ctx.app.inject({
      method: "POST",
      url: "/api/district/staff",
      headers: ctx.headers,
      payload: { name: "Jo Second", email: `jo-${ctx.stamp}@aivo.test`, role: "THERAPIST" },
    });
    const del = await ctx.app.inject({
      method: "DELETE",
      url: `/api/district/staff/invites/${invite2.json().invite.id}`,
      headers: noBody(ctx.headers),
    });
    assert.equal(del.statusCode, 200, del.body);
    assert.equal(del.json().receipt.actionKey, "district.staff.invite.revoke");
    capture("district-staff-invite-revoke.200", del);

    const list = await ctx.app.inject({ method: "GET", url: "/api/district/invitations", headers: ctx.headers });
    const lb = list.json();
    assert.deepEqual(lb.counts, { pending: 0, accepted: 0, revoked: 2, expired: 0, total: 2 });
    assert.equal(lb.countsScope, "tenant");
    assert.equal(lb.state, "ready");
    capture("district-invitations.ready", list);

    const [teacher] = await ctx.db
      .insert(ctx.t.users)
      .values({ email: `up-${ctx.stamp}@aivo.test`, name: "Uma Update", role: "TEACHER", tenantId: ctx.tenant.id, passwordHash: "x" } as any)
      .returning();
    const upd = await ctx.app.inject({
      method: "PUT",
      url: `/api/district/staff/${teacher.id}`,
      headers: ctx.headers,
      payload: { name: "Uma Updated" },
    });
    assert.equal(upd.statusCode, 200, upd.body);
    assert.equal(upd.json().user.name, "Uma Updated");
    assert.equal(upd.json().receipt.actionKey, "district.staff.update");
    capture("district-staff-update.200", upd);

    const badSchool = await ctx.app.inject({
      method: "PUT",
      url: `/api/district/staff/${teacher.id}`,
      headers: ctx.headers,
      payload: { schoolId: "00000000-0000-4000-8000-000000000000" },
    });
    assert.equal(badSchool.statusCode, 422);
    assert.equal(badSchool.json().code, "school_not_in_tenant");
    capture("district-staff-update.422", badSchool);
  } finally {
    await teardown(ctx.app, ctx.db);
  }
});

test("C2: curriculum policy PUT returns version + operationId + receipt; stale version is a typed 409", { skip: SKIP }, async () => {
  const ctx = await bootstrap();
  try {
    const read = await ctx.app.inject({ method: "GET", url: "/api/district/curriculum", headers: ctx.headers });
    assert.equal(read.json().policyVersion, 0);
    const put = await ctx.app.inject({
      method: "PUT",
      url: "/api/district/curriculum/policy",
      headers: ctx.headers,
      payload: { mode: "district_default", expectedVersion: 0 },
    });
    assert.equal(put.statusCode, 200, put.body);
    const b = put.json();
    assert.equal(b.success, true);
    assert.equal(b.version, 1);
    assert.equal(b.operationId, b.receipt.operationId);
    assert.equal(b.policy.mode, "district_default");
    assert.equal(b.receipt.actor.displayName, "Dana District");
    capture("district-curriculum-policy.200", put);

    const stale = await ctx.app.inject({
      method: "PUT",
      url: "/api/district/curriculum/policy",
      headers: ctx.headers,
      payload: { mode: "manual", expectedVersion: 0 },
    });
    assert.equal(stale.statusCode, 409);
    assert.equal(stale.json().code, "VERSION_CONFLICT");
    assert.equal(stale.json().currentVersion, 1);
    capture("district-curriculum-policy.409", stale);

    const after = await ctx.app.inject({ method: "GET", url: "/api/district/curriculum", headers: ctx.headers });
    assert.equal(after.json().policyVersion, 1);
    assert.equal(after.json().policy.mode, "district_default", "the stale write changed nothing");
  } finally {
    await teardown(ctx.app, ctx.db);
  }
});

// ---------------------------------------------------------------- school admin

async function schoolFixture(ctx: Awaited<ReturnType<typeof bootstrap>>) {
  const [campus] = await ctx.db.insert(ctx.t.schools).values({ tenantId: ctx.tenant.id, name: "North Campus" } as any).returning();
  const [sibling] = await ctx.db.insert(ctx.t.schools).values({ tenantId: ctx.tenant.id, name: "South Campus" } as any).returning();
  const [sa] = await ctx.db
    .insert(ctx.t.users)
    .values({ email: `sa-${ctx.stamp}@aivo.test`, name: "Sam Schooladmin", role: "SCHOOL_ADMIN", tenantId: ctx.tenant.id, schoolId: campus.id, passwordHash: "x" } as any)
    .returning();
  await ctx.db.insert(ctx.t.schoolAdminAssignments).values({
    tenantId: ctx.tenant.id,
    userId: sa.id,
    schoolId: campus.id,
    role: "SCHOOL_ADMIN",
  } as any);
  const token = await ctx.signJWT({
    sub: sa.id,
    role: "SCHOOL_ADMIN",
    email: sa.email,
    name: sa.name,
    tenantId: ctx.tenant.id,
    schoolId: campus.id,
    token_use: "access",
    sid: SID,
  } as any);
  return { campus, sibling, sa, headers: { authorization: `Bearer ${token}`, "content-type": "application/json" } };
}

test("G2/C7: school staff first page always carries pendingInvites (empty → []), activeTotal and staff signals", { skip: SKIP }, async () => {
  const ctx = await bootstrap();
  try {
    const s = await schoolFixture(ctx);
    await ctx.db.insert(ctx.t.users).values([
      { email: `t1-${ctx.stamp}@aivo.test`, name: "T One", role: "TEACHER", tenantId: ctx.tenant.id, schoolId: s.campus.id, passwordHash: "x", mfaEnabled: true },
      { email: `t2-${ctx.stamp}@aivo.test`, name: "T Two", role: "TEACHER", tenantId: ctx.tenant.id, schoolId: s.campus.id, passwordHash: "x", deactivatedAt: new Date() },
    ] as any);
    const res = await ctx.app.inject({ method: "GET", url: "/api/school/teachers?limit=50", headers: s.headers });
    assert.equal(res.statusCode, 200, res.body);
    const b = res.json();
    assert.deepEqual(b.pendingInvites, []);
    assert.equal(b.total, 2);
    assert.equal(b.activeTotal, 1);
    assert.equal(b.rows.find((r: any) => r.name === "T One").mfaEnrolled, true);
    assert.equal(b.state, "ready");
    assert.ok(Date.parse(b.readAt));
    capture("school-teachers.page1", res);
  } finally {
    await teardown(ctx.app, ctx.db);
  }
});

test("C3: school-admin revoke — step-up refusal is typed; teacher deactivate is campus-scoped with a receipt", { skip: SKIP }, async () => {
  const ctx = await bootstrap();
  try {
    const s = await schoolFixture(ctx);
    const [mine] = await ctx.db
      .insert(ctx.t.users)
      .values({ email: `mine-${ctx.stamp}@aivo.test`, name: "Mia Mine", role: "TEACHER", tenantId: ctx.tenant.id, schoolId: s.campus.id, passwordHash: "x" } as any)
      .returning();
    const [theirs] = await ctx.db
      .insert(ctx.t.users)
      .values({ email: `theirs-${ctx.stamp}@aivo.test`, name: "Theo Theirs", role: "TEACHER", tenantId: ctx.tenant.id, schoolId: s.sibling.id, passwordHash: "x" } as any)
      .returning();
    const [inv] = await ctx.db
      .insert(ctx.t.districtAdminInvites)
      .values({
        tenantId: ctx.tenant.id,
        email: `pending-${ctx.stamp}@aivo.test`,
        name: "Pending Pat",
        role: "TEACHER",
        schoolId: s.campus.id,
        invitedBy: s.sa.id,
        tokenHash: `h-${ctx.stamp}`,
        expiresAt: new Date(Date.now() + 86400_000),
      } as any)
      .returning();

    await withStepUpEnforced(async () => {
      const refused = await ctx.app.inject({
        method: "POST",
        url: `/api/school/teachers/${mine.id}/deactivate`,
        headers: s.headers,
        payload: {},
      });
      assert.equal(refused.statusCode, 403);
      assert.equal(refused.json().code, "STEP_UP_REQUIRED");
      assert.equal(refused.json().scope, "access:revoke");
      capture("school-teacher-deactivate.403-step-up", refused);

      const revokeRefused = await ctx.app.inject({
        method: "DELETE",
        url: `/api/school/teachers/invites/${inv.id}`,
        headers: noBody(s.headers),
      });
      assert.equal(revokeRefused.statusCode, 403);
      assert.equal(revokeRefused.json().code, "STEP_UP_REQUIRED");
      capture("school-invite-revoke.403-step-up", revokeRefused);

      const sibling = await ctx.app.inject({
        method: "POST",
        url: `/api/school/teachers/${theirs.id}/deactivate`,
        headers: { ...s.headers, "x-step-up-token": await ctx.stepUp(s.sa.id, "SCHOOL_ADMIN") },
        payload: {},
      });
      assert.equal(sibling.statusCode, 404);
      assert.equal(sibling.json().code, "staff_not_found");
      capture("school-teacher-deactivate.404-sibling", sibling);

      const ok = await ctx.app.inject({
        method: "POST",
        url: `/api/school/teachers/${mine.id}/deactivate`,
        headers: { ...s.headers, "x-step-up-token": await ctx.stepUp(s.sa.id, "SCHOOL_ADMIN") },
        payload: { reason: "contract ended" },
      });
      assert.equal(ok.statusCode, 200, ok.body);
      assert.equal(ok.json().receipt.actor.displayName, "Sam Schooladmin");
      assert.deepEqual(ok.json().receipt.scope, { schoolId: s.campus.id });
      assert.equal(ok.json().receipt.actionKey, "school.staff.deactivate");
      capture("school-teacher-deactivate.200", ok);

      const revoked = await ctx.app.inject({
        method: "DELETE",
        url: `/api/school/teachers/invites/${inv.id}`,
        headers: { ...noBody(s.headers), "x-step-up-token": await ctx.stepUp(s.sa.id, "SCHOOL_ADMIN") },
      });
      assert.equal(revoked.statusCode, 200, revoked.body);
      assert.equal(revoked.json().receipt.actionKey, "school.staff.invite.revoke");
      capture("school-invite-revoke.200", revoked);
    });
  } finally {
    await teardown(ctx.app, ctx.db);
  }
});
