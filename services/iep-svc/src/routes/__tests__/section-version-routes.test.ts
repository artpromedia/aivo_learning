process.env.NODE_ENV = "test";

import { beforeAll, describe, expect, it } from "vitest";
import { setupTestStack, seedIdentity, type TestStack } from "./helpers.js";

let stack: TestStack | null = null;
let skipReason = "";

beforeAll(async () => {
  stack = await setupTestStack();
  if (!stack) skipReason = "AIVO_TEST_DATABASE_URL not set (no reachable Postgres)";
}, 120_000);

async function seedDraftFixtures(stack: TestStack) {
  const { app, db } = stack;
  const identity = await seedIdentity(db);
  const cm = { authorization: `Bearer ${identity.caseManager.token}` };

  const planRes = await app.inject({
    method: "POST",
    url: "/api/iep/plans",
    headers: cm,
    payload: { learnerId: identity.learnerId },
  });
  expect(planRes.statusCode, planRes.body).toBe(201);
  const planId = planRes.json().id as string;

  const verRes = await app.inject({
    method: "POST",
    url: `/api/iep/plans/${planId}/versions`,
    headers: cm,
    payload: { reason: "initial" },
  });
  expect(verRes.statusCode, verRes.body).toBe(201);
  const versionId = verRes.json().id as string;

  const goalRes = await app.inject({
    method: "POST",
    url: `/api/iep/versions/${versionId}/goals`,
    headers: cm,
    payload: {
      statement: "Original goal statement",
      domain: "reading",
      baselineStatement: "Reads 40 wpm",
      targetStatement: "Reads 80 wpm",
    },
  });
  expect(goalRes.statusCode, goalRes.body).toBe(201);
  const goal = goalRes.json() as { id: string; updatedAt: string; statement: string };

  const plRes = await app.inject({
    method: "POST",
    url: `/api/iep/versions/${versionId}/present-levels`,
    headers: cm,
    payload: {
      area: "reading",
      narrative: "Original present level narrative",
    },
  });
  expect(plRes.statusCode, plRes.body).toBe(201);
  const presentLevel = plRes.json() as { id: string; updatedAt: string; narrative: string };

  return { app, cm, planId, versionId, goal, presentLevel };
}

describe("F2: IEP section PATCH schemas preserve expectedVersion and reject stale body tokens", () => {
  it("returns 409 STALE_VERSION and leaves the row unchanged on a stale body token for goal and present-level PATCH", async (ctx) => {
    if (!stack) return ctx.skip(skipReason);
    const { app, cm, goal, presentLevel, versionId } = await seedDraftFixtures(stack);
    const staleToken = "2020-01-01T00:00:00.000Z";

    // Goal PATCH with stale body expectedVersion -> 409 STALE_VERSION
    const staleGoal = await app.inject({
      method: "PATCH",
      url: `/api/iep/goals/${goal.id}`,
      headers: cm,
      payload: {
        statement: "Stale goal overwrite",
        expectedVersion: staleToken,
      },
    });
    expect(staleGoal.statusCode, staleGoal.body).toBe(409);
    expect(staleGoal.json()).toMatchObject({ code: "STALE_VERSION" });

    const goalAfter = await app.inject({
      method: "GET",
      url: `/api/iep/goals/${goal.id}`,
      headers: cm,
    });
    expect(goalAfter.statusCode).toBe(200);
    expect(goalAfter.json().statement).toBe("Original goal statement");

    // Present-level PATCH with stale body expectedVersion -> 409 STALE_VERSION
    const stalePl = await app.inject({
      method: "PATCH",
      url: `/api/iep/present-levels/${presentLevel.id}`,
      headers: cm,
      payload: {
        narrative: "Stale present-level overwrite",
        expectedVersion: staleToken,
      },
    });
    expect(stalePl.statusCode, stalePl.body).toBe(409);
    expect(stalePl.json()).toMatchObject({ code: "STALE_VERSION" });

    const plListAfter = await app.inject({
      method: "GET",
      url: `/api/iep/versions/${versionId}/present-levels`,
      headers: cm,
    });
    expect(plListAfter.statusCode).toBe(200);
    const plRow = (plListAfter.json() as Array<{ id: string; narrative: string }>).find((r) => r.id === presentLevel.id);
    expect(plRow?.narrative).toBe("Original present level narrative");

    // Matching body expectedVersion succeeds
    const okGoal = await app.inject({
      method: "PATCH",
      url: `/api/iep/goals/${goal.id}`,
      headers: cm,
      payload: {
        statement: "Updated goal statement",
        expectedVersion: goal.updatedAt,
      },
    });
    expect(okGoal.statusCode, okGoal.body).toBe(200);
    expect(okGoal.json().statement).toBe("Updated goal statement");

    const okPl = await app.inject({
      method: "PATCH",
      url: `/api/iep/present-levels/${presentLevel.id}`,
      headers: cm,
      payload: {
        narrative: "Updated present level narrative",
        expectedVersion: presentLevel.updatedAt,
      },
    });
    expect(okPl.statusCode, okPl.body).toBe(200);
    expect(okPl.json().narrative).toBe("Updated present level narrative");
  });
});
