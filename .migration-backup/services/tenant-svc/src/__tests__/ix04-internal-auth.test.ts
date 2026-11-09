/**
 * IX04 — tenant-svc's service-to-service surface under the REAL enterprise
 * auth hook (skipAuth: false), in both districtEnterpriseMode states.
 *
 *  - every /internal/roster/{kind}/{upsert,deactivate} and /internal/lms/*
 *    path is in skipPaths, so the ROUTE's own bearer guard answers (401
 *    "Service token required"), not the hook's user-auth 401;
 *  - a correct bearer reaches the handler (503 database_unavailable with
 *    db: null — never the in-memory roster stores);
 *  - INTERNAL_SERVICE_TOKEN unset → 503 fail-closed;
 *  - nothing else opened up: an unlisted /internal path and the consent API
 *    still need a user token;
 *  - the district kill switch never 409s the internal routes.
 * Hermetic (no DB).
 */
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type { FastifyInstance } from "fastify";
import { buildApp, SELF_AUTHENTICATING_PATHS } from "../server.js";
import { INTERNAL_ROSTER_PATHS, pickRosterAttributes } from "../routes/internal-roster.js";
import { INTERNAL_LMS_PATHS } from "../routes/internal-lms.js";

const FLAG = "AIVO_FEATURE_DISTRICT_ENTERPRISE_MODE";
const TOKEN = "ix04-tenant-internal-token";
const TENANT = "11111111-1111-4111-8111-111111111111";
const saved = { flag: process.env[FLAG], token: process.env.INTERNAL_SERVICE_TOKEN };
let app: FastifyInstance | null = null;

beforeEach(() => {
  process.env.INTERNAL_SERVICE_TOKEN = TOKEN;
});

afterEach(async () => {
  if (saved.flag === undefined) delete process.env[FLAG];
  else process.env[FLAG] = saved.flag;
  if (saved.token === undefined) delete process.env.INTERNAL_SERVICE_TOKEN;
  else process.env.INTERNAL_SERVICE_TOKEN = saved.token;
  if (app) await app.close();
  app = null;
});

async function boot(flag: "true" | "false"): Promise<FastifyInstance> {
  process.env[FLAG] = flag;
  app = await buildApp({ db: null });
  await app.ready();
  return app;
}

const INTERNAL = [...INTERNAL_ROSTER_PATHS, ...INTERNAL_LMS_PATHS];

describe("IX04 internal routes: path inventory", () => {
  it("serves every roster kind HttpRosterWriter sends to tenant-svc, both verbs", () => {
    for (const kind of ["orgs", "terms", "courses", "classes", "enrollments"]) {
      expect(INTERNAL_ROSTER_PATHS).toContain(`/internal/roster/${kind}/upsert`);
      expect(INTERNAL_ROSTER_PATHS).toContain(`/internal/roster/${kind}/deactivate`);
    }
    expect(INTERNAL_ROSTER_PATHS).toHaveLength(10);
    expect(INTERNAL_LMS_PATHS).toEqual(["/internal/lms/course-link", "/internal/lms/enroll"]);
    for (const p of INTERNAL) expect(SELF_AUTHENTICATING_PATHS).toContain(p);
    expect(SELF_AUTHENTICATING_PATHS).toContain("/api/internal/reports/tenants");
    expect(SELF_AUTHENTICATING_PATHS.some((p) => p.startsWith("/api/lms"))).toBe(false);
  });
});

for (const flag of ["true", "false"] as const) {
  describe(`IX04 internal routes under the enterprise auth hook (districtEnterpriseMode=${flag})`, () => {
    it("no / wrong bearer → the route guard's 401 (path is skipped by the hook, not open)", async () => {
      const a = await boot(flag);
      for (const url of INTERNAL) {
        const none = await a.inject({ method: "POST", url, payload: { tenantId: TENANT } });
        expect(none.statusCode, url).toBe(401);
        expect(none.json(), url).toEqual({ error: "Service token required" });
        const wrong = await a.inject({
          method: "POST",
          url,
          headers: { authorization: "Bearer not-the-token" },
          payload: { tenantId: TENANT },
        });
        expect(wrong.statusCode, url).toBe(401);
      }
    });

    it("correct bearer reaches the handler (503 database_unavailable without a db; never 404/409)", async () => {
      const a = await boot(flag);
      for (const url of INTERNAL) {
        const res = await a.inject({
          method: "POST",
          url,
          headers: { authorization: `Bearer ${TOKEN}`, "x-tenant-id": TENANT },
          payload: { tenantId: TENANT, provider: "oneroster", record: { sourcedId: "x" } },
        });
        expect(res.statusCode, url).toBe(503);
        expect(res.json(), url).toEqual({ error: "database_unavailable" });
      }
    });

    it("INTERNAL_SERVICE_TOKEN unset → 503 fail-closed", async () => {
      delete process.env.INTERNAL_SERVICE_TOKEN;
      const a = await boot(flag);
      for (const url of INTERNAL) {
        const res = await a.inject({
          method: "POST",
          url,
          headers: { authorization: "Bearer anything" },
          payload: { tenantId: TENANT },
        });
        expect(res.statusCode, url).toBe(503);
        expect(res.json(), url).toEqual({ error: "INTERNAL_SERVICE_TOKEN is not configured" });
      }
    });

    it("nothing else opened: unlisted /internal paths and the consent API still require a user", async () => {
      const a = await boot(flag);
      const users = await a.inject({
        method: "POST",
        url: "/internal/roster/users/upsert",
        headers: { authorization: `Bearer ${TOKEN}` },
        payload: { tenantId: TENANT },
      });
      // identity-svc owns users: here the hook rejects before any route.
      expect(users.statusCode).toBe(401);
      expect(users.json().error).not.toBe("Service token required");
      const consent = await a.inject({ method: "GET", url: "/api/lms/student-data-consent" });
      expect(consent.statusCode).toBe(401);
      expect(consent.json()).toEqual({ error: "Authentication required" });
    });
  });
}

describe("roster link attributes allowlist", () => {
  it("keeps only non-PII roster fields — never names, emails, demographics or free text", () => {
    const attrs = pickRosterAttributes({
      sourcedId: "c1",
      title: "Grade 3 Math",
      type: "scheduled",
      schoolSourcedId: "org-1",
      courseSourcedId: "course-1",
      termSourcedIds: ["t1", 7, "t2"],
      grades: ["03"],
      role: "student",
      name: "Lincoln Elementary",
      givenName: "Ada",
      familyName: "Lovelace",
      email: "ada@x.test",
      birthDate: "2015-01-01",
      sex: "F",
      identifiers: { state: "123" },
      notes: "free text",
      status: "active",
    });
    expect(attrs).toEqual({
      title: "Grade 3 Math",
      type: "scheduled",
      schoolSourcedId: "org-1",
      courseSourcedId: "course-1",
      termSourcedIds: ["t1", "t2"],
      grades: ["03"],
      role: "student",
    });
  });
});
