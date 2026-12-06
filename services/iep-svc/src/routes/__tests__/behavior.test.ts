process.env.NODE_ENV = "test";

import { beforeAll, describe, expect, it } from "vitest";
import { setupTestStack, seedIdentity, type TestStack } from "./helpers.js";

let stack: TestStack | null = null;
let skipReason = "";

beforeAll(async () => {
  stack = await setupTestStack();
  if (!stack) skipReason = "AIVO_TEST_DATABASE_URL not set (no reachable Postgres)";
}, 120_000);

describe("behavior records (DV9, DB-06, D6)", () => {
  it("plans replace the current one; events, sessions and incidents append; no restraint or function field is accepted", async (ctx) => {
    if (!stack) return ctx.skip(skipReason);
    const { app, db } = stack;
    const identity = await seedIdentity(db);
    const base = `/api/iep/learners/${identity.learnerId}/behavior`;
    const auth = { authorization: `Bearer ${identity.caseManager.token}` };
    const post = (path: string, payload: unknown) => app.inject({ method: "POST", url: `${base}${path}`, headers: auth, payload: payload as object });

    const p1 = await post("/plan", { targetBehaviors: ["leaves seat"], replacementBehaviors: ["asks for a break card"], crisisPlanRef: "team-doc-1" });
    expect(p1.statusCode, p1.body).toBe(201);
    const p2 = await post("/plan", { targetBehaviors: ["leaves seat", "pushes materials"] });
    expect(p2.statusCode, p2.body).toBe(201);
    expect(p2.json().retiredPlanIds).toEqual([p1.json().id]);
    expect((await post("/plan", { targetBehaviors: ["x"], restraint: "prone" })).statusCode).toBe(400);
    expect((await post("/plan", { targetBehaviors: [] })).statusCode).toBe(400);
    const current = await app.inject({ method: "GET", url: `${base}/plan`, headers: auth });
    expect(current.json().plan.id).toBe(p2.json().id);
    expect(current.json().plan.ownedByTeam).toBe(true);

    const now = new Date().toISOString();
    const ev = await post("/events", { antecedent: "task given", behavior: "left seat", consequence: "redirected", setting: "school", observedAt: now, behaviorPlanId: p2.json().id });
    expect(ev.statusCode, ev.body).toBe(201);
    expect((await post("/events", { antecedent: "a", behavior: "b", consequence: "c", setting: "school", observedAt: now, function: "escape" })).statusCode).toBe(400);
    const fix = await post("/events", { antecedent: "task given", behavior: "left seat twice", consequence: "redirected", setting: "school", observedAt: now, correctsId: ev.json().id });
    expect(fix.statusCode, fix.body).toBe(201);
    expect((await post("/events", { antecedent: "a", behavior: "b", consequence: "c", setting: "school", observedAt: now, correctsId: ev.json().id })).statusCode).toBe(409);

    const later = new Date(Date.now() + 60_000).toISOString();
    expect((await post("/sessions", { kind: "frequency", targetBehaviorRef: "leaves seat", startedAt: now, endedAt: later, count: 3 })).statusCode).toBe(201);
    expect((await post("/sessions", { kind: "frequency", targetBehaviorRef: "leaves seat", startedAt: now, endedAt: later, durationSeconds: 30 })).statusCode).toBe(400);
    expect((await post("/sessions", { kind: "interval", targetBehaviorRef: "on task", startedAt: now, endedAt: later, intervals: [true, false, true] })).statusCode).toBe(201);
    const inc = await post("/incidents", { occurredAt: now, description: "Pushed materials off the desk; team crisis plan followed." });
    expect(inc.statusCode, inc.body).toBe(201);

    const outsider = await seedIdentity(db);
    expect((await app.inject({ method: "GET", url: `${base}/incidents`, headers: { authorization: `Bearer ${outsider.caseManager.token}` } })).statusCode).toBe(403);
    const events = await app.inject({ method: "GET", url: `${base}/events`, headers: auth });
    expect(events.json().events).toHaveLength(2);
    expect((await app.inject({ method: "GET", url: `${base}/sessions`, headers: auth })).json().sessions).toHaveLength(2);
  });
});
