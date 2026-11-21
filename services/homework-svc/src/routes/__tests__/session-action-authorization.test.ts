/**
 * R12 (2026-09-17 recheck): /:id/step, /:id/focus-check and /:id/complete
 * previously loaded a session by ID and acted without requireLearnerAccess —
 * an authenticated caller holding a foreign session ID could advance, probe
 * or complete another learner's homework session. These tests pin the fix:
 * every session action authorizes the caller against the session's learner
 * (same rule as /answer), and completion is idempotent so a retry cannot
 * publish the mastery event twice.
 */
import { afterEach, describe, expect, it } from "vitest";
import { learners } from "@aivo/db";
import { buildApp } from "../../server.js";
import { initialStepState } from "../../services/homework-step-engine.js";
import {
  clearHomeworkSessionsForTest,
  createSessionForTest,
} from "../homework-sessions.js";
import { defaultHomeworkEventPublisher } from "../../lib/homework-events.js";
// These suites stub the database, so the plan cannot be resolved: they
// exercise the routes with the Homework Helper gate open. The gate itself
// is covered by homework-helper-gate.test.ts.
import { permissiveHomeworkHelperGate } from "../../lib/homework-helper.js";

const learnerId = "11111111-1111-1111-1111-111111111111";
const parentId = "33333333-3333-3333-3333-333333333333";
const tenantId = "00000000-0000-0000-0000-000000000001";
const foreignTenantId = "00000000-0000-0000-0000-000000000002";

/**
 * One learners row; every other table (the relationship resolver's grants,
 * links and seats) answers empty, so an unrelated caller has no relationship.
 */
function makeDb() {
  const learnerRow = [{ id: learnerId, userId: "u", parentId, tenantId }];
  return {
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
      return {
        values() {
          const done = { returning: async () => [{ id: "row" }] };
          // IX04: the completion's LMS outbox enqueue (onConflictDoNothing).
          return { ...done, onConflictDoNothing: () => done };
        },
      };
    },
    // IX04: completion runs in a transaction (session write + LMS outbox row).
    async transaction(fn: (tx: unknown) => Promise<unknown>) {
      return fn(this);
    },
  } as any;
}

function appWithActor(actor: { actorId: string; role: string; tenantId: string }) {
  return buildApp({ skipAuth: true, homeworkHelperGate: permissiveHomeworkHelperGate, db: makeDb() }).then(async (app) => {
    app.addHook("onRequest", async (req) => {
      (req as any).enterpriseContext = {
        actorId: actor.actorId,
        actorRole: actor.role,
        tenant: { tenantId: actor.tenantId, role: actor.role },
        sourceService: "test",
      };
    });
    await app.ready();
    return app;
  });
}

function seedSession(id: string) {
  createSessionForTest({
    id,
    learnerId,
    tenantId,
    subject: "math",
    stepState: initialStepState(),
    events: [{ at: "2026-09-17T00:00:00.000Z", eventType: "start" }],
    problems: [],
  });
}

afterEach(() => {
  clearHomeworkSessionsForTest();
  defaultHomeworkEventPublisher.clear();
});

describe("homework session actions require learner authorization (R12)", () => {
  const actions = [
    { name: "step", url: (id: string) => `/api/homework-sessions/${id}/step`, payload: undefined },
    {
      name: "focus-check",
      url: (id: string) => `/api/homework-sessions/${id}/focus-check`,
      payload: { signals: {} },
    },
    { name: "complete", url: (id: string) => `/api/homework-sessions/${id}/complete`, payload: undefined },
  ] as const;

  for (const action of actions) {
    it(`${action.name}: same-tenant unrelated parent with the session ID is forbidden`, async () => {
      // A parent in the SAME tenant who is neither this learner's parent nor
      // the learner: session-ID possession must not grant access.
      const app = await appWithActor({
        actorId: "99999999-9999-9999-9999-999999999999",
        role: "parent",
        tenantId,
      });
      const sessionId = `session-r12-${action.name}-same-tenant`;
      seedSession(sessionId);
      const res = await app.inject({
        method: "POST",
        url: action.url(sessionId),
        ...(action.payload ? { payload: action.payload } : {}),
      });
      expect(res.statusCode).toBe(403);
      await app.close();
    });

    it(`${action.name}: cross-tenant caller with the session ID is forbidden`, async () => {
      const app = await appWithActor({
        actorId: "88888888-8888-8888-8888-888888888888",
        role: "teacher",
        tenantId: foreignTenantId,
      });
      const sessionId = `session-r12-${action.name}-cross-tenant`;
      seedSession(sessionId);
      const res = await app.inject({
        method: "POST",
        url: action.url(sessionId),
        ...(action.payload ? { payload: action.payload } : {}),
      });
      expect(res.statusCode).toBe(403);
      await app.close();
    });

    it(`${action.name}: the learner's own parent is allowed`, async () => {
      const app = await appWithActor({ actorId: parentId, role: "parent", tenantId });
      const sessionId = `session-r12-${action.name}-authorized`;
      seedSession(sessionId);
      const res = await app.inject({
        method: "POST",
        url: action.url(sessionId),
        ...(action.payload ? { payload: action.payload } : {}),
      });
      expect(res.statusCode).toBe(200);
      await app.close();
    });
  }

  it("forbidden responses carry no session state or learner metadata", async () => {
    const app = await appWithActor({
      actorId: "99999999-9999-9999-9999-999999999999",
      role: "parent",
      tenantId,
    });
    const sessionId = "session-r12-no-metadata";
    seedSession(sessionId);
    const res = await app.inject({
      method: "POST",
      url: `/api/homework-sessions/${sessionId}/complete`,
    });
    expect(res.statusCode).toBe(403);
    const body = res.json();
    expect(Object.keys(body)).toEqual(["error"]);
    expect(JSON.stringify(body)).not.toContain(learnerId);
    expect(JSON.stringify(body)).not.toContain("stepState");
    await app.close();
  });

  it("complete is idempotent: a retry returns the same state and publishes once", async () => {
    const app = await appWithActor({ actorId: parentId, role: "parent", tenantId });
    const sessionId = "session-r12-idempotent-complete";
    seedSession(sessionId);

    const first = await app.inject({ method: "POST", url: `/api/homework-sessions/${sessionId}/complete` });
    expect(first.statusCode).toBe(200);
    expect(first.json().stepState.currentStep).toBe("complete");
    const publishedAfterFirst = defaultHomeworkEventPublisher.published.length;
    expect(publishedAfterFirst).toBe(1);

    const second = await app.inject({ method: "POST", url: `/api/homework-sessions/${sessionId}/complete` });
    expect(second.statusCode).toBe(200);
    expect(second.json().stepState.currentStep).toBe("complete");
    expect(defaultHomeworkEventPublisher.published.length).toBe(publishedAfterFirst);
    await app.close();
  });
});
