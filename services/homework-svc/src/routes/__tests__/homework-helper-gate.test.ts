/**
 * homework-svc used to check WHO may act for a learner and never WHETHER the
 * learner's plan includes Homework Helper or has monthly allowance left.
 * These tests pin the gate on every route that starts or continues that help:
 *
 *   - a refused plan (403), a spent allowance (402) and an unreachable meter
 *     (503, retryable) each stop the route and are passed through verbatim;
 *   - nothing is created or recorded when the read-only check refuses;
 *   - a session that was created but whose meter could not be opened is kept
 *     (the refusal names it) and the learner is not served;
 *   - a finished session and completion are not charged or blocked;
 *   - the default gate over an unreachable database fails CLOSED;
 *   - a service-to-service caller is not gated.
 *
 * The gate's own decisions are covered against a real database in
 * tutor-svc (homework-helper-ledger / homework-helper-gate tests): the two
 * services share one implementation from @aivo/entitlement-runtime.
 */
import { afterEach, describe, expect, it } from "vitest";
import { learners } from "@aivo/db";
import {
  homeworkHelperDenial,
  homeworkHelperMeterUnavailable,
  type HomeworkHelperGate,
  type HomeworkHelperGateResult,
} from "@aivo/entitlement-runtime";
import { buildApp } from "../../server.js";
import { initialStepState } from "../../services/homework-step-engine.js";
import {
  clearHomeworkSessionsForTest,
  createSessionForTest,
} from "../homework-sessions.js";
import { defaultHomeworkEventPublisher } from "../../lib/homework-events.js";
import { homeworkHelperGateFor, permissiveHomeworkHelperGate } from "../../lib/homework-helper.js";

const learnerId = "11111111-1111-1111-1111-111111111111";
const parentId = "33333333-3333-3333-3333-333333333333";
const tenantId = "00000000-0000-0000-0000-000000000001";

function makeDb(counters = { inserts: 0 }) {
  const learnerRow = [{ id: learnerId, userId: "u", parentId, tenantId }];
  return {
    counters,
    select() {
      return {
        from(table: unknown) {
          const rows = table === learners ? learnerRow : [];
          return {
            where() {
              return Object.assign(Promise.resolve(rows), { limit: async () => rows });
            },
          };
        },
      };
    },
    update() {
      return { set() { return { where() { return { returning: async () => [{ id: "row" }] }; } }; } };
    },
    insert() {
      counters.inserts += 1;
      return {
        values() {
          const done = { returning: async () => [{ id: "row" }] };
          return { ...done, onConflictDoNothing: () => done };
        },
      };
    },
    async transaction(fn: (tx: unknown) => Promise<unknown>) {
      return fn(this);
    },
  } as any;
}

const usage = {
  state: "limited" as const,
  metered: true,
  limitSeconds: 7200,
  usedSeconds: 7140,
  remainingSeconds: 60,
  periodStart: "2026-11-21T15:00:00.000Z",
  resetsAt: "2026-12-21T15:00:00.000Z",
  planId: "pro",
  offerVersion: "2026-11-21.1",
};
const allowed: HomeworkHelperGateResult = { kind: "allowed", usage };
const balance = (over: Record<string, unknown>) =>
  ({
    ...usage,
    learnerId,
    allowed: false,
    downgradedFromPlanId: null,
    source: "family_plan",
    drawsOnWeeklyLearningPool: false,
    recommendedPlanId: "premium",
    denialReason: "allowance_exhausted",
    ...over,
  }) as any;
const exhausted: HomeworkHelperGateResult = {
  kind: "refused",
  refusal: homeworkHelperDenial(balance({ usedSeconds: 7200, remainingSeconds: 0 })),
};
const unavailablePlan: HomeworkHelperGateResult = {
  kind: "refused",
  refusal: homeworkHelperDenial(
    balance({
      state: "unavailable",
      planId: "free",
      denialReason: "plan_excludes_homework_helper",
      recommendedPlanId: "pro",
      limitSeconds: null,
      remainingSeconds: null,
      resetsAt: null,
    }),
  ),
};
const meterDown: HomeworkHelperGateResult = { kind: "refused", refusal: homeworkHelperMeterUnavailable() };

/** A gate that records what the routes asked it and answers as scripted. */
function scriptedGate(script: Partial<Record<"check" | "open" | "chargeTurn", HomeworkHelperGateResult>> = {}) {
  const calls: Array<{ method: string; args: any }> = [];
  const gate: HomeworkHelperGate = {
    check: async (args) => {
      calls.push({ method: "check", args });
      return script.check ?? allowed;
    },
    open: async (args) => {
      calls.push({ method: "open", args });
      return script.open ?? allowed;
    },
    chargeTurn: async (args) => {
      calls.push({ method: "chargeTurn", args });
      return script.chargeTurn ?? allowed;
    },
    close: async (args) => {
      calls.push({ method: "close", args });
      return usage;
    },
  };
  return { gate, calls };
}

async function appFor(
  gate: HomeworkHelperGate | undefined,
  opts: { db?: any; service?: boolean } = {},
) {
  const app = await buildApp({
    skipAuth: true,
    db: opts.db ?? makeDb(),
    ...(gate ? { homeworkHelperGate: gate } : {}),
  });
  app.addHook("onRequest", async (req) => {
    (req as any).enterpriseContext = opts.service
      ? { actorId: "svc", actorRole: "service", serviceName: "tutor-svc", tenant: { tenantId }, sourceService: "tutor-svc" }
      : { actorId: parentId, actorRole: "parent", tenant: { tenantId, role: "parent" }, sourceService: "test" };
  });
  await app.ready();
  return app;
}

function seedSession(id: string, complete = false) {
  createSessionForTest({
    id,
    learnerId,
    tenantId,
    subject: "math",
    stepState: complete ? { ...initialStepState(), currentStep: "complete" } : initialStepState(),
    events: [{ at: "2026-11-21T00:00:00.000Z", eventType: "start" }],
    problems: [{ id: "p1", prompt: "1/8 + 1/4", attempted: false } as any],
  });
}

afterEach(() => {
  clearHomeworkSessionsForTest();
  defaultHomeworkEventPublisher.clear();
});

describe("creating a homework session", () => {
  const create = (app: any) =>
    app.inject({ method: "POST", url: "/api/homework-sessions", payload: { learnerId, subject: "math" } });

  it("checks the plan, opens the meter for the new session and returns the balance", async () => {
    const { gate, calls } = scriptedGate();
    const app = await appFor(gate);
    const res = await create(app);
    expect(res.statusCode).toBe(201);
    const body = res.json();
    expect(body.homeworkHelper).toEqual(usage);
    expect(calls.map((c) => c.method)).toEqual(["check", "open"]);
    expect(calls[0].args).toMatchObject({ learnerId, tenantId });
    expect(calls[1].args).toMatchObject({ learnerId, tenantId, homeworkSessionId: body.id, surface: "tutor_homework" });
    await app.close();
  });

  it("a plan without Homework Helper is refused before anything is created", async () => {
    const { gate, calls } = scriptedGate({ check: unavailablePlan });
    const db = makeDb();
    const app = await appFor(gate, { db });
    const res = await create(app);
    expect(res.statusCode).toBe(403);
    expect(res.json()).toMatchObject({
      code: "homework_helper_unavailable",
      reason: "plan_excludes_homework_helper",
      recommendedPlanId: "pro",
      locked: true,
    });
    expect(calls.map((c) => c.method)).toEqual(["check"]);
    expect(db.counters.inserts).toBe(0);
    await app.close();
  });

  it("a spent allowance is refused with the reset date", async () => {
    const { gate } = scriptedGate({ check: exhausted });
    const app = await appFor(gate);
    const res = await create(app);
    expect(res.statusCode).toBe(402);
    expect(res.json()).toMatchObject({
      code: "homework_helper_exhausted",
      resetsAt: "2026-12-21T15:00:00.000Z",
      workSaved: true,
    });
    await app.close();
  });

  it("a meter that cannot be opened keeps the session and does not serve the learner", async () => {
    const { gate } = scriptedGate({ open: meterDown });
    const app = await appFor(gate);
    const res = await create(app);
    expect(res.statusCode).toBe(503);
    const body = res.json();
    expect(body).toMatchObject({ code: "homework_helper_meter_unavailable", retryable: true, workSaved: true });
    // The refusal names the session that was kept, so a retry can resume it.
    expect(typeof body.sessionId).toBe("string");
    expect(body.stepState).toBeUndefined();
    await app.close();
  });
});

describe("working in a homework session", () => {
  const actions = [
    { name: "step", url: (id: string) => `/api/homework-sessions/${id}/step`, payload: undefined },
    { name: "focus-check", url: (id: string) => `/api/homework-sessions/${id}/focus-check`, payload: { signals: {} } },
    {
      name: "answer",
      url: (id: string) => `/api/homework-sessions/${id}/answer`,
      payload: { problemId: "p1", response: "3/8" },
    },
  ] as const;

  for (const action of actions) {
    it(`${action.name}: charges the interval and is refused once the allowance is spent`, async () => {
      const ok = scriptedGate();
      const app1 = await appFor(ok.gate);
      seedSession(`hh-${action.name}-ok`);
      const res1 = await app1.inject({
        method: "POST",
        url: action.url(`hh-${action.name}-ok`),
        ...(action.payload ? { payload: action.payload } : {}),
      });
      expect(res1.statusCode).toBe(200);
      expect(ok.calls.map((c) => c.method)).toEqual(["chargeTurn"]);
      expect(ok.calls[0].args).toMatchObject({ learnerId, tenantId, homeworkSessionId: `hh-${action.name}-ok` });
      await app1.close();

      const spent = scriptedGate({ chargeTurn: exhausted });
      const app2 = await appFor(spent.gate);
      seedSession(`hh-${action.name}-spent`);
      const res2 = await app2.inject({
        method: "POST",
        url: action.url(`hh-${action.name}-spent`),
        ...(action.payload ? { payload: action.payload } : {}),
      });
      expect(res2.statusCode).toBe(402);
      expect(res2.json()).toMatchObject({
        code: "homework_helper_exhausted",
        sessionId: `hh-${action.name}-spent`,
        resetsAt: "2026-12-21T15:00:00.000Z",
      });
      await app2.close();
    });

    it(`${action.name}: an unreachable meter stops the action with a retryable 503`, async () => {
      const { gate } = scriptedGate({ chargeTurn: meterDown });
      const app = await appFor(gate);
      seedSession(`hh-${action.name}-down`);
      const res = await app.inject({
        method: "POST",
        url: action.url(`hh-${action.name}-down`),
        ...(action.payload ? { payload: action.payload } : {}),
      });
      expect(res.statusCode).toBe(503);
      expect(res.json()).toMatchObject({ code: "homework_helper_meter_unavailable", retryable: true });
      await app.close();
    });
  }

  it("the answer that spends the last second is recorded and says so", async () => {
    const { gate } = scriptedGate({
      chargeTurn: { kind: "allowed", usage: { ...usage, usedSeconds: 7200, remainingSeconds: 0 }, exhausted: true },
    });
    const app = await appFor(gate);
    seedSession("hh-last-answer");
    const res = await app.inject({
      method: "POST",
      url: "/api/homework-sessions/hh-last-answer/answer",
      payload: { problemId: "p1", response: "3/8" },
    });
    expect(res.statusCode).toBe(200);
    expect(res.json().recorded).toBe(true);
    expect(res.json().homeworkHelper).toMatchObject({
      remainingSeconds: 0,
      exhausted: true,
      resetsAt: "2026-12-21T15:00:00.000Z",
    });
    await app.close();
  });

  it("a finished session is not charged again", async () => {
    const { gate, calls } = scriptedGate();
    const app = await appFor(gate);
    seedSession("hh-finished", true);
    const res = await app.inject({ method: "POST", url: "/api/homework-sessions/hh-finished/step" });
    expect(res.statusCode).toBe(200);
    expect(calls).toEqual([]);
    await app.close();
  });

  it("completion closes the meter and is never blocked by it", async () => {
    const { gate, calls } = scriptedGate({ chargeTurn: meterDown, check: meterDown, open: meterDown });
    const app = await appFor(gate);
    seedSession("hh-complete");
    const res = await app.inject({ method: "POST", url: "/api/homework-sessions/hh-complete/complete" });
    expect(res.statusCode).toBe(200);
    expect(calls.map((c) => c.method)).toEqual(["close"]);
    expect(calls[0].args).toMatchObject({ learnerId, tenantId, homeworkSessionId: "hh-complete" });
    // A repeated completion does not close (or charge) a second time.
    await app.inject({ method: "POST", url: "/api/homework-sessions/hh-complete/complete" });
    expect(calls.length).toBe(1);
    await app.close();
  });
});

describe("uploads and recognition", () => {
  const textBody = { mimeType: "text/plain", learnerId, content: "1/8 + 1/4 = ?" };

  it("upload and extract are checked read-only and refused when the plan or allowance says so", async () => {
    for (const [result, status] of [
      [unavailablePlan, 403],
      [exhausted, 402],
      [meterDown, 503],
    ] as const) {
      for (const route of ["upload", "extract"] as const) {
        const { gate, calls } = scriptedGate({ check: result });
        const app = await appFor(gate);
        seedSession(`hh-${route}-${status}`);
        const res = await app.inject({
          method: "POST",
          url: `/api/homework-sessions/hh-${route}-${status}/${route}`,
          payload: textBody,
        });
        expect(res.statusCode, `${route} ${status}`).toBe(status);
        // Recognition is never charged: only the read-only check is made.
        expect(calls.map((c) => c.method)).toEqual(["check"]);
        await app.close();
      }
    }
  });
});

describe("defaults", () => {
  it("the default gate over a database it cannot read fails closed", async () => {
    // No gate injected: buildApp wires the real one over this stub database,
    // whose plan queries do not behave like Postgres.
    const app = await appFor(undefined);
    const res = await app.inject({
      method: "POST",
      url: "/api/homework-sessions",
      payload: { learnerId, subject: "math" },
    });
    expect(res.statusCode).toBe(503);
    expect(res.json()).toMatchObject({ code: "homework_helper_meter_unavailable", retryable: true });
    await app.close();
  });

  it("a service-to-service caller is not gated", async () => {
    const { gate, calls } = scriptedGate({ check: unavailablePlan, open: meterDown, chargeTurn: exhausted });
    const app = await appFor(gate, { service: true });
    const res = await app.inject({
      method: "POST",
      url: "/api/homework-sessions",
      payload: { learnerId, subject: "math" },
    });
    expect(res.statusCode).toBe(201);
    expect(calls).toEqual([]);
    await app.close();
  });

  it("an instance with no database gets the permissive gate", () => {
    expect(homeworkHelperGateFor(null)).toBe(permissiveHomeworkHelperGate);
    expect(homeworkHelperGateFor({})).not.toBe(permissiveHomeworkHelperGate);
  });
});
