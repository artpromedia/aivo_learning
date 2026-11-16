/**
 * The /api/__test__/homework-assignment fixture helper (routes/test-helpers.ts).
 *
 * Proves the E2E seam end to end:
 *   - a fixture POST inserts a READY homework_assignments row directly
 *     (bypassing OCR/ai-svc) that the real learner list read
 *     (GET /api/tutors/homework/learner/:learnerId — the route the E2E
 *     health gate polls) reports with status READY and problemCount >= 1;
 *   - replaceExisting converges: reruns keep exactly one E2E-FIXTURE row;
 *   - every request without the correct x-fixture-auth header answers 404;
 *   - with FIXTURE_AUTH_TOKEN unset nothing registers and exactly one warn
 *     is logged (never the token);
 *   - the global auth hook exempts /api/__test__/* only while the gated
 *     module is registered, so fixture calls are not 401'd for lacking a JWT.
 *
 * DB-backed cases are skipped when DATABASE_URL is unset (CI's
 * billing-integration job provides the migrated Postgres).
 */
import { test, after } from "node:test";
import assert from "node:assert/strict";
import Fastify, { type FastifyInstance } from "fastify";
import { dbSuiteSkip } from "./helpers/db-gate.js";

const SKIP = dbSuiteSkip(); // skips without a DB; FAILS without one under AIVO_REQUIRE_DB_CERTIFICATION=1

const FIXTURE_TOKEN = "tutor-e2e-fixture-token-for-tests";
process.env.TUTOR_TEST_MODE = "1";
process.env.FIXTURE_AUTH_TOKEN = FIXTURE_TOKEN;

const AUTH_HEADER = { "x-fixture-auth": FIXTURE_TOKEN };

/**
 * The registration warn goes to tutorRouteLog (tutor-svc builds Fastify with
 * logger: false, so app.log is a no-op in pods). Install the counter there
 * as well as on Fastify, so a line on either logger is counted.
 */
async function captureRouteLog(logger: any): Promise<() => void> {
  const { tutorRouteLog } = await import("../src/lib/route-log.js");
  const original = tutorRouteLog.logger;
  tutorRouteLog.logger = logger;
  return () => {
    tutorRouteLog.logger = original;
  };
}

/** Minimal pino-shaped logger that counts warn() calls. */
function makeWarnCounter(): { logger: any; warns: string[] } {
  const warns: string[] = [];
  const logger: any = {
    level: "warn",
    fatal() {},
    error() {},
    warn(msg: unknown) {
      warns.push(String(msg));
    },
    info() {},
    debug() {},
    trace() {},
    silent() {},
    child() {
      return logger;
    },
  };
  return { logger, warns };
}

let _shared: { app: FastifyInstance; db: any } | null = null;
let _teardown: (() => Promise<void>) | null = null;

async function bootstrap() {
  if (_shared) return _shared;
  const { provisionTestDatabase } = await import("@aivo/db");
  const { initKeys } = await import("@aivo/security");
  const { registerTestHelperRoutes } = await import("../src/routes/test-helpers.js");
  const { registerHomeworkRoutes } = await import("../src/routes/homework.js");
  await initKeys();
  const { db, teardown } = await provisionTestDatabase();
  const app = Fastify({ logger: false });
  registerTestHelperRoutes(app, db);
  registerHomeworkRoutes(app, db);
  await app.ready();
  _teardown = async () => {
    await app.close();
    await teardown();
  };
  _shared = { app, db };
  return _shared;
}

after(async () => {
  if (_teardown) await _teardown();
  _shared = null;
  _teardown = null;
});

async function seedLearner(db: any): Promise<{ tenantId: string; parentId: string; learnerId: string }> {
  const { tenants, users, learners } = await import("@aivo/db");
  const stamp = `${Date.now()}-${Math.random().toString(16).slice(2, 8)}`;
  const [t] = await db
    .insert(tenants)
    .values({ name: `hw-fixture-${stamp}`, type: "B2C_FAMILY" } as any)
    .returning();
  const [parent] = await db
    .insert(users)
    .values({
      tenantId: t.id,
      name: "Fixture Parent",
      role: "PARENT",
      email: `hw-fixture-p-${stamp}@test.local`,
    } as any)
    .returning();
  const [child] = await db
    .insert(users)
    .values({
      tenantId: t.id,
      name: "Fixture Learner",
      role: "LEARNER",
      email: `hw-fixture-l-${stamp}@test.local`,
    } as any)
    .returning();
  const [l] = await db
    .insert(learners)
    .values({ tenantId: t.id, userId: child.id, parentId: parent.id, name: "Fixture Learner" } as any)
    .returning();
  return { tenantId: t.id as string, parentId: parent.id as string, learnerId: l.id as string };
}

async function parentToken(parentId: string, tenantId: string): Promise<string> {
  const { signJWT } = await import("@aivo/security");
  return signJWT(
    { sub: parentId, tenantId, role: "PARENT", email: "hw-fixture@test.local" } as any,
    "10m",
  );
}

test(
  "fixture POST seeds a READY assignment the real learner list read reports (status READY, problemCount >= 1)",
  { skip: SKIP },
  async () => {
    const { app, db } = await bootstrap();
    const { tenantId, parentId, learnerId } = await seedLearner(db);

    const created = await app.inject({
      method: "POST",
      url: "/api/__test__/homework-assignment",
      headers: AUTH_HEADER,
      payload: { learnerId },
    });
    assert.equal(created.statusCode, 201, created.body);
    const body = created.json() as { assignmentId: string; status: string; problemCount: number };
    assert.equal(body.status, "READY");
    assert.ok(body.problemCount >= 1, "problemCount >= 1");
    assert.equal(body.problemCount, 3, "default fixture carries 3 deterministic problems");
    assert.ok(body.assignmentId, "assignmentId returned");

    // The exact read path the E2E health gate polls, driven with a real
    // parent JWT (same shape the BFF mints).
    const token = await parentToken(parentId, tenantId);
    const list = await app.inject({
      method: "GET",
      url: `/api/tutors/homework/learner/${learnerId}`,
      headers: { authorization: `Bearer ${token}` },
    });
    assert.equal(list.statusCode, 200, list.body);
    const { assignments } = list.json() as {
      assignments: Array<{ id: string; subject: string; status: string; problemCount: number }>;
    };
    const mine = assignments.find((a) => a.id === body.assignmentId);
    assert.ok(mine, "created assignment appears in the learner list read");
    assert.equal(mine!.status, "READY");
    assert.ok(mine!.problemCount >= 1, "list read derives problemCount from extractedProblems");
    assert.equal(mine!.problemCount, 3);
    assert.equal(mine!.subject, "math", "subject defaulted and lowercased like the live path");

    // Full-record read: provenance marker + live-path column shape.
    const detail = await app.inject({
      method: "GET",
      url: `/api/tutors/homework/${body.assignmentId}`,
      headers: { authorization: `Bearer ${token}` },
    });
    assert.equal(detail.statusCode, 200, detail.body);
    const record = detail.json() as any;
    assert.ok(
      String(record.extractedText).startsWith("E2E-FIXTURE:"),
      "extractedText carries the E2E-FIXTURE: provenance prefix",
    );
    assert.equal(record.originalFileType, "text/plain");
    assert.equal(record.homeworkMode, "STANDARD");
    assert.equal((record.adaptedProblems as unknown[]).length, 3);
  },
);

test("replaceExisting converges: rerun keeps exactly one E2E-FIXTURE assignment", { skip: SKIP }, async () => {
  const { app, db } = await bootstrap();
  const { and, eq, like } = await import("drizzle-orm");
  const { homeworkAssignments } = await import("@aivo/db");
  const { tenantId, parentId, learnerId } = await seedLearner(db);

  const first = await app.inject({
    method: "POST",
    url: "/api/__test__/homework-assignment",
    headers: AUTH_HEADER,
    payload: { learnerId, subject: "Science", problems: ["Why is the sky blue?"] },
  });
  assert.equal(first.statusCode, 201, first.body);
  const firstId = (first.json() as any).assignmentId as string;

  const second = await app.inject({
    method: "POST",
    url: "/api/__test__/homework-assignment",
    headers: AUTH_HEADER,
    payload: { learnerId },
  });
  assert.equal(second.statusCode, 201, second.body);
  const secondId = (second.json() as any).assignmentId as string;
  assert.notEqual(secondId, firstId, "rerun creates a fresh row");

  // Exactly one fixture row left for the learner — converged, not accumulated.
  const rows = await db
    .select({ id: homeworkAssignments.id })
    .from(homeworkAssignments)
    .where(
      and(
        eq(homeworkAssignments.learnerId, learnerId),
        like(homeworkAssignments.extractedText, "E2E-FIXTURE:%"),
      ),
    );
  assert.equal(rows.length, 1, "exactly one E2E-FIXTURE assignment after rerun");
  assert.equal(rows[0].id, secondId);

  // And the learner list read agrees.
  const token = await parentToken(parentId, tenantId);
  const list = await app.inject({
    method: "GET",
    url: `/api/tutors/homework/learner/${learnerId}`,
    headers: { authorization: `Bearer ${token}` },
  });
  assert.equal(list.statusCode, 200, list.body);
  const { assignments } = list.json() as { assignments: Array<{ id: string; status: string }> };
  assert.equal(assignments.length, 1, "list shows a single converged assignment");
  assert.equal(assignments[0].id, secondId);
  assert.equal(assignments[0].status, "READY");
});

test("every /api/__test__/* request without the correct x-fixture-auth header answers 404", async () => {
  const { registerTestHelperRoutes } = await import("../src/routes/test-helpers.js");
  const app = Fastify({ logger: false });
  // db is never touched before the auth guard, so a stub suffices here.
  registerTestHelperRoutes(app, {} as any);
  await app.ready();
  try {
    for (const headers of [
      {},
      { "x-fixture-auth": "wrong-token" },
      { "x-fixture-auth": "" },
      { "x-fixture-auth": `${FIXTURE_TOKEN}x` },
    ] as Array<Record<string, string>>) {
      const health = await app.inject({ method: "GET", url: "/api/__test__/health", headers });
      assert.equal(health.statusCode, 404, `health must 404 for headers ${JSON.stringify(headers)}`);
      assert.deepEqual(health.json(), { error: "Not found" });
      const post = await app.inject({
        method: "POST",
        url: "/api/__test__/homework-assignment",
        headers,
        payload: { learnerId: "00000000-0000-4000-8000-000000000000" },
      });
      assert.equal(post.statusCode, 404, "homework-assignment must 404 without valid header");
    }

    // With the correct header the request reaches the handler (validation runs).
    const ok = await app.inject({ method: "GET", url: "/api/__test__/health", headers: AUTH_HEADER });
    assert.equal(ok.statusCode, 200, ok.body);
    assert.deepEqual(ok.json(), { ok: true, mode: "test", service: "tutor-svc" });
    const badBody = await app.inject({
      method: "POST",
      url: "/api/__test__/homework-assignment",
      headers: AUTH_HEADER,
      payload: {},
    });
    assert.equal(badBody.statusCode, 400, "authorized but invalid body → 400, not 404");
  } finally {
    await app.close();
  }
});

test("FIXTURE_AUTH_TOKEN unset: nothing registers, exactly one warn, token never printed", async () => {
  const prev = process.env.FIXTURE_AUTH_TOKEN;
  delete process.env.FIXTURE_AUTH_TOKEN;
  try {
    const { registerTestHelperRoutes, testHelpersEnabled } = await import(
      "../src/routes/test-helpers.js"
    );
    assert.equal(testHelpersEnabled(), false, "gate reports disabled without the token");
    const { logger, warns } = makeWarnCounter();
    const restore = await captureRouteLog(logger);
    const app = Fastify({ loggerInstance: logger });
    registerTestHelperRoutes(app, {} as any);
    await app.ready();
    restore();
    assert.equal(warns.length, 1, "exactly one warn about the missing token");
    assert.match(warns[0], /FIXTURE_AUTH_TOKEN/);
    assert.ok(!warns[0].includes(FIXTURE_TOKEN), "warn never contains a token value");
    const res = await app.inject({
      method: "GET",
      url: "/api/__test__/health",
      headers: AUTH_HEADER,
    });
    assert.equal(res.statusCode, 404, "no /api/__test__/* route exists");
    await app.close();
  } finally {
    if (prev !== undefined) process.env.FIXTURE_AUTH_TOKEN = prev;
  }
});

test("TUTOR_TEST_MODE off: nothing registers and no warn is logged", async () => {
  const prev = process.env.TUTOR_TEST_MODE;
  delete process.env.TUTOR_TEST_MODE;
  try {
    const { registerTestHelperRoutes } = await import("../src/routes/test-helpers.js");
    const { logger, warns } = makeWarnCounter();
    const restore = await captureRouteLog(logger);
    const app = Fastify({ loggerInstance: logger });
    registerTestHelperRoutes(app, {} as any);
    await app.ready();
    restore();
    assert.equal(warns.length, 0, "silent no-op when test mode is off");
    const res = await app.inject({
      method: "GET",
      url: "/api/__test__/health",
      headers: AUTH_HEADER,
    });
    assert.equal(res.statusCode, 404);
    await app.close();
  } finally {
    if (prev !== undefined) process.env.TUTOR_TEST_MODE = prev;
  }
});

test("global auth hook exempts /api/__test__/* only for the fixture-auth guard, not into a JWT 401", async () => {
  const { registerAuthHook } = await import("../src/lib/tenant.js");
  const { registerTestHelperRoutes } = await import("../src/routes/test-helpers.js");
  const app = Fastify({ logger: false });
  registerAuthHook(app);
  registerTestHelperRoutes(app, {} as any);
  await app.ready();
  try {
    // No Bearer token at all: the hook lets the request through to the
    // handler, whose own x-fixture-auth check authorizes it.
    const ok = await app.inject({ method: "GET", url: "/api/__test__/health", headers: AUTH_HEADER });
    assert.equal(ok.statusCode, 200, ok.body);
    assert.deepEqual(ok.json(), { ok: true, mode: "test", service: "tutor-svc" });

    // Bad fixture header: the handler answers 404 (route "does not exist"),
    // not the hook's 401 — proving the exemption + in-handler guard order.
    const bad = await app.inject({
      method: "GET",
      url: "/api/__test__/health",
      headers: { "x-fixture-auth": "wrong" },
    });
    assert.equal(bad.statusCode, 404);
  } finally {
    await app.close();
  }
});
