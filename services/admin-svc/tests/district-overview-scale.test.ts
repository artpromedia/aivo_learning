/**
 * District overview scale rebuild — WS-A/B/D integration suite.
 *
 * Real database, no mocks on the paths under test:
 *   - statement budget: a full overview read issues ≤9 SQL statements;
 *   - reconciliation: totals, deltas, top-5 + "other", and SPED roll-ups
 *     agree with direct SQL controls over the same fixture;
 *   - cross-tenant isolation: a sibling tenant's data never bleeds in;
 *   - empty vs unavailable: a fresh tenant reads EMPTY (truthful zeros);
 *     a failing statement degrades exactly its own sources;
 *   - last-known-good: a verified read persists snapshots; a failing read
 *     re-serves them as state=stale with the verified timestamp; past the
 *     max-stale window the source is honestly unavailable;
 *   - coalescing: concurrent identical reads share one execution;
 *   - circuit breaker: consecutive failures fail fast with circuit_open.
 *
 * DATABASE_URL required.
 */
import { test } from "node:test";
import assert from "node:assert";

const SKIP = !process.env.DATABASE_URL;

async function bootstrap() {
  const { createDb, tenants, schools, users, learners } = await import("@aivo/db");
  const db = createDb(process.env.DATABASE_URL!);
  const stamp = `${Date.now()}-${Math.random().toString(16).slice(2, 6)}`;
  const [tenant] = await db
    .insert(tenants)
    .values({ name: `Scale District ${stamp}`, type: "B2B_DISTRICT", seatLimit: 500 } as any)
    .returning();
  const [other] = await db
    .insert(tenants)
    .values({ name: `Other District ${stamp}`, type: "B2B_DISTRICT" } as any)
    .returning();
  return { db, tenant, other, stamp, tenants, schools, users, learners };
}

/** Wrap a db so every execute() is counted (statement budget proof). */
function countingDb(db: any) {
  let count = 0;
  return {
    handle: {
      execute: (q: any) => {
        count += 1;
        return db.execute(q);
      },
    },
    count: () => count,
    reset: () => {
      count = 0;
    },
  };
}

async function makeReader(db: any, overrides: Record<string, unknown> = {}) {
  const { createDistrictOverviewReader } = await import("../src/lib/district-overview-read");
  const { createLogger } = await import("@aivo/observability");
  return createDistrictOverviewReader({
    db,
    log: createLogger("scale-test"),
    ...overrides,
  } as any);
}

function readRequest(tenantId: string, extra: Record<string, unknown> = {}) {
  const now = new Date();
  const since = new Date(now.getTime() - 89 * 86400000);
  return {
    tenantId,
    requestedPeriod: "90d",
    trendWindowDays: 90,
    trendSinceKey: since.toISOString().slice(0, 10),
    contractVersion: 1,
    now,
    ...extra,
  } as any;
}

async function seedLearners(
  ctx: Awaited<ReturnType<typeof bootstrap>>,
  tenantId: string,
  perSchool: number[],
  unassigned: number,
) {
  const { db, users, learners, schools, stamp } = ctx;
  const schoolIds: string[] = [];
  for (let i = 0; i < perSchool.length; i++) {
    const [s] = await db
      .insert(schools)
      .values({ tenantId, name: `S${i}-${stamp}` } as any)
      .returning();
    schoolIds.push(s.id);
  }
  const [parent] = await db
    .insert(users)
    .values({ tenantId, name: "P", role: "PARENT", email: `p-${tenantId.slice(0, 6)}-${stamp}@t.local` } as any)
    .returning();
  const [lu] = await db
    .insert(users)
    .values({ tenantId, name: "L", role: "LEARNER", email: `l-${tenantId.slice(0, 6)}-${stamp}@t.local` } as any)
    .returning();
  const rows: any[] = [];
  perSchool.forEach((n, i) => {
    for (let k = 0; k < n; k++) {
      rows.push({ tenantId, userId: lu.id, parentId: parent.id, schoolId: schoolIds[i], name: `L${i}-${k}` });
    }
  });
  for (let k = 0; k < unassigned; k++) {
    rows.push({ tenantId, userId: lu.id, parentId: parent.id, schoolId: null, name: `LU-${k}` });
  }
  if (rows.length > 0) await db.insert(learners).values(rows as any);
  return schoolIds;
}

test("≤9 statements; totals, top-5 + other, and isolation reconcile with SQL controls", { skip: SKIP }, async () => {
  const ctx = await bootstrap();
  const { db, tenant, other } = ctx;
  try {
    // 7 schools: sizes force a deterministic top-5 + "other" split.
    await seedLearners(ctx, tenant.id, [50, 40, 30, 20, 10, 5, 3], 7);
    // Sibling tenant noise that must never bleed in.
    await seedLearners(ctx, other.id, [999], 11);

    const counted = countingDb(db);
    const reader = await makeReader(counted.handle);
    const sections = await reader.read(readRequest(tenant.id));

    assert.ok(
      counted.count() <= 9,
      `overview must take ≤9 statements, took ${counted.count()}`,
    );
    assert.equal(sections.statements, counted.count());

    assert.ok(sections.learners.ok, JSON.stringify(sections.learners));
    if (!sections.learners.ok) return;
    const L = sections.learners.value;
    // Totals reconcile: 158 assigned + 7 unassigned.
    assert.equal(L.total, 165);
    assert.equal(L.assignedTotal, 158);
    // Deterministic top 5 by size.
    assert.deepEqual(
      L.topSlices.map((s) => s.learners),
      [50, 40, 30, 20, 10],
    );
    // Collapsed remainder reconciles: 2 schools, 8 learners.
    assert.equal(L.otherSchools, 2);
    assert.equal(L.otherLearners, 8);
    assert.equal(
      L.topSlices.reduce((a, s) => a + s.learners, 0) + L.otherLearners,
      L.assignedTotal,
    );
    // Every learner arrived in the last 30 days (fresh fixture).
    assert.equal(L.delta30, 165);

    assert.ok(sections.orgSchools.ok);
    if (sections.orgSchools.ok) {
      assert.equal(sections.orgSchools.value.schoolsTotal, 7);
      assert.equal(sections.orgSchools.value.seatLimit, 500);
    }

    // Direct SQL control for the same fixture (independent of the reader).
    const { sql } = await import("drizzle-orm");
    const control: any = await db.execute(
      sql`SELECT count(*)::int AS c FROM learners WHERE tenant_id = ${tenant.id}`,
    );
    assert.equal(L.total, Number((control.rows ?? control)[0].c));

    // Isolation: the sibling tenant sees ONLY its own numbers.
    const reader2 = await makeReader(db);
    const sectionsOther = await reader2.read(readRequest(other.id));
    assert.ok(sectionsOther.learners.ok);
    if (sectionsOther.learners.ok) {
      assert.equal(sectionsOther.learners.value.total, 1010);
      assert.equal(sectionsOther.learners.value.topSlices.length, 1);
    }
  } finally {
    const { closeDb } = await import("@aivo/db");
    await closeDb(db);
  }
});

test("fresh tenant reads EMPTY (truthful zeros) — never unavailable", { skip: SKIP }, async () => {
  const ctx = await bootstrap();
  const { db, tenant } = ctx;
  try {
    const reader = await makeReader(db);
    const sections = await reader.read(readRequest(tenant.id));
    for (const [name, section] of Object.entries({
      orgSchools: sections.orgSchools,
      learners: sections.learners,
      pilots: sections.pilots,
      trend: sections.trend,
      setup: sections.setup,
      activity: sections.activity,
      sped: sections.sped,
      compliance: sections.compliance,
    })) {
      assert.ok((section as any).ok, `${name} must READ successfully on an empty tenant`);
    }
    if (sections.learners.ok) assert.equal(sections.learners.value.total, 0);
    if (sections.sped.ok) assert.equal(sections.sped.value.activeIepGoals, 0);
    if (sections.compliance.ok) {
      assert.equal(sections.compliance.value.configured, false);
      assert.strictEqual(sections.compliance.value.score, null);
    }
  } finally {
    const { closeDb } = await import("@aivo/db");
    await closeDb(db);
  }
});

test("partial dependency: ONE failing statement degrades exactly its own sources", { skip: SKIP }, async () => {
  const ctx = await bootstrap();
  const { db, tenant } = ctx;
  try {
    // Fail exactly the learners statement (identified by its per_school CTE).
    const selective = {
      execute: (q: any) => {
        const text = String(q?.queryChunks?.map((c: any) => c?.value ?? "").join("") ?? "");
        if (text.includes("per_school") && text.includes("FROM learners")) {
          const err: any = new Error("injected failure");
          err.code = "57014";
          return Promise.reject(err);
        }
        return db.execute(q);
      },
    };
    const reader = await makeReader(selective);
    const sections = await reader.read(readRequest(tenant.id));
    assert.equal(sections.learners.ok, false);
    if (!sections.learners.ok) assert.equal(sections.learners.reason, "statement_timeout");
    // Everything else still read.
    assert.ok(sections.orgSchools.ok);
    assert.ok(sections.pilots.ok);
    assert.ok(sections.trend.ok);
    assert.ok(sections.compliance.ok);
  } finally {
    const { closeDb } = await import("@aivo/db");
    await closeDb(db);
  }
});

test("last-known-good: verified read persists; failure serves STALE with real age; max-stale expires", { skip: SKIP }, async () => {
  const ctx = await bootstrap();
  const { db, tenant } = ctx;
  try {
    await seedLearners(ctx, tenant.id, [12, 8], 0);
    const { createDistrictOverviewSnapshotStore } = await import(
      "../src/lib/district-overview-snapshots"
    );
    const { createLogger } = await import("@aivo/observability");
    const log = createLogger("lkg-test");
    const store = createDistrictOverviewSnapshotStore({ db, log });

    // 1. Verified save (what the route does after a successful read).
    await store.save(tenant.id, "90d|90", 1, [
      {
        sourceKey: "learners",
        envelope: { state: "ok", readAt: new Date().toISOString(), data: { total: 20, delta30d: 20 } } as any,
      },
    ]);
    const loaded = await store.load(tenant.id, "90d|90", 1);
    assert.ok(loaded.get("learners"), "snapshot row persisted");

    // 2. A failed refresh serves the section as STALE with the verified age.
    const stale = store.toStaleEnvelope(
      loaded.get("learners"),
      { reasonCode: "db_unreachable", retryable: true },
      new Date().toISOString(),
    );
    assert.ok(stale);
    assert.equal(stale!.state, "stale");
    assert.ok(stale!.snapshotAt, "stale envelope carries the verified timestamp");
    assert.deepEqual((stale as any).data, { total: 20, delta30d: 20 });
    assert.equal(stale!.reasonCode, "db_unreachable");

    // 3. Past max-stale: honestly unavailable, never data old enough to lie.
    const expiredStore = createDistrictOverviewSnapshotStore({ db, log, maxStaleMs: 1 });
    await new Promise((r) => setTimeout(r, 5));
    const expired = expiredStore.toStaleEnvelope(
      loaded.get("learners"),
      { reasonCode: "db_unreachable", retryable: true },
      new Date().toISOString(),
    );
    assert.equal(expired, null);

    // 4. Tenant isolation is structural: the sibling key space is empty.
    const otherLoad = await store.load(ctx.other.id, "90d|90", 1);
    assert.equal(otherLoad.size, 0);

    // 5. Lifecycle purge removes the tenant's snapshots.
    const purged = await store.purgeTenant(tenant.id);
    assert.ok(purged >= 1);
    assert.equal((await store.load(tenant.id, "90d|90", 1)).size, 0);
  } finally {
    const { closeDb } = await import("@aivo/db");
    await closeDb(db);
  }
});

test("route serves stale activity and trend snapshots when those reads fail", { skip: SKIP }, async () => {
  const ctx = await bootstrap();
  const { db, tenant } = ctx;
  const Fastify = (await import("fastify")).default;
  const { registerDistrictOverviewRoutes } = await import("../src/routes/district-overview");
  const { requireEnterpriseActor } = await import("../src/lib/namespace-guards");
  const { signJWT } = await import("@aivo/security");
  const { users, learners, lessonSessions } = await import("@aivo/db");
  const { eq } = await import("drizzle-orm");

  await seedLearners(ctx, tenant.id, [9, 6], 0);
  const [activeLearner] = await db
    .select({ id: learners.id })
    .from(learners)
    .where(eq(learners.tenantId, tenant.id))
    .limit(1);
  await db.insert(lessonSessions).values({
    tenantId: tenant.id,
    learnerId: activeLearner.id,
    tutorSku: "math-tutor",
    subject: "math",
    startedAt: new Date(),
  } as any);
  const [admin] = await db
    .insert(users)
    .values({
      email: `stale-admin-${ctx.stamp}@aivo.dev`,
      name: "Stale Admin",
      role: "DISTRICT_ADMIN",
      tenantId: tenant.id,
      passwordHash:
        "$argon2id$v=19$m=65536,t=3,p=4$AAAAAAAAAAAAAAAAAAAAAA$AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA",
    } as any)
    .returning();
  const token = await signJWT({ sub: admin.id, role: "DISTRICT_ADMIN", email: admin.email, tenantId: tenant.id } as any);
  const headers = { authorization: `Bearer ${token}` };

  // A read pool we can break on demand. The snapshot store stays on the
  // healthy pool — production-representative of the realistic failure
  // (heavy aggregates time out while cheap PK reads still answer; a FULL
  // database outage is out of LKG's reach by construction and is the web
  // transport's fallback territory).
  let broken = false;
  const { PgDialect } = await import("drizzle-orm/pg-core");
  const dialect = new PgDialect();
  const flakyPool = {
    execute: (q: any) => {
      const query = dialect.sqlToQuery(q).sql;
      if (
        broken &&
        (query.includes("lesson_sessions") || query.includes("district_mastery_daily"))
      ) {
        const err: any = new Error("connection refused");
        err.code = "08006";
        return Promise.reject(err);
      }
      return db.execute(q);
    },
  };
  const { createDistrictOverviewReader } = await import("../src/lib/district-overview-read");
  const { createDistrictOverviewSnapshotStore } = await import(
    "../src/lib/district-overview-snapshots"
  );
  const { createLogger } = await import("@aivo/observability");
  const log = createLogger("stale-e2e");
  const reader = createDistrictOverviewReader({
    db: flakyPool,
    log,
    snapshots: createDistrictOverviewSnapshotStore({ db, log }),
    // Fresh window 0 so the second request re-reads instead of reusing the
    // first (successful) coalesced result.
    freshWindowMs: 0,
  });
  const app = Fastify();
  await app.register(async (ent: any) => {
    ent.addHook("preHandler", requireEnterpriseActor);
    registerDistrictOverviewRoutes(ent, db, { reader });
  });
  await app.ready();
  try {
    // Healthy pass: 200 with live data; snapshots persist (tracked saves).
    const first = await app.inject({ method: "GET", url: `/admin/districts/${tenant.id}/overview?period=90d`, headers });
    assert.equal(first.statusCode, 200, first.body);
    const firstBody = first.json() as any;
    assert.equal(firstBody.learners.total, 15);
    assert.equal(firstBody.sources.learners.state, "ok");
    assert.equal(firstBody.learners.activeInPeriod, 1);
    assert.equal(firstBody.learners.activityState, "ok");
    // Wait for the tracked snapshot save to land.
    const { sql } = await import("drizzle-orm");
    const deadline = Date.now() + 5000;
    let saved = 0;
    while (saved === 0 && Date.now() < deadline) {
      const res: any = await db.execute(
        sql`SELECT count(*)::int AS c FROM district_overview_snapshots WHERE tenant_id = ${tenant.id}`,
      );
      saved = Number((res.rows ?? res)[0].c);
      if (saved === 0) await new Promise((r) => setTimeout(r, 100));
    }
    assert.ok(saved > 0, "verified snapshots persisted after the healthy read");

    // The activity and trend reads fail; their snapshots remain explicit and
    // retain the values verified by the successful pass.
    broken = true;
    // New request outside the fresh window: force by waiting past the
    // coalescer's fresh reuse of the successful read.
    await new Promise((r) => setTimeout(r, 20));
    const second = await app.inject({
      method: "GET",
      url: `/admin/districts/${tenant.id}/overview?period=90d&nocoalesce=${Date.now()}`,
      headers,
    });
    assert.equal(second.statusCode, 200, second.body);
    const body = second.json() as any;
    const { validateDistrictOverview } = await import("@aivo/admin-contracts");
    const validation = validateDistrictOverview(body);
    assert.ok(
      validation.ok,
      `stale district snapshot violates the shared contract: ${
        validation.ok ? "" : validation.mismatches.join("; ")
      }`,
    );
    assert.equal(body.sources.learners.state, "ok", JSON.stringify(body.sources.learners));
    assert.equal(body.sources.learnerActivity, undefined);
    assert.equal(body.learners.total, 15);
    assert.equal(body.learners.activityState, "stale");
    assert.equal(body.learners.activeInPeriod, 1);
    assert.equal(body.learners.activeInPeriod, firstBody.learners.activeInPeriod);
    assert.equal(body.learners.previousActiveInPeriod, firstBody.learners.previousActiveInPeriod);
    assert.equal(body.learners.newInPeriod, firstBody.learners.newInPeriod);
    assert.equal(body.learners.previousNewInPeriod, firstBody.learners.previousNewInPeriod);
    assert.equal(body.sources.participationTrend.state, "stale");
    assert.equal(body.participationTrend.previousWindowState, "stale");
    assert.deepEqual(
      body.participationTrend.previousWindow,
      firstBody.participationTrend.previousWindow,
    );
  } finally {
    await app.close();
    const { closeDb } = await import("@aivo/db");
    await closeDb(db);
  }
});

test("coalescing: concurrent identical reads share one execution", { skip: SKIP }, async () => {
  const ctx = await bootstrap();
  const { db, tenant } = ctx;
  try {
    const counted = countingDb(db);
    const reader = await makeReader(counted.handle, { freshWindowMs: 60_000 });
    const req = readRequest(tenant.id);
    const [a, b, c] = await Promise.all([reader.read(req), reader.read(req), reader.read(req)]);
    assert.ok(counted.count() <= 9, `3 concurrent reads must share 1 execution (${counted.count()} statements)`);
    assert.equal(a, b);
    assert.equal(b, c);
    // Inside the fresh window, a follow-up read reuses the settled result.
    await reader.read(req);
    assert.ok(counted.count() <= 9, "fresh-window reuse must not re-execute");
  } finally {
    const { closeDb } = await import("@aivo/db");
    await closeDb(db);
  }
});

test("circuit breaker: consecutive failures fail fast with circuit_open", { skip: SKIP }, async () => {
  const failing = {
    execute: () => {
      const err: any = new Error("down");
      err.code = "08006";
      return Promise.reject(err);
    },
  };
  const { createCircuitBreaker } = await import("../src/lib/bounded-read");
  const breaker = createCircuitBreaker({ failureThreshold: 3, cooldownMs: 60_000 });
  const reader = await makeReader(failing, { breaker, freshWindowMs: 0 });
  // First read: 9 statements fail against the dependency, opening the circuit.
  const first = await reader.read(readRequest("00000000-0000-0000-0000-000000000001"));
  assert.equal(first.orgSchools.ok, false);
  // Second read: fails FAST without touching the db.
  const second = await reader.read(
    readRequest("00000000-0000-0000-0000-000000000001", { requestedPeriod: "30d" }),
  );
  const reasons = [
    second.orgSchools,
    second.learners,
    second.pilots,
    second.trend,
    second.learnerActivity,
  ].map((r) => (r.ok ? "ok" : r.reason));
  assert.ok(reasons.every((r) => r === "circuit_open"), JSON.stringify(reasons));
  assert.equal(reader.breaker.state(), "open");
});
