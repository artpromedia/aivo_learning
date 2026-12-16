import test, { after, before } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import Fastify from "fastify";
import {
  enterpriseContracts,
  enterpriseSeatAssignments,
  learningUsageSessions,
  seatPools,
  seatRequests,
  sponsorCohortLearners,
  sponsorCohorts,
  tenants,
} from "@aivo/db";
import { initKeys, signJWT } from "@aivo/security";
import { sponsorVoucherLogger } from "../src/lib/sponsor-vouchers.js";
import { registerSponsorVoucherRoutes } from "../src/routes/sponsor-vouchers.js";

interface MockState {
  tenantId: string;
  contractId: string;
  learnerIds: string[];
  failUsage?: boolean;
  failCohorts?: boolean;
}

const logLines: Array<Record<string, unknown>> = [];
const originalWarn = sponsorVoucherLogger.warn;

before(async () => {
  await initKeys();
  (sponsorVoucherLogger as any).warn = (entry: Record<string, unknown>) => logLines.push(entry);
});

after(() => {
  (sponsorVoucherLogger as any).warn = originalWarn;
});

function makeDb(state: MockState) {
  const tenant = { id: state.tenantId, name: "Route Test Sponsor", seatLimit: 10 };
  const pool = {
    tenantId: state.tenantId,
    total: 10,
    planId: "enterprise",
    metadata: { perSeatCents: 10000 },
  };
  const contract = {
    id: state.contractId,
    tenantId: state.tenantId,
    seatLimit: 10,
    status: "active",
    startsAt: new Date("2026-11-01T00:00:00.000Z"),
    endsAt: new Date("2027-02-01T00:00:00.000Z"),
    graceEndsAt: null,
    createdAt: new Date("2026-12-01T00:00:00.000Z"),
  };
  const seats = state.learnerIds.map((learnerId) => ({
    contractId: state.contractId,
    learnerId,
    status: "active",
  }));
  const usage = state.learnerIds.slice(0, 5).map((learnerId) => ({
    learnerId,
    activeSeconds: 60,
    createdAt: new Date("2026-12-13T12:00:00.000Z"),
  }));
  const cohorts = [{ id: "cohort-route-1", tenantId: state.tenantId, name: "North", siteLabel: "Site", status: "active" }];
  const cohortMembers = state.learnerIds.map((learnerId) => ({
    tenantId: state.tenantId,
    cohortId: "cohort-route-1",
    learnerId,
    status: "active",
  }));

  function rowsFor(table: unknown): unknown[] {
    if (table === tenants) return [tenant];
    if (table === seatPools) return [pool];
    if (table === enterpriseContracts) return [contract];
    if (table === enterpriseSeatAssignments) return seats;
    if (table === learningUsageSessions) {
      if (state.failUsage) {
        throw new Error(`Failed usage query for learner ${state.learnerIds[0]}`);
      }
      return usage;
    }
    if (table === sponsorCohorts) {
      if (state.failCohorts) throw new Error(`Failed cohort query for learner ${state.learnerIds[0]}`);
      return cohorts;
    }
    if (table === sponsorCohortLearners) {
      if (state.failCohorts) throw new Error(`Failed member query for learner ${state.learnerIds[0]}`);
      return cohortMembers;
    }
    if (table === seatRequests) return [{ n: 0 }];
    return [];
  }

  return {
    select() {
      let targetTable: unknown = null;
      const chain: any = {
        from(table: unknown) {
          targetTable = table;
          return chain;
        },
        where() {
          return chain;
        },
        orderBy() {
          return chain;
        },
        limit() {
          return chain;
        },
        then(resolve: (value: unknown) => void, reject: (error: unknown) => void) {
          try {
            resolve(rowsFor(targetTable));
          } catch (error) {
            reject(error);
          }
        },
      };
      return chain;
    },
  };
}

async function callRoute(state: MockState, path: string) {
  const app = Fastify({ logger: false });
  registerSponsorVoucherRoutes(app as any, makeDb(state));
  await app.ready();
  const token = await signJWT({
    sub: randomUUID(),
    role: "FOUNDATION_ADMIN",
    availableRoles: ["FOUNDATION_ADMIN"],
    tenantId: state.tenantId,
  } as any);
  logLines.length = 0;
  try {
    const response = await app.inject({
      method: "GET",
      url: `/api/billing/sponsors/${state.tenantId}/${path}`,
      headers: { authorization: `Bearer ${token}` },
    });
    return response;
  } finally {
    await app.close();
  }
}

function assertSafeReadLog(read: string, tenantId: string, learnerId: string) {
  assert.equal(logLines.length, 1);
  assert.deepEqual(Object.keys(logLines[0]).sort(), [
    "errorCode",
    "errorName",
    "read",
    "sponsorTenantId",
  ]);
  assert.equal(logLines[0].sponsorTenantId, tenantId);
  assert.equal(logLines[0].read, read);
  assert.equal(logLines[0].errorName, "Error");
  assert.equal(logLines[0].errorCode, null);
  assert.doesNotMatch(JSON.stringify(logLines), new RegExp(learnerId));
}

function state(overrides: Partial<MockState> = {}): MockState {
  return {
    tenantId: randomUUID(),
    contractId: randomUUID(),
    learnerIds: Array.from({ length: 10 }, () => randomUUID()),
    ...overrides,
  };
}

test("dashboard usage failure is unavailable without numbers or learner ids in the log", async () => {
  const fixture = state({ failUsage: true });
  const response = await callRoute(fixture, "dashboard");
  assert.equal(response.statusCode, 200, response.body);
  const body = response.json();
  assert.equal(body.seats.assigned, 10);
  assert.equal(body.seats.active, null);
  assert.equal(body.seats.dormant, null);
  assert.equal(body.seats.activityState, "unavailable");
  assert.equal(body.economics.costPerActiveLearnerCents, null);
  assert.equal(body.economics.costPerActiveLearnerState, "unavailable");
  assertSafeReadLog("sponsor_dashboard_usage", fixture.tenantId, fixture.learnerIds[0]);
});

test("impact usage failure is unavailable without numbers or learner ids in the log", async () => {
  const fixture = state({ failUsage: true });
  const response = await callRoute(fixture, "impact-report");
  assert.equal(response.statusCode, 200, response.body);
  const body = response.json();
  assert.equal(body.overall.state, "ok");
  assert.equal(body.overall.usageState, "unavailable");
  assert.equal(body.overall.usageSuppressionReason, null);
  assert.equal(body.overall.learningMinutes, null);
  assert.equal(body.overall.attendanceRatePct, null);
  assert.equal(body.cohorts[0].usageState, "unavailable");
  assert.equal(body.cohorts[0].usageSuppressionReason, null);
  assert.equal(body.cohorts[0].learningMinutes, null);
  assert.equal(body.cohorts[0].avgMinutesPerLearner, null);
  assert.equal(body.cohorts[0].attendanceRatePct, null);
  assertSafeReadLog("sponsor_impact_usage", fixture.tenantId, fixture.learnerIds[0]);
});

test("impact cohort failure returns unavailable cohorts while retaining the total", async () => {
  const fixture = state({ failCohorts: true });
  const response = await callRoute(fixture, "impact-report");
  assert.equal(response.statusCode, 200, response.body);
  const body = response.json();
  assert.equal(body.cohortsState, "unavailable");
  assert.deepEqual(body.cohorts, []);
  assert.equal(body.overall.learnerCount, 10);
  assert.equal(body.overall.usageState, "ok");
  assert.equal(body.overall.learningMinutes, 5);
  assert.equal(body.overall.attendanceRatePct, 50);
  assertSafeReadLog("sponsor_impact_cohorts", fixture.tenantId, fixture.learnerIds[0]);
});
