/**
 * D-13: a fault while reading a learner's enterprise seat, its contract or
 * its seat pool must never resolve the learner to Free. The resolver throws a
 * typed LearnerPlanResolutionError; a seat that is simply absent, or a
 * contract that has ended, still resolves normally.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  effectiveLearnerPlanAssignments,
  enterpriseContracts,
  enterpriseSeatAssignments,
  learnerSubjectSelections,
  learners,
  seatPools,
  subscriptions,
  tenants,
} from "@aivo/db";
import { isLearnerPlanResolutionError, loadLearnerPlan } from "../src/index.js";

const LEARNER = "11111111-1111-4111-8111-111111111111";
const TENANT = "22222222-2222-4222-8222-222222222222";
const CONTRACT = "33333333-3333-4333-8333-333333333333";
const NOW = new Date("2026-11-27T12:00:00Z");
const FAULT = Symbol("fault");

type TableRows = unknown[] | typeof FAULT;

function fakeDb(overrides: Map<unknown, TableRows>) {
  const byTable = new Map<unknown, TableRows>([
    [learnerSubjectSelections, []],
    [effectiveLearnerPlanAssignments, []],
    [enterpriseSeatAssignments, []],
    [enterpriseContracts, []],
    [seatPools, []],
    // Two learners in the tenant: the single-learner tenant fallback must not apply.
    [learners, [{ id: LEARNER }, { id: "other" }]],
    [subscriptions, []],
    [tenants, [{ type: "B2B_DISTRICT" }]],
  ]);
  for (const [k, v] of overrides) byTable.set(k, v);
  return {
    select: () => ({
      from: (table: unknown) => {
        if (!byTable.has(table)) throw new Error("the resolver read a table this stand-in does not model");
        const rows = byTable.get(table)!;
        const settle = async () => {
          if (rows === FAULT) throw new Error("connection reset");
          return rows;
        };
        const chain: any = {
          where: () => chain,
          orderBy: () => chain,
          limit: async (n: number) => (await settle()).slice(0, n),
          then: (resolve: (v: unknown[]) => unknown, reject: (e: unknown) => unknown) => settle().then(resolve, reject),
        };
        return chain;
      },
    }),
  };
}

const activeSeat = { learnerId: LEARNER, contractId: CONTRACT, status: "active", assignedAt: new Date("2026-09-01") };
const liveContract = {
  id: CONTRACT,
  tenantId: TENANT,
  status: "active",
  startsAt: new Date("2026-08-01"),
  endsAt: new Date("2027-07-31"),
};

test("a failed enterprise seat read throws a typed error instead of resolving Free", async () => {
  const db = fakeDb(new Map([[enterpriseSeatAssignments, FAULT]]));
  await assert.rejects(loadLearnerPlan(db, LEARNER, TENANT, NOW), (err: unknown) => {
    assert.ok(isLearnerPlanResolutionError(err));
    assert.equal(err.code, "enterprise_seat_lookup_failed");
    assert.equal(err.learnerId, LEARNER);
    return true;
  });
});

test("an active seat whose contract is missing throws instead of resolving Free", async () => {
  const db = fakeDb(new Map([[enterpriseSeatAssignments, [activeSeat]]]));
  await assert.rejects(loadLearnerPlan(db, LEARNER, TENANT, NOW), (err: unknown) => {
    assert.ok(isLearnerPlanResolutionError(err));
    assert.equal(err.code, "enterprise_contract_missing");
    return true;
  });
});

test("a failed enterprise contract read throws a typed 503", async () => {
  const db = fakeDb(new Map<unknown, TableRows>([
    [enterpriseSeatAssignments, [activeSeat]],
    [enterpriseContracts, FAULT],
  ]));
  await assert.rejects(loadLearnerPlan(db, LEARNER, TENANT, NOW), {
    code: "enterprise_contract_lookup_failed",
    statusCode: 503,
  });
});

test("a failed seat-pool read throws instead of guessing the tier", async () => {
  const db = fakeDb(
    new Map<unknown, TableRows>([
      [enterpriseSeatAssignments, [activeSeat]],
      [enterpriseContracts, [liveContract]],
      [seatPools, FAULT],
    ]),
  );
  await assert.rejects(loadLearnerPlan(db, LEARNER, TENANT, NOW), (err: unknown) => {
    assert.ok(isLearnerPlanResolutionError(err));
    assert.equal(err.code, "seat_pool_lookup_failed");
    return true;
  });
});

test("an active seat on a live contract resolves to the pool's plan", async () => {
  const db = fakeDb(
    new Map<unknown, TableRows>([
      [enterpriseSeatAssignments, [activeSeat]],
      [enterpriseContracts, [liveContract]],
      [seatPools, [{ planId: "pro" }]],
    ]),
  );
  const plan = await loadLearnerPlan(db, LEARNER, TENANT, NOW);
  assert.equal(plan.source, "assignment");
  assert.equal(plan.sponsorshipType, "enterprise");
  assert.equal(plan.enterpriseContractId, CONTRACT);
});

test("no seat at all is not an error: the second learner of a tenant with no subscription resolves Free", async () => {
  const plan = await loadLearnerPlan(fakeDb(new Map()), LEARNER, TENANT, NOW);
  assert.equal(plan.planId, "free");
  assert.equal(plan.source, "none");
});
