/**
 * Data-truth contract for the customer overview read models (redesign
 * Phase 3). Pins the honesty rules end-to-end against a real Postgres:
 *
 *   - No lesson activity in the window → completionRate is NULL and the
 *     lessonActivity source reports `empty` — never 0% (P0-3).
 *   - A day WITH sessions but zero completions is a TRUE 0; a day with
 *     no sessions is a NULL gap with sessions: 0.
 *   - District compliance is `not_configured` with a NULL score and the
 *     approved control model — and is INDEPENDENT of the platform's
 *     global security_controls register (P0-1).
 *   - District trend with no snapshot rows → hasTrend false, trend [],
 *     trendDays all unobserved — no convincing all-zero line.
 *   - A per-source envelope is present on both payloads (P0-2).
 *   - Consent on file means consent filed by the learner's parent of record:
 *     a row anyone else put on the ledger for the child neither closes the
 *     consent gap nor is listed as a parent acknowledgment.
 *
 * DATABASE_URL required; skipped otherwise.
 */
import { test } from "node:test";
import assert from "node:assert";

const SKIP = !process.env.DATABASE_URL;

function failSelectForTable(db: any, tableToFail: any) {
  const wrapBuilder = (builder: any, fail: boolean): any =>
    new Proxy(builder, {
      get(target, property) {
        const value = Reflect.get(target, property);
        if (property === "from") {
          return (table: any) => wrapBuilder(target.from(table), table === tableToFail);
        }
        if (property === "then") {
          return fail
            ? (_resolve: unknown, reject: (reason: unknown) => void) =>
                reject(Object.assign(new Error("read unavailable"), { code: "08006" }))
            : value.bind(target);
        }
        return typeof value === "function"
          ? (...args: any[]) => wrapBuilder(value.apply(target, args), fail)
          : value;
      },
    });

  return new Proxy(db, {
    get(target, property) {
      const value = Reflect.get(target, property);
      if (property === "select") {
        return (...args: any[]) => wrapBuilder(value.apply(target, args), false);
      }
      return typeof value === "function" ? value.bind(target) : value;
    },
  });
}

async function bootstrapSchool(options: { failSessions?: boolean } = {}) {
  const Fastify = (await import("fastify")).default;
  const { createDb, lessonSessions, tenants, users } = await import("@aivo/db");
  const { signJWT } = await import("@aivo/security");
  const { registerSchoolOverviewRoutes } = await import("../src/routes/school-overview");
  const { requireEnterpriseActor } = await import("../src/lib/namespace-guards");
  const db = createDb(process.env.DATABASE_URL!);
  const routeDb = options.failSessions ? failSelectForTable(db, lessonSessions) : db;
  const app = Fastify();
  await app.register(async (ent: any) => {
    ent.addHook("preHandler", requireEnterpriseActor);
    registerSchoolOverviewRoutes(ent, routeDb);
  });
  await app.ready();
  const [tenant] = await db
    .insert(tenants)
    .values({ name: `Honesty School ${Date.now()}`, type: "B2B_SCHOOL" } as any)
    .returning();
  const [admin] = await db
    .insert(users)
    .values({
      email: `honesty-principal-${Date.now()}@aivo.dev`,
      name: "Honesty Principal",
      role: "SCHOOL_ADMIN",
      tenantId: tenant.id,
    } as any)
    .returning();
  const token = await signJWT({
    sub: admin.id,
    role: "SCHOOL_ADMIN",
    email: admin.email,
    tenantId: tenant.id,
  } as any);
  return { app, db, tenant, admin, auth: { Authorization: `Bearer ${token}` } };
}

async function teardown(app: any, db: any) {
  const { closeDb } = await import("@aivo/db");
  await app.close();
  await closeDb(db);
}

test(
  "school overview: NO lesson activity → completionRate null + empty state, never 0% (P0-3)",
  { skip: SKIP },
  async () => {
    const { app, db, tenant, auth } = await bootstrapSchool();
    try {
      const res = await app.inject({
        method: "GET",
        url: `/admin/schools/${tenant.id}/overview`,
        headers: auth,
      });
      assert.equal(res.statusCode, 200, res.body);
      const body = res.json() as any;
      assert.strictEqual(body.completionRate, null, "no observations must be null, not 0");
      assert.strictEqual(body.hasLessonActivity, false);
      assert.strictEqual(body.sessionsInWindow, 0);
      assert.equal(body.sources.lessonActivity.state, "empty");
      // Every trend day is an unobserved gap: sessions 0, completionRate null.
      assert.ok(Array.isArray(body.termTrend));
      for (const day of body.termTrend) {
        assert.strictEqual(day.completionRate, null);
        assert.strictEqual(day.sessions, 0);
      }
      // The read-state envelope exists and knows the read time.
      assert.ok(body.sources.learners.readAt);
      assert.equal(body.sources.learners.state, "empty");
    } finally {
      await teardown(app, db);
    }
  },
);

test(
  "school overview: sessions with zero completions → TRUE 0%, day-level gaps stay null",
  { skip: SKIP },
  async () => {
    const { app, db, tenant, admin, auth } = await bootstrapSchool();
    const { learners, lessonSessions } = await import("@aivo/db");
    try {
      const [learner] = await db
        .insert(learners)
        .values({
          tenantId: tenant.id,
          userId: admin.id,
          parentId: admin.id,
          name: "Zero Completion Learner",
        } as any)
        .returning();
      // Two sessions today, neither completed → a REAL, observed 0%.
      await db.insert(lessonSessions).values([
        {
          tenantId: tenant.id,
          learnerId: learner.id,
          tutorSku: "math-tutor",
          subject: "math",
          status: "STARTED",
          startedAt: new Date(),
        },
        {
          tenantId: tenant.id,
          learnerId: learner.id,
          tutorSku: "math-tutor",
          subject: "math",
          status: "STARTED",
          startedAt: new Date(),
        },
      ] as any);
      const res = await app.inject({
        method: "GET",
        url: `/admin/schools/${tenant.id}/overview`,
        headers: auth,
      });
      assert.equal(res.statusCode, 200, res.body);
      const body = res.json() as any;
      assert.strictEqual(body.completionRate, 0, "observed zero completions is a true 0");
      assert.strictEqual(body.hasLessonActivity, true);
      assert.equal(body.sessionsInWindow, 2);
      assert.equal(body.sources.lessonActivity.state, "ok");
      const observedDays = body.termTrend.filter((d: any) => d.sessions > 0);
      const gapDays = body.termTrend.filter((d: any) => d.sessions === 0);
      assert.equal(observedDays.length, 1);
      assert.strictEqual(observedDays[0].completionRate, 0);
      for (const day of gapDays) assert.strictEqual(day.completionRate, null);
    } finally {
      await teardown(app, db);
    }
  },
);

test(
  "school overview: widened session read isolates current and previous windows",
  { skip: SKIP },
  async () => {
    const { app, db, tenant, admin, auth } = await bootstrapSchool();
    const { learners, lessonSessions } = await import("@aivo/db");
    try {
      const [currentLearner, secondCurrentLearner] = await db
        .insert(learners)
        .values([
          {
            tenantId: tenant.id,
            userId: admin.id,
            parentId: admin.id,
            name: "Current Learner One",
          },
          {
            tenantId: tenant.id,
            userId: admin.id,
            parentId: admin.id,
            name: "Current Learner Two",
          },
        ] as any)
        .returning();
      const now = Date.now();
      await db.insert(lessonSessions).values([
        {
          tenantId: tenant.id,
          learnerId: currentLearner.id,
          tutorSku: "math-tutor",
          subject: "math",
          status: "COMPLETED",
          startedAt: new Date(now - 2 * 86_400_000),
        },
        {
          tenantId: tenant.id,
          learnerId: secondCurrentLearner.id,
          tutorSku: "math-tutor",
          subject: "math",
          status: "STARTED",
          startedAt: new Date(now - 3 * 86_400_000),
        },
        {
          tenantId: tenant.id,
          learnerId: currentLearner.id,
          tutorSku: "math-tutor",
          subject: "math",
          status: "COMPLETED",
          startedAt: new Date(now - 8 * 86_400_000),
        },
        {
          tenantId: tenant.id,
          learnerId: currentLearner.id,
          tutorSku: "math-tutor",
          subject: "math",
          status: "STARTED",
          startedAt: new Date(now - 9 * 86_400_000),
        },
        {
          tenantId: tenant.id,
          learnerId: currentLearner.id,
          tutorSku: "math-tutor",
          subject: "math",
          status: "COMPLETED",
          startedAt: new Date(now - 20 * 86_400_000),
        },
      ] as any);

      const beforeReq = Date.now();
      const res = await app.inject({
        method: "GET",
        url: `/admin/schools/${tenant.id}/overview?period=7d`,
        headers: auth,
      });
      const afterReq = Date.now();
      assert.equal(res.statusCode, 200, res.body);
      const body = res.json() as any;
      assert.equal(body.windowDays, 7);
      assert.equal(body.sessionsInWindow, 2);
      assert.equal(body.completionRate, 50);
      assert.equal(body.hasLessonActivity, true);
      assert.equal(body.termTrend.reduce((total: number, day: any) => total + day.sessions, 0), 2);
      assert.equal(body.activeLearnersInPeriod, 2);
      assert.equal(body.previousActiveLearnersInPeriod, 1);
      assert.equal(body.previousSessionsInWindow, 2);
      assert.equal(body.previousCompletionRate, 50);
      assert.equal(body.previousWindowState, "ok");
      const termSinceMs = new Date(body.previousWindow.windowEnd).getTime();
      const prevDurationMs =
        termSinceMs - new Date(body.previousWindow.windowStart).getTime();
      assert.ok(
        prevDurationMs >= beforeReq - termSinceMs &&
          prevDurationMs <= afterReq - termSinceMs,
        `expected previousWindow duration (${prevDurationMs}ms) to equal elapsed now - termSince ([${beforeReq - termSinceMs}, ${afterReq - termSinceMs}])`,
      );
      assert.equal(body.sources.lessonActivity.state, "ok");
    } finally {
      await teardown(app, db);
    }
  },
);

test(
  "school overview marks widened session metrics unavailable when the session read fails",
  { skip: SKIP },
  async () => {
    const { app, db, tenant, auth } = await bootstrapSchool({ failSessions: true });
    try {
      const res = await app.inject({
        method: "GET",
        url: `/admin/schools/${tenant.id}/overview?period=7d`,
        headers: auth,
      });
      assert.equal(res.statusCode, 200, res.body);
      const body = res.json() as any;
      assert.equal(body.previousWindowState, "unavailable");
      assert.equal(body.activeLearnersInPeriod, null);
      assert.equal(body.previousActiveLearnersInPeriod, null);
      assert.equal(body.previousCompletionRate, null);
      assert.equal(body.previousSessionsInWindow, null);
      assert.equal(body.completionRate, null);
      assert.equal(body.sessionsInWindow, null);
      assert.equal(body.sources.lessonActivity.state, "unavailable");
      assert.notEqual(body.sources.learners.state, "unavailable");
    } finally {
      await teardown(app, db);
    }
  },
);

test(
  "school overview: SPED_LEAD projection drops class mastery, parent emails, imports and rostering (P1-2)",
  { skip: SKIP },
  async () => {
    const { app, db, tenant, admin } = await bootstrapSchool();
    const { signJWT } = await import("@aivo/security");
    const { learners, adminClassrooms, consentRecords, users, iepProfiles } = await import("@aivo/db");
    try {
      // A learner with an IEP in a class, plus a consent record, so every
      // narrowed field has real data to (not) show.
      const [learnerUser] = await db
        .insert(users)
        .values({
          email: `sped-learner-user-${Date.now()}@aivo.dev`,
          name: "Learner User",
          role: "LEARNER",
          tenantId: tenant.id,
        } as any)
        .returning();
      const [parent] = await db
        .insert(users)
        .values({
          email: `sped-parent-${Date.now()}@aivo.dev`,
          name: "Consenting Parent",
          role: "PARENT",
          tenantId: tenant.id,
        } as any)
        .returning();
      const [learner] = await db
        .insert(learners)
        .values({
          tenantId: tenant.id,
          userId: learnerUser.id,
          parentId: parent.id,
          name: "SPED Projection Learner",
        } as any)
        .returning();
      await db.insert(iepProfiles).values({
        learnerId: learner.id,
        lifecycleState: "finalised",
        reviewDate: new Date(Date.now() + 20 * 24 * 60 * 60 * 1000),
      } as any);
      await db.insert(adminClassrooms).values({
        id: `cls_sped_${Date.now()}`,
        schoolId: tenant.id,
        name: "Room 12",
        learnerIds: [learner.id],
        teacherIds: [],
      } as any);
      await db.insert(consentRecords).values({
        parentId: parent.id,
        childId: learnerUser.id,
        consentType: "communication",
        version: "v1",
        grantedAt: new Date(),
      } as any);

      const spedToken = await signJWT({
        sub: admin.id,
        role: "SPED_LEAD",
        email: admin.email,
        tenantId: tenant.id,
      } as any);
      const res = await app.inject({
        method: "GET",
        url: `/admin/schools/${tenant.id}/overview`,
        headers: { Authorization: `Bearer ${spedToken}` },
      });
      assert.equal(res.statusCode, 200, res.body);
      const body = res.json() as any;
      // Class mastery is dropped; only IEP classes remain in staff context.
      assert.ok(Array.isArray(body.classes));
      assert.ok(body.classes.length >= 1);
      for (const c of body.classes) {
        assert.strictEqual(c.avgMastery, null, "SPED fetch must not carry class mastery");
        assert.ok(c.iepLearners > 0, "SPED staff context is classes-with-IEPs only");
      }
      // Parent emails never serialize to a SPED session.
      for (const r of body.parentAcknowledgmentsSummary.recent) {
        assert.strictEqual(r.parentEmail, null, "SPED fetch must not carry parent emails");
        assert.ok(r.parentName, "display name remains for the workspace");
      }
      // Principal-only operations are permission_limited — absent, not broken.
      assert.strictEqual(body.rostering, null);
      assert.strictEqual(body.recentImports, null);
      assert.equal(body.sources.rosterHealth.state, "permission_limited");
      assert.equal(body.sources.imports.state, "permission_limited");

      // The SAME school read by the principal keeps the full projection.
      const principalRes = await app.inject({
        method: "GET",
        url: `/admin/schools/${tenant.id}/overview`,
        headers: { Authorization: `Bearer ${await signJWT({ sub: admin.id, role: "SCHOOL_ADMIN", email: admin.email, tenantId: tenant.id } as any)}` },
      });
      const principalBody = principalRes.json() as any;
      assert.ok(principalBody.rostering, "principal keeps rostering");
      assert.ok(Array.isArray(principalBody.recentImports));
      assert.ok(
        principalBody.parentAcknowledgmentsSummary.recent.some((r: any) => r.parentEmail),
        "principal keeps parent contact",
      );
    } finally {
      await teardown(app, db);
    }
  },
);

test(
  "school overview: a consent row not filed by the learner's parent of record neither closes the gap nor lists as an acknowledgment",
  { skip: SKIP },
  async () => {
    const { app, db, tenant, admin, auth } = await bootstrapSchool();
    const { learners, consentRecords, users, iepProfiles, tenants } = await import("@aivo/db");
    try {
      const stamp = Date.now();
      const mkUser = async (name: string, role: string, tenantId = tenant.id) => {
        const [u] = await db
          .insert(users)
          .values({ email: `${name}-${stamp}@aivo.dev`, name, role, tenantId } as any)
          .returning();
        return u;
      };
      const learnerUser = await mkUser("forged-consent-learner", "LEARNER");
      const parent = await mkUser("forged-consent-parent", "PARENT");
      const [otherTenant] = await db
        .insert(tenants)
        .values({ name: `Other Family ${stamp}`, type: "B2C_FAMILY" } as any)
        .returning();
      const stranger = await mkUser("forged-consent-stranger", "PARENT", otherTenant.id);
      const [learner] = await db
        .insert(learners)
        .values({ tenantId: tenant.id, userId: learnerUser.id, parentId: parent.id, name: "Forged Consent Learner" } as any)
        .returning();
      await db.insert(iepProfiles).values({
        learnerId: learner.id,
        lifecycleState: "finalised",
        reviewDate: new Date(Date.now() + 20 * 24 * 60 * 60 * 1000),
      } as any);
      // Filed by a parent of another tenant and by a member of the school's
      // own staff — neither is this learner's parent of record.
      for (const filer of [stranger.id, admin.id]) {
        await db.insert(consentRecords).values({
          parentId: filer,
          childId: learnerUser.id,
          consentType: "COPPA_PARENTAL",
          version: "1.0",
        } as any);
      }

      const read = async () => {
        const res = await app.inject({ method: "GET", url: `/admin/schools/${tenant.id}/overview`, headers: auth });
        assert.equal(res.statusCode, 200, res.body);
        return (res.json() as any).parentAcknowledgmentsSummary;
      };

      const forged = await read();
      assert.equal(forged.consentGapCount, 1, "the gap is still open");
      assert.deepEqual(forged.consentGapPreview.map((g: any) => g.learnerId), [learner.id]);
      assert.equal(forged.activeTotal, 0, "a forged row is not an acknowledgment");
      assert.deepEqual(forged.recent, []);
      assert.ok(!JSON.stringify(forged).includes(stranger.id), "the filer is never presented as the learner's parent");

      // The parent of record's own consent closes the gap and is the only row listed.
      const [real] = await db
        .insert(consentRecords)
        .values({ parentId: parent.id, childId: learnerUser.id, consentType: "COPPA_PARENTAL", version: "1.0" } as any)
        .returning();
      const closed = await read();
      assert.equal(closed.consentGapCount, 0);
      assert.deepEqual(closed.consentGapPreview, []);
      assert.equal(closed.activeTotal, 1);
      assert.deepEqual(closed.recent.map((r: any) => [r.id, r.parentId]), [[real.id, parent.id]]);
    } finally {
      await teardown(app, db);
    }
  },
);

async function bootstrapDistrict() {
  const Fastify = (await import("fastify")).default;
  const { createDb, tenants, users } = await import("@aivo/db");
  const { signJWT } = await import("@aivo/security");
  const { registerDistrictOverviewRoutes } = await import("../src/routes/district-overview");
  const { requireEnterpriseActor } = await import("../src/lib/namespace-guards");
  const db = createDb(process.env.DATABASE_URL!);
  const app = Fastify();
  await app.register(async (ent: any) => {
    ent.addHook("preHandler", requireEnterpriseActor);
    registerDistrictOverviewRoutes(ent, db);
  });
  await app.ready();
  const [tenant] = await db
    .insert(tenants)
    .values({ name: `Honesty District ${Date.now()}`, type: "B2B_DISTRICT" } as any)
    .returning();
  const [admin] = await db
    .insert(users)
    .values({
      email: `honesty-da-${Date.now()}@aivo.dev`,
      name: "Honesty District Admin",
      role: "DISTRICT_ADMIN",
      tenantId: tenant.id,
    } as any)
    .returning();
  const token = await signJWT({
    sub: admin.id,
    role: "DISTRICT_ADMIN",
    email: admin.email,
    tenantId: tenant.id,
  } as any);
  return { app, db, tenant, auth: { Authorization: `Bearer ${token}` } };
}

test(
  "district overview: compliance is not_configured with NULL score — never the platform SOC-2 register (P0-1)",
  { skip: SKIP },
  async () => {
    const { app, db, tenant, auth } = await bootstrapDistrict();
    const { securityControls } = await import("@aivo/db");
    try {
      // Seed the PLATFORM control register with a fully-implemented
      // control. If the district score were still derived from it, the
      // score would be a non-null number.
      await db.insert(securityControls).values({
        code: `HONESTY-${Date.now()}`,
        title: "Platform control that must never leak into a district score",
        status: "implemented",
      } as any);
      const res = await app.inject({
        method: "GET",
        url: `/admin/districts/${tenant.id}/overview`,
        headers: auth,
      });
      assert.equal(res.statusCode, 200, res.body);
      const body = res.json() as any;
      assert.equal(body.compliance.state, "not_configured");
      assert.strictEqual(body.compliance.score, null, "no evidence must be null, not a platform-derived number");
      assert.equal(body.sources.compliance.state, "not_configured");
      // WS-F: the real tenant evidence model replaced the permanent
      // placeholder — an unconfigured tenant is the intentional SETUP
      // state, still with a NULL (never platform-derived) score.
      assert.equal(body.compliance.reasonCode, "compliance_not_started");
      // The approved district control model rides along for the drawer.
      assert.ok(Array.isArray(body.compliance.controlModel));
      assert.ok(body.compliance.controlModel.includes("ferpa-agreement"));
      assert.ok(body.compliance.controlModel.includes("sso-enforcement"));
      assert.equal(body.compliance.controlModel.length, 16);
      assert.ok(Array.isArray(body.compliance.missingEvidence));
      assert.equal(body.compliance.calculationVersion, "district-evidence-v1");
    } finally {
      await teardown(app, db);
    }
  },
);

test(
  "district overview: no snapshot rows → hasTrend false, EMPTY trend, all days unobserved (P0-3)",
  { skip: SKIP },
  async () => {
    const { app, db, tenant, auth } = await bootstrapDistrict();
    try {
      const res = await app.inject({
        method: "GET",
        url: `/admin/districts/${tenant.id}/overview`,
        headers: auth,
      });
      assert.equal(res.statusCode, 200, res.body);
      const body = res.json() as any;
      assert.strictEqual(body.hasTrend, false);
      assert.equal(body.observedTrendDays, 0);
      assert.deepEqual(body.trend, [], "no evidence must not produce a zero-filled series");
      assert.equal(body.sources.participationTrend.state, "empty");
      assert.ok(Array.isArray(body.trendDays));
      for (const day of body.trendDays) {
        assert.strictEqual(day.observed, false);
        assert.strictEqual(day.mastery, null);
      }
      // Successful zero stays a real zero: schools/learners read fine and
      // count 0 — countable, with `empty` source state.
      assert.equal(body.schools.total, 0);
      assert.equal(body.sources.schools.state, "empty");
    } finally {
      await teardown(app, db);
    }
  },
);

test(
  "district overview: observed snapshot rows → hasTrend true, unobserved days stay null in trendDays",
  { skip: SKIP },
  async () => {
    const { app, db, tenant, auth } = await bootstrapDistrict();
    const { districtMasteryDaily } = await import("@aivo/db");
    try {
      const today = new Date().toISOString().slice(0, 10);
      await db.insert(districtMasteryDaily).values({
        tenantId: tenant.id,
        day: today,
        mastery: 61,
        onTrack: 70,
        atRisk: 20,
        needsSupport: 10,
      } as any);
      const res = await app.inject({
        method: "GET",
        url: `/admin/districts/${tenant.id}/overview`,
        headers: auth,
      });
      assert.equal(res.statusCode, 200, res.body);
      const body = res.json() as any;
      assert.strictEqual(body.hasTrend, true);
      assert.equal(body.observedTrendDays, 1);
      assert.equal(body.trend.length, body.windowDays, "legacy series keeps calendar continuity for a valid series");
      const observed = body.trendDays.filter((d: any) => d.observed);
      assert.equal(observed.length, 1);
      assert.equal(observed[0].mastery, 61);
      const unobserved = body.trendDays.filter((d: any) => !d.observed);
      for (const day of unobserved) assert.strictEqual(day.mastery, null);
      assert.equal(body.sources.participationTrend.state, "ok");
      assert.equal(
        body.sources.participationTrend.sourceAsOf,
        `${today}T00:00:00.000Z`,
        "trend sourceAsOf is the last SNAPSHOT day, not the request time",
      );
    } finally {
      await teardown(app, db);
    }
  },
);
