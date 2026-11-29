/**
 * D-13 (docs/qa/acceptance-ledger.md): billing-svc's learner plan resolver
 * must not turn a failed seat or seat-pool read into the Free plan. A real
 * read error throws LearnerPlanResolutionError (a typed, retryable 503 when
 * uncaught in a Fastify route); only a missing seat table (SQLSTATE 42P01,
 * the minimal unit-test database) still falls through.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { enterpriseContracts, enterpriseSeatAssignments, learners, seatPools } from "@aivo/db";
import { LearnerPlanResolutionError } from "@aivo/entitlement-runtime";
import { signJWT } from "@aivo/security";
import Fastify from "fastify";
import { loadLearnerEffectivePlan } from "../src/lib/learner-assignments";
import { registerLearnerBillingRoutes } from "../src/routes/learner-billing.js";

type Outcome = unknown[] | Error;

/** A drizzle-shaped fake: each awaited select answers by the table it reads. */
function fakeDb(byTable: Map<unknown, Outcome>) {
  return {
    select() {
      let table: unknown;
      const answer = () => {
        const out = byTable.get(table) ?? [];
        return out instanceof Error ? Promise.reject(out) : Promise.resolve(out);
      };
      const q: any = {
        from(t: unknown) {
          table = t;
          return q;
        },
        where: () => q,
        orderBy: () => q,
        innerJoin: () => q,
        leftJoin: () => q,
        limit: () => answer(),
        then: (res: any, rej: any) => answer().then(res, rej),
      };
      return q;
    },
  };
}

function pgError(code: string): Error {
  return Object.assign(new Error(`pg ${code}`), { code });
}

const LEARNER = "11111111-1111-4111-8111-111111111111";
const PARENT = "22222222-2222-4222-8222-222222222222";
const TENANT = "33333333-3333-4333-8333-333333333333";

test("the learner plan route sends a retryable reason without database details", async (t) => {
  const db = fakeDb(new Map<unknown, Outcome>([
    [learners, [{ id: LEARNER, parentId: PARENT, tenantId: TENANT }]],
    [enterpriseSeatAssignments, pgError("57P01")],
  ]));
  const app = Fastify();
  t.after(() => app.close());
  registerLearnerBillingRoutes(app, db);
  const authorization = `Bearer ${await signJWT({ sub: PARENT, role: "PARENT", tenantId: TENANT, email: "parent@example.test" })}`;

  const response = await app.inject({
    method: "GET",
    url: `/api/billing/learners/${LEARNER}/plan`,
    headers: { authorization },
  });

  assert.equal(response.statusCode, 503);
  assert.equal(response.headers["cache-control"], "no-store");
  assert.deepEqual(response.json(), { error: { code: "enterprise_seat_lookup_failed", retryable: true } });
});

test("an active seat with no contract throws instead of resolving Free", async () => {
  const db = fakeDb(new Map<unknown, Outcome>([
    [enterpriseSeatAssignments, [{ learnerId: LEARNER, contractId: "contract-1", status: "active" }]],
  ]));
  await assert.rejects(loadLearnerEffectivePlan(db, LEARNER, TENANT), {
    code: "enterprise_contract_missing",
    statusCode: 503,
  });
});

test("D-13: a failed seat read throws a typed 503, never Free", async () => {
  const db = fakeDb(new Map<unknown, Outcome>([[enterpriseSeatAssignments, pgError("57P01")]]));
  await assert.rejects(loadLearnerEffectivePlan(db, LEARNER, null), (err: unknown) => {
    assert.ok(err instanceof LearnerPlanResolutionError);
    assert.equal(err.code, "enterprise_seat_lookup_failed");
    assert.equal(err.statusCode, 503);
    return true;
  });
});

test("D-13: a failed seat-pool read on a live contract throws, never the default tier", async () => {
  const db = fakeDb(
    new Map<unknown, Outcome>([
      [enterpriseSeatAssignments, [{ learnerId: LEARNER, contractId: "contract-1", status: "active", assignedAt: new Date("2026-09-01") }]],
      [enterpriseContracts, [{ id: "contract-1", tenantId: "tenant-1", status: "active", startsAt: new Date("2026-08-01"), endsAt: null }]],
      [seatPools, pgError("08006")],
    ]),
  );
  await assert.rejects(loadLearnerEffectivePlan(db, LEARNER, null, new Date("2026-11-28")), (err: unknown) => {
    assert.ok(err instanceof LearnerPlanResolutionError);
    assert.equal(err.code, "seat_pool_lookup_failed");
    return true;
  });
});

test("D-13: a missing seat table (minimal unit-test database) still falls through", async () => {
  const db = fakeDb(new Map<unknown, Outcome>([[enterpriseSeatAssignments, pgError("42P01")]]));
  const plan = await loadLearnerEffectivePlan(db, LEARNER, null);
  assert.equal(plan.planId, "free");
  assert.equal(plan.source, "none");
});
