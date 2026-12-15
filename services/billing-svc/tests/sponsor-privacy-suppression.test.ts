import test from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import {
  tenants,
  seatPools,
  enterpriseContracts,
  enterpriseSeatAssignments,
  learningUsageSessions,
  sponsorCohorts,
  sponsorCohortLearners,
  seatRequests,
} from "@aivo/db";
import {
  buildSponsorDashboard,
  buildSponsorImpactReport,
  formatSponsorImpactCsv,
  type SponsorImpactReport,
} from "../src/lib/sponsor-vouchers.js";

interface MockState {
  tenant: { id: string; name: string; seatLimit: number };
  pool: { tenantId: string; total: number; planId: string; metadata: Record<string, unknown> };
  contract: {
    id: string;
    tenantId: string;
    seatLimit: number;
    status: string;
    startsAt: Date;
    endsAt: Date;
    graceEndsAt: Date | null;
    createdAt: Date;
  };
  seatAssignments: Array<{ contractId: string; learnerId: string; status: string }>;
  usageSessions: Array<{ learnerId: string; activeSeconds: number; createdAt: Date }>;
  cohorts: Array<{ id: string; tenantId: string; name: string; siteLabel: string; status: string }>;
  cohortLearners: Array<{ tenantId: string; cohortId: string; learnerId: string; status: string }>;
  failUsage?: boolean;
  failCohorts?: boolean;
}

function makeMockDb(state: MockState) {
  function rowsFor(table: unknown): unknown[] {
    if (table === tenants) return [state.tenant];
    if (table === seatPools) return [state.pool];
    if (table === enterpriseContracts) return [state.contract];
    if (table === enterpriseSeatAssignments) return state.seatAssignments;
    if (table === learningUsageSessions) {
      if (state.failUsage) throw new Error("simulated_usage_read_failure");
      return state.usageSessions;
    }
    if (table === sponsorCohorts) {
      if (state.failCohorts) throw new Error("simulated_cohorts_read_failure");
      return state.cohorts;
    }
    if (table === sponsorCohortLearners) {
      if (state.failCohorts) throw new Error("simulated_cohort_members_read_failure");
      return state.cohortLearners;
    }
    if (table === seatRequests) return [{ n: 0 }];
    return [];
  }

  return {
    select() {
      let targetTable: unknown = null;
      const chain: any = {
        from(t: unknown) {
          targetTable = t;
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
        then(resolve: (v: unknown) => void, reject: (e: unknown) => void) {
          try {
            resolve(rowsFor(targetTable));
          } catch (err) {
            reject(err);
          }
        },
      };
      return chain;
    },
  };
}

function makeBaseState(learnerCount: number, now: Date): { state: MockState; learnerIds: string[] } {
  const tenantId = crypto.randomUUID();
  const contractId = crypto.randomUUID();
  const learnerIds = Array.from({ length: learnerCount }, () => crypto.randomUUID());
  return {
    learnerIds,
    state: {
      tenant: { id: tenantId, name: "Privacy Test Foundation", seatLimit: Math.max(20, learnerCount) },
      pool: {
        tenantId,
        total: Math.max(20, learnerCount),
        planId: "enterprise",
        metadata: { perSeatCents: 10000, waitlist: [] },
      },
      contract: {
        id: contractId,
        tenantId,
        seatLimit: Math.max(20, learnerCount),
        status: "active",
        startsAt: new Date(now.getTime() - 30 * 86400_000),
        endsAt: new Date(now.getTime() + 60 * 86400_000),
        graceEndsAt: null,
        createdAt: now,
      },
      seatAssignments: learnerIds.map((learnerId) => ({ contractId, learnerId, status: "active" })),
      usageSessions: [],
      cohorts: [],
      cohortLearners: [],
    },
  };
}

/**
 * Collect every exposed count and minute figure from both JSON and CSV,
 * then generate all linear combinations with coefficients in {-1, 0, +1}
 * (single values, sums, differences, subset sums minus subset sums).
 */
function derivedLinearValues(values: number[]): Set<number> {
  const results = new Set<number>();
  const n = values.length;
  function dfs(idx: number, acc: number, used: boolean) {
    if (idx === n) {
      if (used) results.add(acc);
      return;
    }
    dfs(idx + 1, acc, used);
    dfs(idx + 1, acc + values[idx], true);
    dfs(idx + 1, acc - values[idx], true);
  }
  dfs(0, 0, false);
  return results;
}

function extractExposedImpactNumbers(report: SponsorImpactReport, csv: string): {
  counts: number[];
  minutes: number[];
  csvCounts: number[];
  csvMinutes: number[];
} {
  const counts: number[] = [];
  const minutes: number[] = [];
  if (report.overall.learnerCount != null) counts.push(report.overall.learnerCount);
  if (report.overall.learningMinutes != null) minutes.push(report.overall.learningMinutes);
  for (const c of report.cohorts) {
    if (c.learnerCount != null) counts.push(c.learnerCount);
    if (c.learningMinutes != null) minutes.push(c.learningMinutes);
  }

  const csvCounts: number[] = [];
  const csvMinutes: number[] = [];
  const rows = csv.trim().split("\n").slice(1);
  for (const line of rows) {
    const cols = line.split(",");
    const lc = cols[3];
    const lm = cols[5];
    if (lc && /^\d+$/.test(lc)) csvCounts.push(Number(lc));
    if (lm && /^\d+$/.test(lm)) csvMinutes.push(Number(lm));
  }
  return { counts, minutes, csvCounts, csvMinutes };
}

test("dashboard: assigned < 5 withholds active, dormant, and costPerActiveLearnerCents", async () => {
  const now = new Date("2026-12-13T12:00:00.000Z");
  for (const [assigned, activeCount] of [
    [3, 2],
    [4, 4],
    [4, 0],
    [1, 1],
  ] as const) {
    const { state, learnerIds } = makeBaseState(assigned, now);
    state.usageSessions = learnerIds.slice(0, activeCount).map((learnerId) => ({
      learnerId,
      activeSeconds: 1800,
      createdAt: now,
    }));
    const dash = await buildSponsorDashboard(makeMockDb(state), state.tenant.id, now);
    assert.ok(dash);
    assert.equal(dash.seats.assigned, assigned);
    assert.equal(dash.seats.active, null, `assigned=${assigned} active=${activeCount} must withhold active`);
    assert.equal(dash.seats.dormant, null, `assigned=${assigned} active=${activeCount} must withhold dormant`);
    assert.equal(dash.seats.activityState, "suppressed");
    assert.equal(dash.seats.activitySuppressed, true);
    assert.equal(dash.seats.activitySuppressionReason, "small_cell_n_lt_5");
    assert.equal(dash.economics.costPerActiveLearnerCents, null);
    assert.equal(dash.economics.costPerActiveLearnerState, "suppressed");
  }
});

test("dashboard: dormant < 5 or active < 5 withholds BOTH active and dormant and cost", async () => {
  const now = new Date("2026-12-13T12:00:00.000Z");
  for (const [assigned, activeCount] of [
    [8, 6], // dormant = 2 (<5)
    [8, 7], // dormant = 1 (<5)
    [8, 3], // active = 3 (<5)
    [6, 4], // active = 4, dormant = 2
  ] as const) {
    const { state, learnerIds } = makeBaseState(assigned, now);
    state.usageSessions = learnerIds.slice(0, activeCount).map((learnerId) => ({
      learnerId,
      activeSeconds: 1200,
      createdAt: now,
    }));
    const dash = await buildSponsorDashboard(makeMockDb(state), state.tenant.id, now);
    assert.ok(dash);
    assert.equal(dash.seats.active, null);
    assert.equal(dash.seats.dormant, null);
    assert.equal(dash.seats.activityState, "suppressed");
    assert.equal(dash.seats.activitySuppressionReason, "small_cell_pair_lt_5");
    assert.equal(dash.economics.costPerActiveLearnerCents, null);
    assert.equal(dash.economics.costPerActiveLearnerState, "suppressed");
  }
});

test("dashboard: zero and everyone rules allow 0/0, 0/N (N>=5), N/0 (N>=5), and >=5/>=5", async () => {
  const now = new Date("2026-12-13T12:00:00.000Z");

  // 0 assigned
  const s0 = makeBaseState(0, now);
  const d0 = await buildSponsorDashboard(makeMockDb(s0.state), s0.state.tenant.id, now);
  assert.equal(d0?.seats.active, 0);
  assert.equal(d0?.seats.dormant, 0);
  assert.equal(d0?.seats.activityState, "ok");
  assert.equal(d0?.economics.costPerActiveLearnerCents, null);
  assert.equal(d0?.economics.costPerActiveLearnerState, "empty");

  // 6 assigned, 0 active (nobody active)
  const sNone = makeBaseState(6, now);
  const dNone = await buildSponsorDashboard(makeMockDb(sNone.state), sNone.state.tenant.id, now);
  assert.equal(dNone?.seats.active, 0);
  assert.equal(dNone?.seats.dormant, 6);
  assert.equal(dNone?.seats.activityState, "ok");
  assert.equal(dNone?.economics.costPerActiveLearnerCents, null);

  // 6 assigned, 6 active (everybody active)
  const sAll = makeBaseState(6, now);
  sAll.state.usageSessions = sAll.learnerIds.map((learnerId) => ({
    learnerId,
    activeSeconds: 600,
    createdAt: now,
  }));
  const dAll = await buildSponsorDashboard(makeMockDb(sAll.state), sAll.state.tenant.id, now);
  assert.equal(dAll?.seats.active, 6);
  assert.equal(dAll?.seats.dormant, 0);
  assert.equal(dAll?.seats.activityState, "ok");
  assert.equal(dAll?.economics.costPerActiveLearnerState, "ok");
  assert.ok(dAll!.economics.costPerActiveLearnerCents! > 0);
});

test("zero-second usage rows are inactive on the dashboard and impact report", async () => {
  const now = new Date("2026-12-13T12:00:00.000Z");
  const { state, learnerIds } = makeBaseState(10, now);
  const zeroSecondsLearnerId = learnerIds[5];
  state.usageSessions = [
    ...learnerIds.slice(0, 5).map((learnerId) => ({
      learnerId,
      activeSeconds: 60,
      createdAt: now,
    })),
    { learnerId: zeroSecondsLearnerId, activeSeconds: 0, createdAt: now },
  ];

  const dashboard = await buildSponsorDashboard(makeMockDb(state), state.tenant.id, now);
  assert.equal(dashboard?.seats.active, 5);
  assert.equal(dashboard?.seats.dormant, 5);
  assert.equal(dashboard?.seats.activityState, "ok");

  const report = await buildSponsorImpactReport(makeMockDb(state), state.tenant.id, { now });
  assert.ok(report);
  assert.equal(report.overall.learnerCount, 10);
  assert.equal(report.overall.usageState, "ok");
  assert.equal(report.overall.learningMinutes, 5);
  assert.equal(report.overall.attendanceRatePct, 50);
});

test("impact report & CSV: no sum or difference leaks any withheld group across generated layouts", async () => {
  const now = new Date("2026-12-13T12:00:00.000Z");

  interface Layout {
    name: string;
    totalLearners: number;
    // Minutes per learner index (distinct large primes/offsets so accidental coincidences don't mask real leaks)
    cohorts: Array<{ name: string; memberIndices: number[] }>;
    withheldGroups: Array<{ label: string; memberIndices: number[] }>;
  }

  const layouts: Layout[] = [
    {
      name: "one small cohort (A=7, S=3)",
      totalLearners: 10,
      cohorts: [
        { name: "North", memberIndices: [0, 1, 2, 3, 4, 5, 6] },
        { name: "South", memberIndices: [7, 8, 9] },
      ],
      withheldGroups: [{ label: "South", memberIndices: [7, 8, 9] }],
    },
    {
      name: "two small cohorts summing < 5 (A=6, S1=2, S2=2)",
      totalLearners: 10,
      cohorts: [
        { name: "North", memberIndices: [0, 1, 2, 3, 4, 5] },
        { name: "East", memberIndices: [6, 7] },
        { name: "West", memberIndices: [8, 9] },
      ],
      withheldGroups: [
        { label: "East", memberIndices: [6, 7] },
        { label: "West", memberIndices: [8, 9] },
        { label: "East+West", memberIndices: [6, 7, 8, 9] },
      ],
    },
    {
      name: "small unlisted remainder outside every cohort (A=5, B=5, remainder=3)",
      totalLearners: 13,
      cohorts: [
        { name: "Alpha", memberIndices: [0, 1, 2, 3, 4] },
        { name: "Beta", memberIndices: [5, 6, 7, 8, 9] },
      ],
      withheldGroups: [{ label: "unlisted remainder", memberIndices: [10, 11, 12] }],
    },
    {
      name: "shared membership overlap < 5 (A=6, B=6, overlap=2)",
      totalLearners: 10,
      cohorts: [
        { name: "Lab A", memberIndices: [0, 1, 2, 3, 4, 5] },
        { name: "Lab B", memberIndices: [4, 5, 6, 7, 8, 9] },
      ],
      withheldGroups: [
        { label: "overlap A∩B", memberIndices: [4, 5] },
        { label: "A\\B", memberIndices: [0, 1, 2, 3] },
        { label: "B\\A", memberIndices: [6, 7, 8, 9] },
      ],
    },
    {
      name: "shared membership strict subset difference < 5 (A=6, B=9, B\\A=3)",
      totalLearners: 10,
      cohorts: [
        { name: "Core", memberIndices: [0, 1, 2, 3, 4, 5] },
        { name: "Extended", memberIndices: [0, 1, 2, 3, 4, 5, 6, 7, 8] },
      ],
      withheldGroups: [
        { label: "B\\A", memberIndices: [6, 7, 8] },
        { label: "remainder", memberIndices: [9] },
      ],
    },
  ];

  for (const layout of layouts) {
    const { state, learnerIds } = makeBaseState(layout.totalLearners, now);
    // Give each learner unique minute totals (101, 107, 113, ...) so minute sums uniquely identify groups.
    const perLearnerMinutes = learnerIds.map((_, i) => 101 + i * 17);
    state.usageSessions = learnerIds.map((learnerId, i) => ({
      learnerId,
      activeSeconds: perLearnerMinutes[i] * 60,
      createdAt: now,
    }));

    for (const c of layout.cohorts) {
      const cohortId = crypto.randomUUID();
      state.cohorts.push({
        id: cohortId,
        tenantId: state.tenant.id,
        name: c.name,
        siteLabel: "Site",
        status: "active",
      });
      for (const idx of c.memberIndices) {
        state.cohortLearners.push({
          tenantId: state.tenant.id,
          cohortId,
          learnerId: learnerIds[idx],
          status: "active",
        });
      }
    }

    const report = await buildSponsorImpactReport(makeMockDb(state), state.tenant.id, {
      windowDays: 30,
      now,
    });
    assert.ok(report, layout.name);
    const csv = formatSponsorImpactCsv(report);
    const { counts, minutes, csvCounts, csvMinutes } = extractExposedImpactNumbers(report, csv);

    assert.deepEqual(csvCounts, counts, `${layout.name}: CSV counts must match JSON counts`);
    assert.deepEqual(csvMinutes, minutes, `${layout.name}: CSV minutes must match JSON minutes`);

    const derivableCounts = derivedLinearValues(counts);
    const derivableMinutes = derivedLinearValues(minutes);

    for (const wg of layout.withheldGroups) {
      const trueCount = wg.memberIndices.length;
      const trueMinutes = wg.memberIndices.reduce((acc, idx) => acc + perLearnerMinutes[idx], 0);
      assert.equal(
        derivableCounts.has(trueCount),
        false,
        `${layout.name}: leaked count ${trueCount} for ${wg.label} from exposed counts [${counts.join(",")}]`,
      );
      assert.equal(
        derivableMinutes.has(trueMinutes),
        false,
        `${layout.name}: leaked minutes ${trueMinutes} for ${wg.label} from exposed minutes [${minutes.join(",")}]`,
      );
    }
  }
});

test("failed reads return explicit unavailable state instead of zero or empty cohorts", async () => {
  const now = new Date("2026-12-13T12:00:00.000Z");

  // 1. Dashboard usage read fails -> unavailable, never 0
  const s1 = makeBaseState(10, now);
  s1.state.failUsage = true;
  const dash = await buildSponsorDashboard(makeMockDb(s1.state), s1.state.tenant.id, now);
  assert.ok(dash);
  assert.equal(dash.seats.active, null);
  assert.equal(dash.seats.dormant, null);
  assert.equal(dash.seats.activityState, "unavailable");
  assert.equal(dash.seats.activitySuppressed, false);
  assert.equal(dash.economics.costPerActiveLearnerCents, null);
  assert.equal(dash.economics.costPerActiveLearnerState, "unavailable");

  // 2. Impact report usage read fails -> usageState=unavailable, metrics=null, CSV marks unavailable
  const s2 = makeBaseState(10, now);
  s2.state.failUsage = true;
  const impUsageFail = await buildSponsorImpactReport(makeMockDb(s2.state), s2.state.tenant.id, {
    windowDays: 30,
    now,
  });
  assert.ok(impUsageFail);
  assert.equal(impUsageFail.usageState, "unavailable");
  assert.equal(impUsageFail.overall.state, "ok");
  assert.equal(impUsageFail.overall.usageState, "unavailable");
  assert.equal(impUsageFail.overall.usageSuppressionReason, null);
  assert.equal(impUsageFail.overall.learningMinutes, null);
  assert.equal(impUsageFail.overall.attendanceRatePct, null);
  const csvUsageFail = formatSponsorImpactCsv(impUsageFail);
  assert.ok(csvUsageFail.includes("unavailable"), "CSV must render unavailable when usage read fails");

  // 3. Impact report cohorts read fails -> cohortsState=unavailable, CSV marks unavailable
  const s3 = makeBaseState(10, now);
  s3.state.failCohorts = true;
  const impCohortsFail = await buildSponsorImpactReport(makeMockDb(s3.state), s3.state.tenant.id, {
    windowDays: 30,
    now,
  });
  assert.ok(impCohortsFail);
  assert.equal(impCohortsFail.cohortsState, "unavailable");
  assert.deepEqual(impCohortsFail.cohorts, []);
  assert.equal(impCohortsFail.overall.learnerCount, 10);
  const csvCohortsFail = formatSponsorImpactCsv(impCohortsFail);
  assert.ok(
    csvCohortsFail.includes("Cohort breakdown unavailable"),
    "CSV must indicate cohort breakdown unavailable rather than silently empty",
  );
});
