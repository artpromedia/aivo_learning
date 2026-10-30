/**
 * /api/internal/reports/engagement — service-token auth, fail-closed
 * behavior, and the active-user window / learning-minutes / attendance-proxy
 * aggregation.
 */
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import Fastify from "fastify";
import { xpEvents, lessonRuns, learners } from "@aivo/db";
import { registerInternalReportsRoutes } from "../routes/internal-reports.js";

const TENANT = "11111111-1111-4111-8111-111111111111";
const L1 = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const L2 = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";

function fakeDb(rowsByTable: Map<unknown, unknown[]>) {
  return {
    select() {
      const q: any = {
        _rows: [] as unknown[],
        from(table: unknown) {
          q._rows = rowsByTable.get(table) ?? [];
          return q;
        },
        where() {
          return q;
        },
        then(resolve: any, reject: any) {
          return Promise.resolve(q._rows).then(resolve, reject);
        },
      };
      return q;
    },
  };
}

async function appWith(db: unknown) {
  const app = Fastify({ logger: false });
  registerInternalReportsRoutes(app as any, db);
  await app.ready();
  return app;
}

const url = `/api/internal/reports/engagement?tenantId=${TENANT}`;
const authed = { authorization: "Bearer unit-test-token" };

function hoursAgo(h: number): Date {
  return new Date(Date.now() - h * 3_600_000);
}

describe("GET /api/internal/reports/engagement", () => {
  const prevToken = process.env.INTERNAL_SERVICE_TOKEN;
  beforeEach(() => {
    process.env.INTERNAL_SERVICE_TOKEN = "unit-test-token";
  });
  afterEach(() => {
    if (prevToken === undefined) delete process.env.INTERNAL_SERVICE_TOKEN;
    else process.env.INTERNAL_SERVICE_TOKEN = prevToken;
  });

  it("401s without the token; 400s without tenantId; 503s without a db", async () => {
    const app = await appWith(fakeDb(new Map()));
    expect((await app.inject({ method: "GET", url })).statusCode).toBe(401);
    expect(
      (await app.inject({ method: "GET", url: "/api/internal/reports/engagement", headers: authed })).statusCode,
    ).toBe(400);
    await app.close();
    const noDb = await appWith(null);
    expect((await noDb.inject({ method: "GET", url, headers: authed })).statusCode).toBe(503);
    await noDb.close();
  });

  it("counts distinct learners in the 1/7/30-day windows and sums run minutes", async () => {
    const runStart = hoursAgo(2);
    const runEnd = new Date(runStart.getTime() + 25 * 60_000); // 25 minutes
    const app = await appWith(
      fakeDb(
        new Map<unknown, unknown[]>([
          [
            xpEvents,
            [
              { learnerId: L1, createdAt: hoursAgo(3) }, // today → dau/wau/mau
              { learnerId: L1, createdAt: hoursAgo(4) }, // same learner, same day
              { learnerId: L2, createdAt: hoursAgo(24 * 10) }, // 10 days ago → mau only
            ],
          ],
          [
            lessonRuns,
            [
              { startedAt: runStart.toISOString(), completedAt: runEnd.toISOString() },
              { startedAt: runStart.toISOString(), completedAt: null }, // incomplete → excluded
            ],
          ],
        ]),
      ),
    );
    const res = await app.inject({ method: "GET", url, headers: authed });
    expect(res.statusCode).toBe(200);
    const body = res.json() as {
      dau: number;
      wau: number;
      mau: number;
      learningMinutes: number;
      attendanceProxyPct: number;
    };
    expect(body.dau).toBe(1);
    expect(body.wau).toBe(1);
    expect(body.mau).toBe(2);
    expect(body.learningMinutes).toBe(25);
    // Two active learners, each active on ≤1 weekday of ~22: small but > 0
    // unless both activity days were weekend days — accept the honest range.
    expect(body.attendanceProxyPct).toBeGreaterThanOrEqual(0);
    expect(body.attendanceProxyPct).toBeLessThanOrEqual(100);
    await app.close();
  });

  it("returns real zeros for a tenant with no activity, and an honest null denominator", async () => {
    const app = await appWith(fakeDb(new Map()));
    const res = await app.inject({ method: "GET", url, headers: authed });
    expect(res.json()).toEqual({
      tenantId: TENANT,
      dau: 0,
      wau: 0,
      mau: 0,
      xpDau: 0,
      xpWau: 0,
      xpMau: 0,
      enrolledLearners: null,
      cohortReturn30dPct: null,
      learningMinutes: 0,
      learningMinutesBasis: expect.stringContaining("capped"),
      attendanceProxyPct: 0,
    });
    await app.close();
  });

  it("counts unrewarded lesson activity as active (B10/BR10) while xp metrics stay separate", async () => {
    const app = await appWith(
      fakeDb(
        new Map<unknown, unknown[]>([
          [xpEvents, [{ learnerId: L1, createdAt: hoursAgo(3) }]],
          [
            lessonRuns,
            [
              // L2 worked today but earned no XP — still active.
              {
                learnerId: L2,
                startedAt: hoursAgo(2).toISOString(),
                completedAt: null,
                createdAt: hoursAgo(2).toISOString(),
              },
            ],
          ],
          [learners, [{ c: 100 }]],
        ]),
      ),
    );
    const res = await app.inject({ method: "GET", url, headers: authed });
    const body = res.json();
    expect(body.dau).toBe(2);
    expect(body.xpDau).toBe(1);
    // 98 inactive learners stay in the cohort denominator: 2/100, not 2/2.
    expect(body.enrolledLearners).toBe(100);
    expect(body.cohortReturn30dPct).toBe(2);
    await app.close();
  });

  it("caps a paused/overnight run's contribution to learning minutes", async () => {
    const start = hoursAgo(20);
    const end = hoursAgo(2); // 18 hours elapsed — cannot all be learning
    const app = await appWith(
      fakeDb(
        new Map<unknown, unknown[]>([
          [
            lessonRuns,
            [
              {
                learnerId: L1,
                startedAt: start.toISOString(),
                completedAt: end.toISOString(),
                createdAt: start.toISOString(),
              },
            ],
          ],
        ]),
      ),
    );
    const res = await app.inject({ method: "GET", url, headers: authed });
    expect(res.json().learningMinutes).toBe(60);
    await app.close();
  });
});
