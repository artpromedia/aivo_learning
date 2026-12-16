import test from "node:test";
import assert from "node:assert/strict";
import Fastify from "fastify";
import { signJWT } from "@aivo/security";
import { registerPlatformRoutes } from "../src/routes/platform.js";
import { registerSchoolOverviewRoutes } from "../src/routes/school-overview.js";

async function tokenFor(role: string, extra: Record<string, unknown> = {}) {
  return signJWT({
    sub: "00000000-0000-0000-0000-000000000042",
    role,
    tenantId: "00000000-0000-0000-0000-000000000010",
    schoolId: "00000000-0000-0000-0000-000000000020",
    ...extra,
  } as any);
}

test("Note d: ai-costs returns previousCostWindow with windowStart and windowEnd", async () => {
  const { aiUsageLog, tenants } = await import("@aivo/db");
  const db = {
    select() {
      let fromTable: unknown;
      const q: any = {
        from(t: unknown) {
          fromTable = t;
          return q;
        },
        leftJoin() {
          return q;
        },
        innerJoin() {
          return q;
        },
        where() {
          return q;
        },
        groupBy() {
          return q;
        },
        orderBy() {
          return q;
        },
        limit() {
          return q;
        },
        then(resolve: (v: unknown) => unknown, reject?: (e: unknown) => unknown) {
          if (fromTable === tenants) return Promise.resolve([]).then(resolve, reject);
          if (fromTable === aiUsageLog) return Promise.resolve([]).then(resolve, reject);
          return Promise.resolve([]).then(resolve, reject);
        },
      };
      return q;
    },
  } as any;

  const app = Fastify({ logger: false });
  registerPlatformRoutes(app, db);
  await app.ready();
  try {
    const res = await app.inject({
      method: "GET",
      url: "/api/admin-svc/platform/ai-costs",
      headers: { authorization: `Bearer ${await tokenFor("PLATFORM_ADMIN")}` },
    });
    assert.equal(res.statusCode, 200, res.body);
    const body = res.json();
    assert.equal(body.previousCostState, "ok");
    assert.ok(body.previousCostWindow?.windowStart, "previousCostWindow.windowStart is present");
    assert.ok(body.previousCostWindow?.windowEnd, "previousCostWindow.windowEnd is present");
    const spanMs =
      new Date(body.previousCostWindow.windowEnd).getTime() -
      new Date(body.previousCostWindow.windowStart).getTime();
    assert.equal(spanMs, 24 * 60 * 60 * 1000);
  } finally {
    await app.close();
  }
});

test("Note e: school-overview falls back to current window when widened two-window read fails", async () => {
  const { lessonSessions, schools } = await import("@aivo/db");
  const schoolId = "00000000-0000-0000-0000-000000000020";
  const tenantId = "00000000-0000-0000-0000-000000000010";
  let sessionCalls = 0;

  const db = {
    select() {
      let fromTable: unknown;
      const q: any = {
        from(t: unknown) {
          fromTable = t;
          return q;
        },
        leftJoin() {
          return q;
        },
        innerJoin() {
          return q;
        },
        where() {
          return q;
        },
        groupBy() {
          return q;
        },
        orderBy() {
          return q;
        },
        limit() {
          return q;
        },
        then(resolve: (v: unknown) => unknown, reject?: (e: unknown) => unknown) {
          if (fromTable === schools) {
            return Promise.resolve([{ id: schoolId, tenantId, name: "Fallback Campus" }]).then(
              resolve,
              reject,
            );
          }
          if (fromTable === lessonSessions) {
            sessionCalls += 1;
            if (sessionCalls === 1) {
              return Promise.reject(new Error("widened query timeout")).then(resolve, reject);
            }
            return Promise.resolve([
              {
                learnerId: "00000000-0000-0000-0000-000000000099",
                status: "COMPLETED",
                startedAt: new Date(),
              },
            ]).then(resolve, reject);
          }
          return Promise.resolve([]).then(resolve, reject);
        },
      };
      return q;
    },
  } as any;

  const app = Fastify({ logger: false });
  registerSchoolOverviewRoutes(app, db);
  await app.ready();
  try {
    const res = await app.inject({
      method: "GET",
      url: `/admin/schools/${schoolId}/overview`,
      headers: {
        authorization: `Bearer ${await tokenFor("DISTRICT_ADMIN", { tenantId, schoolId })}`,
      },
    });
    assert.equal(res.statusCode, 200, res.body);
    const body = res.json();
    assert.equal(sessionCalls, 2, "widened read failed once then fell back to current window");
    assert.equal(body.sessionsInWindow, 1);
    assert.equal(body.completionRate, 100);
    assert.equal(body.activeLearnersInPeriod, 1);
    assert.equal(body.previousWindowState, "unavailable");
    assert.equal(body.previousSessionsInWindow, null);
    assert.equal(body.previousActiveLearnersInPeriod, null);
  } finally {
    await app.close();
  }
});
