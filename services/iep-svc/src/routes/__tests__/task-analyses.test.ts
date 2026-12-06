process.env.NODE_ENV = "test";

import { beforeAll, describe, expect, it } from "vitest";
import { setupTestStack, seedIdentity, type TestStack } from "./helpers.js";

let stack: TestStack | null = null;
let skipReason = "";

beforeAll(async () => {
  stack = await setupTestStack();
  if (!stack) skipReason = "AIVO_TEST_DATABASE_URL not set (no reachable Postgres)";
}, 120_000);

describe("task analyses (DV9, DB-05)", () => {
  it("the case manager creates an analysis with ordered steps, a trial names a step, and retiring hides it", async (ctx) => {
    if (!stack) return ctx.skip(skipReason);
    const { app, db } = stack;
    const identity = await seedIdentity(db);
    const base = `/api/iep/learners/${identity.learnerId}/task-analyses`;
    const auth = (t: string) => ({ authorization: `Bearer ${t}` });
    const created = await app.inject({
      method: "POST",
      url: base,
      headers: auth(identity.caseManager.token),
      payload: { title: "Wash hands", chaining: "backward", steps: [{ description: "Turn on water" }, { description: "Soap" }, { description: "Rinse", masteryCriterion: "3 of 3 independent" }] },
    });
    expect(created.statusCode, created.body).toBe(201);
    const ta = created.json();
    expect(ta.steps.map((s: any) => s.position)).toEqual([1, 2, 3]);
    expect((await app.inject({ method: "POST", url: base, headers: auth(identity.caseManager.token), payload: { title: "x", chaining: "sideways", steps: [{ description: "a" }] } })).statusCode).toBe(400);
    const outsider = await seedIdentity(db);
    expect((await app.inject({ method: "POST", url: base, headers: auth(outsider.caseManager.token), payload: { title: "x", chaining: "forward", steps: [{ description: "a" }] } })).statusCode).toBe(403);

    const trial = await app.inject({
      method: "POST",
      url: `/api/iep/learners/${identity.learnerId}/trials`,
      headers: auth(identity.caseManager.token),
      payload: { trials: [{ sessionId: "ta-1", trialIndex: 0, promptLevel: "verbal", response: "correct", setting: "school", source: "learner_response", taskAnalysisStepId: ta.steps[2].id }] },
    });
    expect(trial.statusCode, trial.body).toBe(201);

    const list = await app.inject({ method: "GET", url: base, headers: auth(identity.caseManager.token) });
    expect(list.statusCode, list.body).toBe(200);
    expect(list.json().taskAnalyses).toHaveLength(1);
    const retire = await app.inject({ method: "POST", url: `${base}/${ta.id}/retire`, headers: auth(identity.caseManager.token) });
    expect(retire.statusCode, retire.body).toBe(200);
    expect((await app.inject({ method: "POST", url: `${base}/${ta.id}/retire`, headers: auth(identity.caseManager.token) })).statusCode).toBe(404);
    expect((await app.inject({ method: "GET", url: base, headers: auth(identity.caseManager.token) })).json().taskAnalyses).toHaveLength(0);
  });
});
