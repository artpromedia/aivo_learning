/**
 * IX04 — HTTP edges that need no database:
 *   - POST /internal/lms/events: service-token auth (401 / production 503),
 *     x-tenant-id ⇔ body tenant (400), validation (400), forbidden fields
 *     (422, nothing recorded), no database (503);
 *   - POST /api/lms/assignments: 409 feature_disabled while classroomSync or
 *     classroomSyncSubmissions is off;
 *   - connector catalog capability truth: assignment_create / grade_passback
 *     are advertised only while both classroom-sync write flags are on.
 */
import { afterEach, beforeAll, describe, expect, it } from "vitest";
import Fastify from "fastify";
import { initKeys, signJWT } from "@aivo/security";
import { registerLmsEventRoutes } from "../routes/lms-events.js";
import { registerLmsAssignmentRoutes } from "../routes/lms-assignments.js";
import { registerConnectorRoutes } from "../routes/connectors.js";

const TENANT = "11111111-1111-4111-8111-111111111111";
const LEARNER = "22222222-2222-4222-8222-222222222222";
const TOKEN = "lms-routes-test-token";

function event(overrides: Record<string, unknown> = {}) {
  return {
    schema: "aivo.lms-activity-event/1",
    eventType: "learning.lesson_completed",
    sourceEventId: "s-1",
    tenantId: TENANT,
    learnerId: LEARNER,
    occurredAt: "2026-10-25T12:00:00.000Z",
    activity: { tutorSlug: "fractions" },
    completion: "completed",
    masteryScore: 0.5,
    ...overrides,
  };
}

const saved = { ...process.env };
afterEach(() => {
  for (const k of [
    "INTERNAL_SERVICE_TOKEN",
    "INTERNAL_SERVICE_KEY",
    "NODE_ENV",
    "AIVO_FEATURE_CLASSROOM_SYNC",
    "AIVO_FEATURE_CLASSROOM_SYNC_SUBMISSIONS",
  ]) {
    if (saved[k] === undefined) delete process.env[k];
    else process.env[k] = saved[k];
  }
});

async function eventsApp(db: any = null) {
  const app = Fastify({ logger: false });
  registerLmsEventRoutes(app, db);
  await app.ready();
  return app;
}

describe("POST /internal/lms/events — edges", () => {
  it("401 without / with a wrong service token", async () => {
    process.env.INTERNAL_SERVICE_TOKEN = TOKEN;
    const app = await eventsApp();
    const none = await app.inject({ method: "POST", url: "/internal/lms/events", headers: { "x-tenant-id": TENANT }, payload: event() });
    expect(none.statusCode).toBe(401);
    expect(none.json()).toEqual({ error: "service_token_required" });
    const wrong = await app.inject({ method: "POST", url: "/internal/lms/events", headers: { "x-service-token": "nope", "x-tenant-id": TENANT }, payload: event() });
    expect(wrong.statusCode).toBe(401);
    await app.close();
  });

  it("production without any configured token fails closed with 503", async () => {
    delete process.env.INTERNAL_SERVICE_TOKEN;
    delete process.env.INTERNAL_SERVICE_KEY;
    process.env.NODE_ENV = "production";
    const app = await eventsApp();
    const res = await app.inject({ method: "POST", url: "/internal/lms/events", headers: { "x-service-token": "aivo-internal-dev-token", "x-tenant-id": TENANT }, payload: event() });
    expect(res.statusCode).toBe(503);
    expect(res.json()).toEqual({ error: "internal_auth_unconfigured" });
    await app.close();
  });

  it("400 tenant_mismatch when x-tenant-id is absent or differs from the body", async () => {
    process.env.INTERNAL_SERVICE_TOKEN = TOKEN;
    const app = await eventsApp();
    for (const headers of [{ "x-service-token": TOKEN }, { "x-service-token": TOKEN, "x-tenant-id": "33333333-3333-4333-8333-333333333333" }]) {
      const res = await app.inject({ method: "POST", url: "/internal/lms/events", headers, payload: event() });
      expect(res.statusCode).toBe(400);
      expect(res.json()).toEqual({ error: "tenant_mismatch" });
    }
    await app.close();
  });

  it("400 invalid_event and 422 forbidden_field before any database work", async () => {
    process.env.INTERNAL_SERVICE_TOKEN = TOKEN;
    let touched = 0;
    const trapDb = new Proxy({}, { get: () => { touched += 1; throw new Error("db must not be touched"); } });
    const app = await eventsApp(trapDb);
    const headers = { "x-service-token": TOKEN, "x-tenant-id": TENANT };
    const bad = await app.inject({ method: "POST", url: "/internal/lms/events", headers, payload: event({ schema: "v0" }) });
    expect(bad.statusCode).toBe(400);
    expect(bad.json()).toEqual({ error: "invalid_event", field: "schema" });
    const forbidden = await app.inject({ method: "POST", url: "/internal/lms/events", headers, payload: event({ activity: { tutorSlug: "f", functioningLevel: "x" } }) });
    expect(forbidden.statusCode).toBe(422);
    expect(forbidden.json()).toEqual({ error: "forbidden_field", field: "activity.functioningLevel" });
    const hw = await app.inject({ method: "POST", url: "/internal/lms/events", headers, payload: event({ eventType: "homework.session.completed" }) });
    expect(hw.statusCode).toBe(400);
    expect(hw.json()).toEqual({ error: "invalid_event", field: "masteryScore" });
    expect(touched).toBe(0);
    await app.close();
  });

  it("503 database_unavailable for a valid event when no database is wired", async () => {
    process.env.INTERNAL_SERVICE_TOKEN = TOKEN;
    const app = await eventsApp(null);
    const res = await app.inject({ method: "POST", url: "/internal/lms/events", headers: { "x-service-token": TOKEN, "x-tenant-id": TENANT }, payload: event() });
    expect(res.statusCode).toBe(503);
    await app.close();
  });
});

describe("POST /api/lms/assignments — flag gate", () => {
  beforeAll(async () => {
    await initKeys();
  });

  it.each([
    [{ AIVO_FEATURE_CLASSROOM_SYNC: "false", AIVO_FEATURE_CLASSROOM_SYNC_SUBMISSIONS: "true" }, "classroomSync"],
    [{ AIVO_FEATURE_CLASSROOM_SYNC: "true", AIVO_FEATURE_CLASSROOM_SYNC_SUBMISSIONS: "false" }, "classroomSyncSubmissions"],
  ])("409 feature_disabled while %o", async (env, feature) => {
    Object.assign(process.env, env);
    const app = Fastify({ logger: false });
    registerLmsAssignmentRoutes(app, null);
    await app.ready();
    const token = await signJWT({ sub: "44444444-4444-4444-8444-444444444444", role: "TEACHER", tenantId: TENANT });
    const res = await app.inject({ method: "POST", url: "/api/lms/assignments", headers: { authorization: `Bearer ${token}` }, payload: {} });
    expect(res.statusCode).toBe(409);
    expect(res.json()).toMatchObject({ error: "feature_disabled", feature });
    await app.close();
  });
});

describe("connector catalog — capability truth", () => {
  async function catalog() {
    const app = Fastify({ logger: false });
    registerConnectorRoutes(app, undefined, null);
    await app.ready();
    const res = await app.inject({ method: "GET", url: "/api/integrations/connectors" });
    await app.close();
    return res.json().connectors as Array<{ id: string; features: string[] }>;
  }

  it("does not advertise assignment creation or grade passback while the write flags are off", async () => {
    process.env.AIVO_FEATURE_CLASSROOM_SYNC = "true";
    process.env.AIVO_FEATURE_CLASSROOM_SYNC_SUBMISSIONS = "false";
    for (const c of await catalog()) {
      expect(c.features).not.toContain("grade_passback");
      expect(c.features).not.toContain("assignment_create");
    }
  });

  it("advertises them for Google Classroom, Canvas and Schoology only, while both flags are on", async () => {
    process.env.AIVO_FEATURE_CLASSROOM_SYNC = "true";
    process.env.AIVO_FEATURE_CLASSROOM_SYNC_SUBMISSIONS = "true";
    const byId = new Map((await catalog()).map((c) => [c.id, c.features]));
    for (const id of ["google_classroom", "canvas_lms", "schoology"]) {
      expect(byId.get(id)).toEqual(expect.arrayContaining(["assignment_create", "grade_passback"]));
    }
    for (const id of ["clever", "classlink", "powerschool"]) {
      expect(byId.get(id)).not.toContain("grade_passback");
    }
  });
});
