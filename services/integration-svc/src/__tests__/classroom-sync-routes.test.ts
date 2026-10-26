/**
 * Classroom Sync HTTP surface — flag gating, auth precedence, provider
 * catalog truth, and the Pub/Sub push endpoint's fail-closed paths.
 *
 * No database is wired (db: null): every assertion here exercises paths that
 * answer BEFORE any db access (catalog, 409 feature gate, 401/403 auth).
 *
 * Precedence note (asserted below): the classroomSync feature gate runs as a
 * Fastify preHandler, so a disabled flag answers 409 feature_disabled BEFORE
 * authentication is even attempted — an unauthenticated caller sees 409, not
 * 401, while the flag is off. With the flag on, auth runs and 401/403 apply.
 */
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import type { FastifyInstance } from "fastify";
import { signJWT } from "@aivo/security";
import { buildApp } from "../server.js";
import { InMemorySyncQueue } from "../queue/retry.js";

const ENV_KEYS = [
  "AIVO_FEATURE_CLASSROOM_SYNC",
  "AIVO_FEATURE_CLASSROOM_SYNC_NOTIFICATIONS",
  "GC_PUBSUB_PUSH_AUDIENCE",
  "GC_PUBSUB_PUSH_SERVICE_ACCOUNT",
] as const;
const savedEnv: Record<string, string | undefined> = {};

let app: FastifyInstance;
let teacherToken: string;
let learnerToken: string;
let therapistToken: string;

beforeAll(async () => {
  for (const key of ENV_KEYS) {
    savedEnv[key] = process.env[key];
    delete process.env[key];
  }
  app = await buildApp({ skipAuth: true, db: null, queue: new InMemorySyncQueue() });
  await app.ready();
  teacherToken = await signJWT({ sub: "teacher-1", role: "TEACHER", tenantId: "tenant-a" });
  learnerToken = await signJWT({ sub: "learner-user-1", role: "LEARNER", tenantId: "tenant-a" });
  therapistToken = await signJWT({ sub: "therapist-1", role: "THERAPIST", tenantId: "tenant-a" });
});

afterEach(() => {
  // Tests toggle flags; restore the pristine (unset) state between tests.
  for (const key of ENV_KEYS) delete process.env[key];
});

afterAll(async () => {
  await app.close();
  for (const key of ENV_KEYS) {
    if (savedEnv[key] === undefined) delete process.env[key];
    else process.env[key] = savedEnv[key];
  }
});

describe("GET /api/classroom-sync/providers — catalog truth", () => {
  it("returns all three providers with truthful capability arrays", async () => {
    const res = await app.inject({ method: "GET", url: "/api/classroom-sync/providers" });
    expect(res.statusCode).toBe(200);
    const { providers } = res.json();
    expect(providers.map((p: any) => p.id).sort()).toEqual(["canvas_lms", "google_classroom", "schoology"]);
    for (const provider of providers) {
      expect(provider.instructional).toBe(true);
      // 10 since IX03 added CALENDAR_READ (Canvas + Schoology implement it).
      expect(provider.capabilities.length).toBe(10);
      const byCap = new Map(provider.capabilities.map((c: any) => [c.capability, c]));
      // The "no fake capability claims" regression: write-back is never
      // presented as anything but NOT_SUPPORTED.
      expect((byCap.get("SUBMISSION_WRITE") as any).status).toBe("NOT_SUPPORTED");
      expect((byCap.get("GRADE_WRITEBACK") as any).status).toBe("NOT_SUPPORTED");
      // Catalog (unconnected) view never claims ACTIVE for anything.
      for (const cap of provider.capabilities) {
        expect(["NOT_GRANTED", "NOT_SUPPORTED"]).toContain(cap.status);
      }
      // Every provider honestly implements the core reads.
      expect((byCap.get("COURSE_DISCOVERY") as any).status).toBe("NOT_GRANTED");
      expect((byCap.get("CLASSWORK_READ") as any).status).toBe("NOT_GRANTED");
    }
    // Provider-specific honesty: neither schoology nor canvas implements
    // change notifications; schoology's topic sync (course folders) and
    // submission read (revision mirror) ARE implemented, so an unconnected
    // catalog reports them NOT_GRANTED — supported, awaiting a grant.
    const schoology = providers.find((p: any) => p.id === "schoology");
    const schoologyCaps = new Map(schoology.capabilities.map((c: any) => [c.capability, c.status]));
    expect(schoologyCaps.get("CHANGE_NOTIFICATIONS")).toBe("NOT_SUPPORTED");
    expect(schoologyCaps.get("SUBMISSION_READ")).toBe("NOT_GRANTED");
    expect(schoologyCaps.get("TOPIC_SYNC")).toBe("NOT_GRANTED");
    const canvas = providers.find((p: any) => p.id === "canvas_lms");
    const canvasCaps = new Map(canvas.capabilities.map((c: any) => [c.capability, c.status]));
    expect(canvasCaps.get("CHANGE_NOTIFICATIONS")).toBe("NOT_SUPPORTED");
    expect(canvasCaps.get("SUBMISSION_READ")).toBe("NOT_GRANTED");
  });
});

describe("feature flag OFF — 409 feature_disabled precedes auth", () => {
  const gatedRoutes = [
    { method: "GET" as const, url: "/api/classroom-sync/connections/conn-1/capabilities", surface: "admin read" },
    { method: "POST" as const, url: "/api/classroom-sync/connections/conn-1/discover", surface: "admin write" },
    { method: "GET" as const, url: "/api/classroom-sync/teacher/courses", surface: "teacher" },
    { method: "GET" as const, url: "/api/classroom-sync/learner/learner-1/classwork", surface: "learner" },
    { method: "GET" as const, url: "/api/classroom-sync/parent/learners/learner-1/classwork", surface: "parent" },
  ];

  for (const route of gatedRoutes) {
    it(`${route.surface}: ${route.method} ${route.url} → 409 with NO auth header (gate runs before auth)`, async () => {
      const res = await app.inject({ method: route.method, url: route.url });
      expect(res.statusCode).toBe(409);
      expect(res.json()).toMatchObject({ error: "feature_disabled", feature: "classroomSync" });
    });
  }

  it("answers 409 even with a valid token (flag beats a legitimate caller)", async () => {
    const res = await app.inject({
      method: "GET",
      url: "/api/classroom-sync/teacher/courses",
      headers: { authorization: `Bearer ${teacherToken}` },
    });
    expect(res.statusCode).toBe(409);
  });
});

describe("feature flag ON — authentication and role guards", () => {
  it("401 without a bearer token on admin, teacher, and learner routes", async () => {
    process.env.AIVO_FEATURE_CLASSROOM_SYNC = "true";
    for (const url of [
      "/api/classroom-sync/connections/conn-1/capabilities",
      "/api/classroom-sync/teacher/courses",
      "/api/classroom-sync/learner/learner-1/classwork",
    ]) {
      const res = await app.inject({ method: "GET", url });
      expect(res.statusCode, url).toBe(401);
    }
  });

  it("401 with a garbage bearer token", async () => {
    process.env.AIVO_FEATURE_CLASSROOM_SYNC = "true";
    const res = await app.inject({
      method: "GET",
      url: "/api/classroom-sync/teacher/courses",
      headers: { authorization: "Bearer not-a-real-jwt" },
    });
    expect(res.statusCode).toBe(401);
    expect(res.json().error).toBe("Invalid token");
  });

  it("403 for a TEACHER on an admin-only route", async () => {
    process.env.AIVO_FEATURE_CLASSROOM_SYNC = "true";
    const res = await app.inject({
      method: "POST",
      url: "/api/classroom-sync/connections/conn-1/discover",
      headers: { authorization: `Bearer ${teacherToken}` },
    });
    expect(res.statusCode).toBe(403);
    expect(res.json().error).toBe("Insufficient role");
  });

  it("403 for a LEARNER on the teacher review surface", async () => {
    process.env.AIVO_FEATURE_CLASSROOM_SYNC = "true";
    const res = await app.inject({
      method: "GET",
      url: "/api/classroom-sync/teacher/courses",
      headers: { authorization: `Bearer ${learnerToken}` },
    });
    expect(res.statusCode).toBe(403);
  });

  it("403 for a role outside the learner-read set on the learner feed", async () => {
    process.env.AIVO_FEATURE_CLASSROOM_SYNC = "true";
    const res = await app.inject({
      method: "GET",
      url: "/api/classroom-sync/learner/learner-1/classwork",
      headers: { authorization: `Bearer ${therapistToken}` },
    });
    expect(res.statusCode).toBe(403);
  });
});

describe("POST /api/classroom-sync/notifications/google — Pub/Sub push leg", () => {
  const url = "/api/classroom-sync/notifications/google";

  it("204 empty ack while the feature flags are off (never an error to Google, no success claim)", async () => {
    const res = await app.inject({ method: "POST", url, payload: { message: { messageId: "m1" } } });
    expect(res.statusCode).toBe(204);
    // Empty body by design: an ack that claims nothing (no success literal).
    expect(res.body).toBe("");
  });

  it("204 empty ack when classroomSync is on but the notifications sub-flag is off", async () => {
    process.env.AIVO_FEATURE_CLASSROOM_SYNC = "true";
    const res = await app.inject({ method: "POST", url, payload: { message: { messageId: "m1" } } });
    expect(res.statusCode).toBe(204);
    // Empty body by design: an ack that claims nothing (no success literal).
    expect(res.body).toBe("");
  });

  it("503 when enabled but GC_PUBSUB_PUSH_AUDIENCE is unconfigured (fail closed, no fake success)", async () => {
    process.env.AIVO_FEATURE_CLASSROOM_SYNC = "true";
    process.env.AIVO_FEATURE_CLASSROOM_SYNC_NOTIFICATIONS = "true";
    const res = await app.inject({ method: "POST", url, payload: { message: { messageId: "m1" } } });
    expect(res.statusCode).toBe(503);
    expect(res.json().error).toContain("GC_PUBSUB_PUSH_AUDIENCE");
  });

  it("401 when configured but the push carries no bearer token", async () => {
    process.env.AIVO_FEATURE_CLASSROOM_SYNC = "true";
    process.env.AIVO_FEATURE_CLASSROOM_SYNC_NOTIFICATIONS = "true";
    process.env.GC_PUBSUB_PUSH_AUDIENCE = "https://svc.example/api/classroom-sync/notifications/google";
    const res = await app.inject({ method: "POST", url, payload: { message: { messageId: "m1" } } });
    expect(res.statusCode).toBe(401);
    expect(res.json().error).toBe("missing push token");
  });

  it("401 when the bearer is not even a well-formed JWT (rejected before any JWKS fetch)", async () => {
    process.env.AIVO_FEATURE_CLASSROOM_SYNC = "true";
    process.env.AIVO_FEATURE_CLASSROOM_SYNC_NOTIFICATIONS = "true";
    process.env.GC_PUBSUB_PUSH_AUDIENCE = "https://svc.example/api/classroom-sync/notifications/google";
    const res = await app.inject({
      method: "POST",
      url,
      headers: { authorization: "Bearer definitely-not-a-jwt" },
      payload: { message: { messageId: "m1" } },
    });
    expect(res.statusCode).toBe(401);
    expect(res.json().error).toBe("invalid push token");
  });
});
