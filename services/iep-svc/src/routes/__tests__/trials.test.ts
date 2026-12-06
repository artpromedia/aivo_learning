process.env.NODE_ENV = "test";

import { beforeAll, describe, expect, it } from "vitest";
import { setupTestStack, seedIdentity, type TestStack } from "./helpers.js";

let stack: TestStack | null = null;
let skipReason = "";

beforeAll(async () => {
  stack = await setupTestStack();
  if (!stack) skipReason = "AIVO_TEST_DATABASE_URL not set (no reachable Postgres)";
}, 120_000);

describe("trial records (DV9, DB-04)", () => {
  it("implementers record trials; the database derives evidence kind; duplicates and non-team callers are refused", async (ctx) => {
    if (!stack) return ctx.skip(skipReason);
    const { app, db } = stack;
    const identity = await seedIdentity(db);
    const url = `/api/iep/learners/${identity.learnerId}/trials`;
    const post = (token: string, trials: unknown[]) =>
      app.inject({ method: "POST", url, headers: { authorization: `Bearer ${token}` }, payload: { trials } });
    const base = { sessionId: "s-1", setting: "school", response: "correct" };
    const res = await post(identity.caseManager.token, [
      { ...base, trialIndex: 0, promptLevel: "independent", source: "learner_response" },
      { ...base, trialIndex: 1, promptLevel: "gestural", source: "learner_response" },
      { ...base, trialIndex: 2, promptLevel: "independent", source: "adult_observation" },
    ]);
    expect(res.statusCode, res.body).toBe(201);
    const kinds = res.json().trials.sort((a: any, b: any) => a.trialIndex - b.trialIndex).map((t: any) => t.evidenceKind);
    expect(kinds).toEqual(["accuracy", "prompt_level", "observational"]);

    const dup = await post(identity.caseManager.token, [{ ...base, trialIndex: 0, promptLevel: "independent", source: "learner_response" }]);
    expect(dup.statusCode, dup.body).toBe(409);
    const bad = await post(identity.caseManager.token, [{ ...base, trialIndex: 5, promptLevel: "forced", source: "learner_response" }]);
    expect(bad.statusCode).toBe(400);
    const outsider = await seedIdentity(db);
    expect((await post(outsider.caseManager.token, [{ ...base, trialIndex: 9, promptLevel: "independent", source: "learner_response" }])).statusCode).toBe(403);

    const list = await app.inject({ method: "GET", url, headers: { authorization: `Bearer ${identity.caseManager.token}` } });
    expect(list.statusCode, list.body).toBe(200);
    expect(list.json().trials).toHaveLength(3);
    expect(list.json().trials.every((t: any) => t.recordedBy === identity.caseManager.id && t.recorderRole === "teacher")).toBe(true);
  });
});
