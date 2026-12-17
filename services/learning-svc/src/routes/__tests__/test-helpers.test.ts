/**
 * /api/__test__/* fixture helpers (DB-backed).
 *
 * Pins the contract the e2e harness relies on:
 *   1. POST /api/__test__/lesson-session inserts ONE CONTENT_READY lesson
 *      session whose sessionData mirrors the real generation path
 *      (stagePlan built by buildStagePlan + fixture marker) — the exact row
 *      family-svc's loadLessonRuns surfaces to the parent as status "ready";
 *   2. calling it again CONVERGES (exactly one fixture row, no accumulation)
 *      and never touches non-fixture rows;
 *   3. tenantId falls back to an existing lesson session's tenant, and a
 *      learner with no resolvable tenant gets a 422 asking for tenantId;
 *   4. every request without the correct x-fixture-auth header is a flat 404
 *      (auth-hook skip + constant-time route guard);
 *   5. with LEARNING_TEST_MODE=1 but FIXTURE_AUTH_TOKEN unset, NOTHING is
 *      registered and exactly one warning is logged.
 *
 * Skipped when DATABASE_URL is unset (CI's billing-integration job provides
 * the real Postgres, same as the other DB-backed suites here).
 */
import { test } from "node:test";
import assert from "node:assert/strict";

import { dbSuiteSkip } from "./helpers/db-gate.js";
const SKIP = dbSuiteSkip(); // skips without a DB; FAILS without one under AIVO_REQUIRE_DB_CERTIFICATION=1

const TOKEN = "e2e-fixture-token-for-tests";

/** Minimal pino-compatible logger capturing warn() calls. */
function stubLogger() {
  const warns: string[] = [];
  const logger: Record<string, unknown> = {
    info() {},
    error() {},
    debug() {},
    fatal() {},
    trace() {},
    silent() {},
    level: "info",
    warn(...args: unknown[]) {
      warns.push(args.map((a) => (typeof a === "string" ? a : JSON.stringify(a))).join(" "));
    },
  };
  logger.child = () => logger;
  return { logger, warns };
}

type Env = Record<string, string | undefined>;

function setEnv(env: Env) {
  for (const [k, v] of Object.entries(env)) {
    if (v === undefined) delete process.env[k];
    else process.env[k] = v;
  }
}

/**
 * Build a minimal app carrying exactly what the real service mounts around
 * these routes: the global auth hook (whose /api/__test__/ skip is part of
 * the contract under test) + the test-helper routes.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type PrepareStub = (request: any, reply: any) => unknown;

async function makeApp(env: Env, { withAuthHook = true, withEntryCheckRoutes = false, prepareStub = undefined as PrepareStub | undefined } = {}) {
  setEnv({ NODE_ENV: "test", ...env });
  const { default: Fastify } = await import("fastify");
  const { registerAuthHook } = await import("../../lib/tenant.js");
  const { registerTestHelperRoutes } = await import("../test-helpers.js");
  const { createDb } = await import("@aivo/db");
  const db = createDb(process.env.DATABASE_URL!);
  const { logger, warns } = stubLogger();
  // The registration warn goes to learningRouteLog (learning-svc builds
  // Fastify with logger: false, so app.log is a no-op in pods): capture it
  // there as well as on Fastify. Each app gets a fresh stub.
  const { learningRouteLog } = await import("../../lib/route-log.js");
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  learningRouteLog.logger = logger as any;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const app = Fastify({ loggerInstance: logger as any });
  if (withAuthHook) registerAuthHook(app);
  registerTestHelperRoutes(app, db);
  // Stands in for lesson-shell prepare's reserve depth probe (the real route needs the full planner).
  if (prepareStub) app.post("/api/learning/lesson-shell/prepare", prepareStub);
  if (withEntryCheckRoutes) {
    const { registerEntryCheckRoutes } = await import("../entry-check.js");
    registerEntryCheckRoutes(app, db);
  }
  await app.ready();
  return { app, db, warns };
}

async function closeAll(app: { close(): Promise<unknown> }, db: unknown) {
  const { closeDb } = await import("@aivo/db");
  await app.close();
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  await closeDb(db as any);
}

/** Seed tenant + parent + learner (FK closure for lesson_sessions). */
async function seedLearner(db: unknown): Promise<{ tenantId: string; learnerId: string; parentUserId: string }> {
  const { tenants, users, learners } = await import("@aivo/db");
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const d = db as any;
  const stamp = `${Date.now()}-${Math.random().toString(16).slice(2, 8)}`;
  const [t] = await d
    .insert(tenants)
    .values({ name: `fixture-${stamp}`, type: "B2C_FAMILY" })
    .returning();
  const [parent] = await d
    .insert(users)
    .values({
      tenantId: t.id,
      name: "Fixture Parent",
      role: "PARENT",
      email: `fixture-p-${stamp}@test.local`,
    })
    .returning();
  const [child] = await d
    .insert(users)
    .values({
      tenantId: t.id,
      name: "Fixture Learner",
      role: "LEARNER",
      email: `fixture-l-${stamp}@test.local`,
    })
    .returning();
  const [l] = await d
    .insert(learners)
    .values({ tenantId: t.id, userId: child.id, parentId: parent.id, name: "Fixture Learner" })
    .returning();
  return { tenantId: t.id as string, learnerId: l.id as string, parentUserId: parent.id as string };
}

async function fixtureRows(db: unknown, learnerId: string) {
  const { lessonSessions } = await import("@aivo/db");
  const { and, eq, sql } = await import("drizzle-orm");
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  return (db as any)
    .select()
    .from(lessonSessions)
    .where(
      and(
        eq(lessonSessions.learnerId, learnerId),
        eq(lessonSessions.status, "CONTENT_READY"),
        sql`${lessonSessions.sessionData} ->> 'fixture' = 'e2e'`,
      ),
    );
}

const ENABLED: Env = { LEARNING_TEST_MODE: "1", FIXTURE_AUTH_TOKEN: TOKEN };
const AUTH = { "x-fixture-auth": TOKEN };

test("health: 200 with the correct header; 404 without / with a wrong one", { skip: SKIP }, async () => {
  const { app, db } = await makeApp(ENABLED);
  try {
    const ok = await app.inject({ method: "GET", url: "/api/__test__/health", headers: AUTH });
    assert.equal(ok.statusCode, 200);
    assert.deepEqual(ok.json(), { ok: true, mode: "test", service: "learning-svc" });

    const missing = await app.inject({ method: "GET", url: "/api/__test__/health" });
    assert.equal(missing.statusCode, 404);
    assert.deepEqual(missing.json(), { error: "Not found" });

    const wrong = await app.inject({
      method: "GET",
      url: "/api/__test__/health",
      headers: { "x-fixture-auth": "wrong-token" },
    });
    assert.equal(wrong.statusCode, 404);
    assert.deepEqual(wrong.json(), { error: "Not found" });
  } finally {
    await closeAll(app, db);
  }
});

test("lesson-session: 404 without the correct header (never leaks existence)", { skip: SKIP }, async () => {
  const { app, db } = await makeApp(ENABLED);
  try {
    for (const headers of [undefined, { "x-fixture-auth": "nope" }]) {
      const res = await app.inject({
        method: "POST",
        url: "/api/__test__/lesson-session",
        headers,
        payload: { learnerId: "11111111-1111-1111-1111-111111111111" },
      });
      assert.equal(res.statusCode, 404);
      assert.deepEqual(res.json(), { error: "Not found" });
    }
  } finally {
    await closeAll(app, db);
  }
});

test("lesson-session: inserts one CONTENT_READY row with the real sessionData shape", { skip: SKIP }, async () => {
  const { app, db } = await makeApp(ENABLED);
  try {
    const { tenantId, learnerId } = await seedLearner(db);

    const res = await app.inject({
      method: "POST",
      url: "/api/__test__/lesson-session",
      headers: AUTH,
      payload: { learnerId, tenantId },
    });
    assert.equal(res.statusCode, 201);
    const body = res.json() as { sessionId: string; status: string };
    assert.equal(body.status, "CONTENT_READY");
    assert.ok(body.sessionId, "sessionId returned");

    const rows = await fixtureRows(db, learnerId);
    assert.equal(rows.length, 1);
    const row = rows[0];
    assert.equal(row.id, body.sessionId);
    assert.equal(row.tenantId, tenantId);
    assert.equal(row.status, "CONTENT_READY");
    assert.equal(row.contentType, "LESSON");
    assert.equal(row.subject, "math"); // default
    assert.equal(row.tutorSku, "ADDON_TUTOR_MATH"); // default

    // sessionData mirrors sessions.ts's CONTENT_READY write: a stagePlan of
    // the buildStagePlan shape, plus the fixture provenance marker.
    const sessionData = row.sessionData as {
      fixture: string;
      stagePlan: {
        title: string;
        objective: string;
        beats: Array<{ id: string; type: string; narration: string; surface: { type: string } }>;
        generatedFrom: string;
      };
    };
    assert.equal(sessionData.fixture, "e2e");
    assert.equal(sessionData.stagePlan.generatedFrom, "lesson_content");
    assert.ok(sessionData.stagePlan.title.length > 0);
    assert.ok(sessionData.stagePlan.objective.length > 0);
    assert.ok(sessionData.stagePlan.beats.length >= 2, "teach beats + closing check");
    for (const beat of sessionData.stagePlan.beats) {
      assert.ok(beat.id && beat.narration && beat.surface?.type, "beat is renderable");
    }

    // Downstream contract (family-svc engagement.ts loadLessonRuns): this row
    // must surface to the parent as a not-started ("ready") run.
    //   lessonRunStatus: COMPLETED→completed, IN_PROGRESS/CONTENT_GENERATING→
    //   in_progress, everything else→ready.
    assert.ok(!["COMPLETED", "IN_PROGRESS", "CONTENT_GENERATING"].includes(row.status));
    //   SKU_TO_TUTOR maps ADDON_TUTOR_MATH → "nova" (a known tutor, no fallback).
    assert.equal(row.tutorSku, "ADDON_TUTOR_MATH");
    //   subject "math" normalizes to "math" (lowercase passthrough).
    assert.equal(row.subject.toLowerCase(), "math");
    //   startedAt is NOT NULL (orderBy + ISO mapping in loadLessonRuns).
    assert.ok(row.startedAt instanceof Date);
    assert.equal(row.completedAt, null);
  } finally {
    await closeAll(app, db);
  }
});

test("lesson-session: converges — second call leaves exactly one fixture row", { skip: SKIP }, async () => {
  const { app, db } = await makeApp(ENABLED);
  try {
    const { tenantId, learnerId } = await seedLearner(db);

    const first = await app.inject({
      method: "POST",
      url: "/api/__test__/lesson-session",
      headers: AUTH,
      payload: { learnerId, tenantId },
    });
    assert.equal(first.statusCode, 201);
    const second = await app.inject({
      method: "POST",
      url: "/api/__test__/lesson-session",
      headers: AUTH,
      payload: { learnerId, tenantId, subject: "science", tutorSku: "ADDON_TUTOR_SCIENCE" },
    });
    assert.equal(second.statusCode, 201);

    const rows = await fixtureRows(db, learnerId);
    assert.equal(rows.length, 1, "exactly one fixture row after two calls");
    assert.equal(rows[0].id, (second.json() as { sessionId: string }).sessionId);
    assert.equal(rows[0].subject, "science");
    assert.equal(rows[0].tutorSku, "ADDON_TUTOR_SCIENCE");
  } finally {
    await closeAll(app, db);
  }
});

test("lesson-session: tenantId falls back to an existing session's tenant; non-fixture rows survive", { skip: SKIP }, async () => {
  const { app, db } = await makeApp(ENABLED);
  const { lessonSessions } = await import("@aivo/db");
  const { eq } = await import("drizzle-orm");
  try {
    const { tenantId, learnerId } = await seedLearner(db);
    // A REAL (non-fixture) completed session carries the tenant to inherit.
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const [real] = await (db as any)
      .insert(lessonSessions)
      .values({
        tenantId,
        learnerId,
        tutorSku: "ADDON_TUTOR_MATH",
        subject: "math",
        status: "COMPLETED",
        contentType: "LESSON",
        sessionData: { stagePlan: { beats: [] } },
        completedAt: new Date(),
      })
      .returning();

    const res = await app.inject({
      method: "POST",
      url: "/api/__test__/lesson-session",
      headers: AUTH,
      payload: { learnerId }, // no tenantId — must be inferred
    });
    assert.equal(res.statusCode, 201);

    const rows = await fixtureRows(db, learnerId);
    assert.equal(rows.length, 1);
    assert.equal(rows[0].tenantId, tenantId, "tenant inherited from the existing session");

    // Converge-delete must not have touched the real session.
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const all = await (db as any)
      .select()
      .from(lessonSessions)
      .where(eq(lessonSessions.learnerId, learnerId));
    assert.equal(all.length, 2, "real COMPLETED row + one fixture row");
    assert.ok(all.some((r: { id: string }) => r.id === real.id), "non-fixture row untouched");
  } finally {
    await closeAll(app, db);
  }
});

test("lesson-session: 422 when no tenant is resolvable; 400 without learnerId", { skip: SKIP }, async () => {
  const { app, db } = await makeApp(ENABLED);
  try {
    const { learnerId } = await seedLearner(db); // no sessions yet
    const res = await app.inject({
      method: "POST",
      url: "/api/__test__/lesson-session",
      headers: AUTH,
      payload: { learnerId },
    });
    assert.equal(res.statusCode, 422);
    const body = res.json() as { detail?: string };
    assert.match(body.detail ?? "", /tenantId/, "detail asks for tenantId");

    const noLearner = await app.inject({
      method: "POST",
      url: "/api/__test__/lesson-session",
      headers: AUTH,
      payload: {},
    });
    assert.equal(noLearner.statusCode, 400);
  } finally {
    await closeAll(app, db);
  }
});

test("baseline-profile: creates the canonical learner_profiles row, converges on repeat, guards auth/ids", { skip: SKIP }, async () => {
  const { app, db } = await makeApp(ENABLED);
  const { learnerProfiles } = await import("@aivo/db");
  const { eq } = await import("drizzle-orm");
  try {
    const { tenantId, learnerId } = await seedLearner(db);

    // Auth guard: flat 404 without/with a wrong header (never leaks existence).
    for (const headers of [undefined, { "x-fixture-auth": "nope" }]) {
      const res = await app.inject({ method: "POST", url: "/api/__test__/baseline-profile", headers, payload: { learnerId } });
      assert.equal(res.statusCode, 404);
      assert.deepEqual(res.json(), { error: "Not found" });
    }

    // First call creates ONE minimal row — the lesson-shell prepare gate keys
    // on row presence (baseline_completed_at is NOT NULL with default).
    const first = await app.inject({ method: "POST", url: "/api/__test__/baseline-profile", headers: AUTH, payload: { learnerId, tenantId } });
    assert.equal(first.statusCode, 201);
    const firstBody = first.json() as { profileId: string; baselineCompletedAt: string | null; reused: boolean };
    assert.ok(firstBody.profileId);
    assert.ok(firstBody.baselineCompletedAt, "gate signal present");
    assert.equal(firstBody.reused, false);

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const rows = await (db as any).select().from(learnerProfiles).where(eq(learnerProfiles.learnerId, learnerId));
    assert.equal(rows.length, 1);
    assert.equal(rows[0].tenantId, tenantId);
    assert.ok(rows[0].baselineCompletedAt instanceof Date);

    // Second call reuses (200) — never a duplicate (learner_id is unique).
    const second = await app.inject({ method: "POST", url: "/api/__test__/baseline-profile", headers: AUTH, payload: { learnerId, tenantId } });
    assert.equal(second.statusCode, 200);
    const secondBody = second.json() as { profileId: string; reused: boolean };
    assert.equal(secondBody.reused, true);
    assert.equal(secondBody.profileId, firstBody.profileId);

    // Caller errors: unknown learner 422, missing learnerId 400.
    const unknown = await app.inject({ method: "POST", url: "/api/__test__/baseline-profile", headers: AUTH, payload: { learnerId: "11111111-1111-1111-1111-111111111111" } });
    assert.equal(unknown.statusCode, 422);
    const noLearner = await app.inject({ method: "POST", url: "/api/__test__/baseline-profile", headers: AUTH, payload: {} });
    assert.equal(noLearner.statusCode, 400);
  } finally {
    await closeAll(app, db);
  }
});

test("lesson-pinned-alpha: fixture auth and the stored-name guard refuse without writes", { skip: SKIP }, async () => {
  const { app, db } = await makeApp(ENABLED);
  const { learners, lessonReserveItems, lessonSessions } = await import("@aivo/db");
  const { eq } = await import("drizzle-orm");
  try {
    const { learnerId } = await seedLearner(db);
    await (db as any).update(learners).set({ name: "Ordinary Learner" }).where(eq(learners.id, learnerId));
    const beforeReserve = await (db as any).select({ id: lessonReserveItems.id }).from(lessonReserveItems).where(eq(lessonReserveItems.learnerId, learnerId));
    const beforeSessions = await (db as any).select({ id: lessonSessions.id }).from(lessonSessions).where(eq(lessonSessions.learnerId, learnerId));

    for (const headers of [undefined, { "x-fixture-auth": "nope" }]) {
      const unauthenticated = await app.inject({
        method: "POST",
        url: "/api/__test__/lesson-pinned-alpha",
        headers,
        payload: { learnerId, tutorSlug: "nova" },
      });
      assert.equal(unauthenticated.statusCode, 404);
      assert.deepEqual(unauthenticated.json(), { error: "Not found" });
    }
    const refused = await app.inject({
      method: "POST",
      url: "/api/__test__/lesson-pinned-alpha",
      headers: AUTH,
      payload: { learnerId, tutorSlug: "nova" },
    });
    assert.equal(refused.statusCode, 409);
    assert.deepEqual(refused.json(), { error: "not_e2e_fixture" });
    assert.equal(
      (await (db as any).select({ id: lessonReserveItems.id }).from(lessonReserveItems).where(eq(lessonReserveItems.learnerId, learnerId))).length,
      beforeReserve.length,
    );
    assert.equal(
      (await (db as any).select({ id: lessonSessions.id }).from(lessonSessions).where(eq(lessonSessions.learnerId, learnerId))).length,
      beforeSessions.length,
    );
  } finally {
    await closeAll(app, db);
  }
});

/** Two lesson-shell cells of one learner: the one the next lesson start plans, and the next objective. */
async function reserveCells(tenantId: string, learnerId: string) {
  const { getTemplatesForTutor } = await import("@aivo/lesson-shell");
  const templates = getTemplatesForTutor("nova");
  const current = templates[0]!;
  const next = templates.find((t) => t.skillCode !== current.skillCode)!;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const cellOf = (t: any) => ({
    tutorSlug: "nova",
    subject: "Mathematics",
    skillCode: t.skillCode,
    topic: t.lesson.title,
    gradeTarget: "7",
    deliveryLevel: "4",
    functioningLevel: "GUIDED",
    difficultyBand: t.difficultyBand,
    locale: "en",
    accessPlanClass: "reduced_choices",
    readingDemand: "4",
    brainContext: { tenant_id: tenantId, learner_id: learnerId },
  });
  const ctxOf = (t: unknown, template: unknown) => ({ tenantId, learnerId, tutorSlug: "nova", profileRevision: "rev:prof-1", cell: cellOf(t), template });
  return { current: ctxOf(current, current), next: ctxOf(next, next) };
}

/** A ready reserve row carrying exactly the coordinates `shellReserveMatch` gives the cell. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
async function reserveRowFor(ctx: any, over: Record<string, unknown> = {}) {
  const { shellReserveMatch } = await import("../../services/lesson-reserve.js");
  const m = shellReserveMatch(ctx);
  const rand = () => Math.random().toString(16).slice(2);
  return {
    tenantId: m.tenantId, learnerId: m.learnerId, tutorSlug: m.tutorSlug, subject: "Mathematics", format: "lesson_shell",
    skillCode: m.objectiveId, objectiveId: m.objectiveId, gradeTarget: m.gradeTarget, rubricVersion: m.rubricVersion,
    profileRevision: m.profileRevision, learnerContextDigest: m.learnerContextDigest ?? null, planDay: new Date().toISOString().slice(0, 10),
    generationId: `g-${rand()}`, contentHash: `h-${rand()}`, promptVersion: m.promptVersion, modelPolicyVersion: m.modelPolicyVersion,
    safetyPolicyVersion: m.safetyPolicyVersion, groundingKey: m.groundingKey, qualityGateResult: { servingMode: "authored_only" },
    script: ctx.template, expiresAt: new Date(Date.now() + 86_400_000), ...over,
  };
}

test("lesson-reserve-depth: claimable counts only rows the current cell's claim accepts, readyTotal every ready row; writes nothing, guards auth/ids", { skip: SKIP }, async () => {
  const { lessonReserveItems, withTenantContext } = await import("@aivo/db");
  const { countClaimableShellReserve } = await import("../../services/lesson-reserve.js");
  const { eq } = await import("drizzle-orm");
  const probes: Array<{ headers: Record<string, unknown>; body: Record<string, unknown> }> = [];
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let current: any = null;
  const { app, db } = await makeApp(ENABLED, {
    prepareStub: async (request, reply) => {
      probes.push({ headers: request.headers, body: request.body });
      const counted = await countClaimableShellReserve(db, current);
      return reply.send({ status: "reserve_depth", objectiveId: current.cell.skillCode, ...counted });
    },
  });
  const url = "/api/__test__/lesson-reserve-depth";
  try {
    const { tenantId, learnerId } = await seedLearner(db);
    const cells = await reserveCells(tenantId, learnerId);
    current = cells.current;
    for (const headers of [undefined, { "x-fixture-auth": "nope" }]) {
      const res = await app.inject({ method: "POST", url, headers, payload: { learnerId, tutorSlug: "nova" } });
      assert.equal(res.statusCode, 404);
    }
    const depth = async (tutorSlug = "nova") => {
      const res = await app.inject({ method: "POST", url, headers: AUTH, payload: { learnerId, tutorSlug } });
      assert.equal(res.statusCode, 200);
      return res.json() as { claimable: number; readyTotal: number; readyLessons: number; objectiveId: string | null; probe: string };
    };
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const insert = (rows: unknown[]) => withTenantContext(db as any, tenantId, (tx: any) => tx.insert(lessonReserveItems).values(rows));

    assert.deepEqual(await depth(), { claimable: 0, readyTotal: 0, readyLessons: 0, objectiveId: current.cell.skillCode, mismatch: {}, probe: "reserve_depth" });
    const probe = probes.at(-1)!;
    assert.equal(probe.headers["x-internal-service"], "learning-svc:lesson-reserve-filler");
    assert.equal(probe.headers["x-tenant-id"], tenantId);
    assert.deepEqual(probe.body, { learnerId, tutorSlug: "nova", mode: "lesson", reserveFill: true, reserveShare: "depth" });

    // The 2026-12-11 shape: the next objective is stocked, the current one is not.
    await insert([await reserveRowFor(cells.next), await reserveRowFor(cells.next)]);
    let read = await depth();
    assert.deepEqual([read.claimable, read.readyTotal, read.readyLessons], [0, 2, 0], "two next-objective rows are not servable");

    await insert([await reserveRowFor(cells.current, { promptVersion: "lesson-shell/stale" })]);
    read = await depth();
    assert.deepEqual([read.claimable, read.readyTotal], [0, 3], "a stale prompt version is not claimable");

    await insert([
      await reserveRowFor(cells.current),
      await reserveRowFor(cells.current),
      await reserveRowFor(cells.current, { state: "claimed" }),
      await reserveRowFor(cells.current, { state: "invalidated" }),
      await reserveRowFor(cells.current, { tutorSlug: "sage" }),
      await reserveRowFor(cells.current, { format: "lesson_studio_v1" }),
    ]);
    read = await depth();
    assert.deepEqual([read.claimable, read.readyTotal, read.readyLessons], [2, 5, 2], "two current-objective rows are servable");
    assert.equal((await depth("sage")).readyTotal, 1);

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const after = (await withTenantContext(db as any, tenantId, (tx: any) =>
      tx.select().from(lessonReserveItems).where(eq(lessonReserveItems.learnerId, learnerId)),
    )) as Array<{ state: string }>;
    assert.equal(after.length, 9, "the read writes nothing");
    assert.equal(after.filter((r) => r.state === "ready").length, 7, "and invalidates nothing");

    assert.equal((await app.inject({ method: "POST", url, headers: AUTH, payload: { tutorSlug: "nova" } })).statusCode, 400);
    assert.equal((await app.inject({ method: "POST", url, headers: AUTH, payload: { learnerId, tutorSlug: "No Va" } })).statusCode, 400);
    const unknown = await app.inject({ method: "POST", url, headers: AUTH, payload: { learnerId: "11111111-1111-1111-1111-111111111111", tutorSlug: "nova" } });
    assert.equal(unknown.statusCode, 422);
  } finally {
    await closeAll(app, db);
  }
});

test("lesson-reserve-depth: a prepare that cannot answer the depth probe reads 0 claimable, never the store's depth", { skip: SKIP }, async () => {
  const { lessonReserveItems, withTenantContext } = await import("@aivo/db");
  const url = "/api/__test__/lesson-reserve-depth";
  for (const prepareStub of [
    // Today's prepare: the depth share is not a fill share it accepts.
    (async (_request, reply) => reply.code(400).send({ error: "invalid_reserve_fill_request", code: "invalid_reserve_fill_request" })) as PrepareStub,
    undefined,
  ]) {
    const { app, db } = await makeApp(ENABLED, { prepareStub });
    try {
      const { tenantId, learnerId } = await seedLearner(db);
      const cells = await reserveCells(tenantId, learnerId);
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      await withTenantContext(db as any, tenantId, async (tx: any) =>
        tx.insert(lessonReserveItems).values([await reserveRowFor(cells.current), await reserveRowFor(cells.current)]),
      );
      const res = await app.inject({ method: "POST", url, headers: AUTH, payload: { learnerId, tutorSlug: "nova" } });
      assert.equal(res.statusCode, 200);
      const read = res.json() as { claimable: number; readyTotal: number; readyLessons: number; probe: string };
      assert.deepEqual([read.claimable, read.readyTotal, read.readyLessons], [0, 2, 0]);
      assert.equal(read.probe, prepareStub ? "invalid_reserve_fill_request" : "http_404");
    } finally {
      await closeAll(app, db);
    }
  }
});

test("lesson-reserve-depth: rejectionsSince returns the tenant's recent rejected verdicts, bounded, for E2E fixture learners only", { skip: SKIP }, async () => {
  const { learners, redteamReviewVerdicts } = await import("@aivo/db");
  const { eq } = await import("drizzle-orm");
  const prepareStub: PrepareStub = async (_request, reply) => reply.send({ status: "reserve_depth", objectiveId: "ccss-math.4.MD.B.4", claimable: 0 });
  const { app, db } = await makeApp(ENABLED, { prepareStub });
  const url = "/api/__test__/lesson-reserve-depth";
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const d = db as any;
  try {
    const { tenantId, learnerId } = await seedLearner(db);
    const other = await seedLearner(db);
    const since = new Date(Date.now() - 60_000).toISOString();
    const verdict = (verdictId: string, outcome: string, extra: Record<string, unknown> = {}) => ({
      verdictId,
      outcome,
      failureReasons: ["unkeyed_order_solution", "bad code with spaces"],
      evidence: [
        { stage: "independent_solve", code: "unkeyed_order_solution", quote: "Step 2 order mismatch:\n expected [1/8 -> 1/4]" },
        { stage: "rubric", code: "bad code with spaces", quote: "dropped" },
        { stage: "rubric", code: "objective_teaching_quality", quote: "x".repeat(500) },
        { stage: "rubric", code: "paraphrased_disclosure", quote: "   " },
        { stage: "rubric", code: "age_register", quote: "third" },
        { stage: "rubric", code: "age_register", quote: "fourth is cut" },
      ],
      ...extra,
    });
    const row = (tenant: string, digest: string, verdictId: string, outcome: string, createdAt: Date) => ({
      tenantId: tenant,
      lessonDigest: digest.padEnd(64, "0"),
      verdictId,
      outcome,
      reviewerModelId: "reviewer",
      reviewerModelFamily: "rf",
      generatorModelFamily: "gf",
      verdict: verdict(verdictId, outcome),
      createdAt,
    });
    await d.insert(redteamReviewVerdicts).values([
      row(tenantId, "a1", "rtv_new", "rejected", new Date()),
      row(tenantId, "a2", "rtv_older", "rejected", new Date(Date.now() - 30_000)),
      row(tenantId, "a3", "rtv_passed", "passed", new Date()),
      row(tenantId, "a4", "rtv_before_since", "rejected", new Date(Date.now() - 10 * 60_000)),
      row(other.tenantId, "a5", "rtv_other_tenant", "rejected", new Date()),
    ]);
    const read = async (payload: Record<string, unknown>) => {
      const res = await app.inject({ method: "POST", url, headers: AUTH, payload: { learnerId, tutorSlug: "nova", ...payload } });
      return { status: res.statusCode, body: res.json() as Record<string, unknown> };
    };

    const plain = await read({});
    assert.equal(plain.status, 200);
    assert.equal("recentRejections" in plain.body, false, "no rejectionsSince, no field: the old answer is unchanged");

    // "Fixture Learner" is not in the E2E namespace: the field is present and empty.
    const notFixture = await read({ rejectionsSince: since });
    assert.equal(notFixture.status, 200);
    assert.deepEqual(notFixture.body.recentRejections, []);

    await d.update(learners).set({ name: "Alpha E2E" }).where(eq(learners.id, learnerId));
    const fixture = await read({ rejectionsSince: since });
    assert.equal(fixture.status, 200);
    const rejections = fixture.body.recentRejections as Array<{ verdictId: string; failureReasons: string[]; details: Array<{ dimension: string; quote: string }> }>;
    assert.deepEqual(rejections.map((r) => r.verdictId), ["rtv_new", "rtv_older"], "this tenant's rejections since the time, newest first");
    assert.deepEqual(rejections[0].failureReasons, ["unkeyed_order_solution"], "codes outside the safe shape are dropped");
    assert.deepEqual(
      rejections[0].details.map((x) => x.dimension),
      ["unkeyed_order_solution", "objective_teaching_quality", "age_register"],
      "at most three quotes, unsafe codes and empty quotes skipped",
    );
    assert.equal(rejections[0].details[0].quote, "Step 2 order mismatch:  expected [1/8 -> 1/4]", "a control character becomes a space");
    assert.equal(rejections[0].details[1].quote.length, 200, "quotes are cut at 200 characters");

    for (const rejectionsSince of ["not a time", new Date(Date.now() - 4 * 60 * 60_000).toISOString(), 12]) {
      assert.equal((await read({ rejectionsSince })).status, 400, `rejectionsSince ${String(rejectionsSince)} is refused`);
    }
    const unauth = await app.inject({ method: "POST", url, payload: { learnerId, tutorSlug: "nova", rejectionsSince: since } });
    assert.equal(unauth.statusCode, 404, "the fixture guard still answers first");
  } finally {
    await closeAll(app, db);
  }
});

test("registration: FIXTURE_AUTH_TOKEN unset → nothing registered, exactly one warn", { skip: SKIP }, async () => {
  // No auth hook here so a 404 proves "route absent", not "hook rejected".
  const { app, db, warns } = await makeApp(
    { LEARNING_TEST_MODE: "1", FIXTURE_AUTH_TOKEN: undefined },
    { withAuthHook: false },
  );
  try {
    const res = await app.inject({ method: "GET", url: "/api/__test__/health" });
    assert.equal(res.statusCode, 404, "health route not registered");
    const post = await app.inject({
      method: "POST",
      url: "/api/__test__/lesson-session",
      payload: { learnerId: "11111111-1111-1111-1111-111111111111" },
    });
    assert.equal(post.statusCode, 404, "lesson-session route not registered");

    assert.equal(warns.length, 1, "exactly one warning logged");
    assert.match(warns[0], /FIXTURE_AUTH_TOKEN is unset/);
  } finally {
    setEnv({ FIXTURE_AUTH_TOKEN: TOKEN }); // restore for any following test
    await closeAll(app, db);
  }
});

test("registration: LEARNING_TEST_MODE off → nothing registered, no warn", { skip: SKIP }, async () => {
  const { app, db, warns } = await makeApp(
    { LEARNING_TEST_MODE: undefined, FIXTURE_AUTH_TOKEN: TOKEN },
    { withAuthHook: false },
  );
  try {
    const res = await app.inject({ method: "GET", url: "/api/__test__/health" });
    assert.equal(res.statusCode, 404);
    assert.equal(warns.length, 0);
  } finally {
    setEnv({ LEARNING_TEST_MODE: "1" });
    await closeAll(app, db);
  }
});

/** Seed one entry_check_sessions row (+optional attempts/evidence) for a learner+domain. */
async function seedEntryCheck(
  db: unknown,
  o: { tenantId: string; learnerId: string; domain: string; status: string; createdByUserId: string; withRows?: boolean },
): Promise<string> {
  const { entryCheckAttempts, entryCheckEvidence, entryCheckSessions } = await import("@aivo/db");
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const d = db as any;
  const [s] = await d
    .insert(entryCheckSessions)
    .values({
      tenantId: o.tenantId,
      learnerId: o.learnerId,
      domain: o.domain,
      policyVersion: "test-v1",
      constructs: ["rhythm"],
      status: o.status,
      bound: 3,
      createdByUserId: o.createdByUserId,
      ...(o.status === "completed" || o.status === "skipped" ? { completedAt: new Date() } : {}),
    })
    .returning();
  if (o.withRows) {
    await d.insert(entryCheckAttempts).values({
      sessionId: s.id,
      attemptKey: "att-1",
      opportunityIndex: 1,
      constructId: "rhythm",
      taskId: "task-1",
      modality: "auditory",
      result: "valid",
      scoreCorrect: true,
    });
    await d.insert(entryCheckEvidence).values({
      sessionId: s.id,
      tenantId: o.tenantId,
      learnerId: o.learnerId,
      domain: o.domain,
      constructId: "rhythm",
      evidenceClass: "provisional",
      validCount: 1,
      correctCount: 1,
      policyVersion: "test-v1",
    });
  }
  return s.id as string;
}

test("entry-check-reset: 404 without/with a wrong x-fixture-auth (never leaks existence)", { skip: SKIP }, async () => {
  const { app, db } = await makeApp(ENABLED);
  try {
    for (const headers of [undefined, { "x-fixture-auth": "nope" }]) {
      const res = await app.inject({
        method: "POST",
        url: "/api/__test__/entry-check-reset",
        headers,
        payload: { learnerId: "11111111-1111-1111-1111-111111111111", domain: "music" },
      });
      assert.equal(res.statusCode, 404);
      assert.deepEqual(res.json(), { error: "Not found" });
    }
  } finally {
    await closeAll(app, db);
  }
});

test("entry-check-reset: 400 on missing/malformed fields; 404 on unknown learner or tenant mismatch", { skip: SKIP }, async () => {
  const { app, db } = await makeApp(ENABLED);
  try {
    const { tenantId, learnerId } = await seedLearner(db);
    const post = (payload: Record<string, unknown>) =>
      app.inject({ method: "POST", url: "/api/__test__/entry-check-reset", headers: AUTH, payload });

    assert.equal((await post({ learnerId })).statusCode, 400, "missing domain");
    assert.equal((await post({ domain: "music" })).statusCode, 400, "missing learnerId");
    assert.equal((await post({ learnerId: "not-a-uuid", domain: "music" })).statusCode, 400, "malformed learnerId");
    assert.equal((await post({ learnerId, domain: "" })).statusCode, 400, "empty domain");

    assert.equal(
      (await post({ learnerId: "11111111-1111-1111-1111-111111111111", domain: "music" })).statusCode,
      404,
      "unknown learner",
    );
    assert.equal(
      (await post({ learnerId, domain: "music", tenantId: "11111111-1111-1111-1111-111111111111" })).statusCode,
      404,
      "tenant mismatch never confirms the learner exists",
    );
    assert.equal(tenantId.length > 0, true);
  } finally {
    await closeAll(app, db);
  }
});

test("entry-check-reset: deletes only the target learner+domain and converges the offer fresh", { skip: SKIP }, async () => {
  const { app, db } = await makeApp(ENABLED, { withEntryCheckRoutes: true });
  const { entryCheckAttempts, entryCheckEvidence, entryCheckSessions } = await import("@aivo/db");
  const { eq, inArray } = await import("drizzle-orm");
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const d = db as any;
  try {
    const { tenantId, learnerId, parentUserId } = await seedLearner(db);
    const other = await seedLearner(db);

    const targetMusic = await seedEntryCheck(d, {
      tenantId, learnerId, domain: "music", status: "completed", createdByUserId: parentUserId, withRows: true,
    });
    const sameLearnerOther = await seedEntryCheck(d, {
      tenantId, learnerId, domain: "reading", status: "active", createdByUserId: parentUserId, withRows: true,
    });
    const otherMusic = await seedEntryCheck(d, {
      tenantId: other.tenantId, learnerId: other.learnerId, domain: "music", status: "completed",
      createdByUserId: other.parentUserId, withRows: true,
    });

    const res = await app.inject({
      method: "POST",
      url: "/api/__test__/entry-check-reset",
      headers: AUTH,
      payload: { learnerId, domain: "music" },
    });
    assert.equal(res.statusCode, 200);
    assert.equal((res.json() as { deletedSessions: number }).deletedSessions, 1);

    // Target session + its attempts and evidence are gone.
    const gone = await d.select().from(entryCheckSessions).where(eq(entryCheckSessions.id, targetMusic));
    assert.equal(gone.length, 0);
    assert.equal((await d.select().from(entryCheckAttempts).where(eq(entryCheckAttempts.sessionId, targetMusic))).length, 0);
    assert.equal((await d.select().from(entryCheckEvidence).where(eq(entryCheckEvidence.sessionId, targetMusic))).length, 0);

    // Survivors: same learner's other-domain session and the other learner's music session, rows intact.
    const survivors = await d
      .select({ id: entryCheckSessions.id })
      .from(entryCheckSessions)
      .where(inArray(entryCheckSessions.id, [sameLearnerOther, otherMusic]));
    assert.deepEqual(survivors.map((r: { id: string }) => r.id).sort(), [sameLearnerOther, otherMusic].sort());
    assert.equal((await d.select().from(entryCheckAttempts).where(eq(entryCheckAttempts.sessionId, sameLearnerOther))).length, 1);
    assert.equal((await d.select().from(entryCheckEvidence).where(eq(entryCheckEvidence.sessionId, otherMusic))).length, 1);

    // Idempotent: a second call deletes nothing.
    const again = await app.inject({
      method: "POST",
      url: "/api/__test__/entry-check-reset",
      headers: AUTH,
      payload: { learnerId, domain: "music" },
    });
    assert.equal((again.json() as { deletedSessions: number }).deletedSessions, 0);

    // The real offer route now mints a FRESH offered session (201) — exactly
    // the state the entry-check flow needs at lane start. A real parent JWT
    // (same in-process keypair verifyJWT resolves) carries the tenant check.
    const { signJWT } = await import("@aivo/security");
    const token = await signJWT({ sub: parentUserId, tenantId, role: "PARENT" });
    const offer = await app.inject({
      method: "POST",
      url: `/api/learning/learners/${learnerId}/entry-check`,
      headers: { authorization: `Bearer ${token}` },
      payload: { domain: "music" },
    });
    assert.equal(offer.statusCode, 201, offer.payload);
    assert.equal((offer.json() as { session: { status: string } }).session.status, "offered");
  } finally {
    await closeAll(app, db);
  }
});
