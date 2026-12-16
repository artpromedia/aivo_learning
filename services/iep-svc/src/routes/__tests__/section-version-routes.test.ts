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

  const accRes = await app.inject({
    method: "POST",
    url: `/api/iep/versions/${versionId}/accommodations`,
    headers: cm,
    payload: {
      name: "Extended time",
      description: "Original accommodation description",
    },
  });
  expect(accRes.statusCode, accRes.body).toBe(201);
  const accommodation = accRes.json() as { id: string; updatedAt: string; description: string };

  return { app, cm, planId, versionId, goal, presentLevel, accommodation };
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

describe("F3: concurrent IEP section PATCH saves with the same token serialize atomically", () => {
  it("goals PATCH: two concurrent saves with the same token yield one 200 and one 409 STALE_VERSION, keeping the winner", async (ctx) => {
    if (!stack) return ctx.skip(skipReason);
    const { app, cm, goal } = await seedDraftFixtures(stack);

    const [resA, resB] = await Promise.all([
      app.inject({
        method: "PATCH",
        url: `/api/iep/goals/${goal.id}`,
        headers: cm,
        payload: { statement: "Concurrent goal save A", expectedVersion: goal.updatedAt },
      }),
      app.inject({
        method: "PATCH",
        url: `/api/iep/goals/${goal.id}`,
        headers: cm,
        payload: { statement: "Concurrent goal save B", expectedVersion: goal.updatedAt },
      }),
    ]);

    const statuses = [resA.statusCode, resB.statusCode].sort();
    expect(statuses).toEqual([200, 409]);

    const winner = resA.statusCode === 200 ? resA : resB;
    const loser = resA.statusCode === 409 ? resA : resB;
    const winnerStatement = winner === resA ? "Concurrent goal save A" : "Concurrent goal save B";

    expect(loser.json()).toMatchObject({
      code: "STALE_VERSION",
      currentVersion: winner.json().updatedAt,
      updatedAt: winner.json().updatedAt,
    });

    const persisted = await app.inject({
      method: "GET",
      url: `/api/iep/goals/${goal.id}`,
      headers: cm,
    });
    expect(persisted.statusCode).toBe(200);
    expect(persisted.json().statement).toBe(winnerStatement);
  });

  it("present-levels PATCH: two concurrent saves with the same token yield one 200 and one 409 STALE_VERSION, keeping the winner", async (ctx) => {
    if (!stack) return ctx.skip(skipReason);
    const { app, cm, presentLevel, versionId } = await seedDraftFixtures(stack);

    const [resA, resB] = await Promise.all([
      app.inject({
        method: "PATCH",
        url: `/api/iep/present-levels/${presentLevel.id}`,
        headers: cm,
        payload: { narrative: "Concurrent PLAAFP save A", expectedVersion: presentLevel.updatedAt },
      }),
      app.inject({
        method: "PATCH",
        url: `/api/iep/present-levels/${presentLevel.id}`,
        headers: cm,
        payload: { narrative: "Concurrent PLAAFP save B", expectedVersion: presentLevel.updatedAt },
      }),
    ]);

    const statuses = [resA.statusCode, resB.statusCode].sort();
    expect(statuses).toEqual([200, 409]);

    const winner = resA.statusCode === 200 ? resA : resB;
    const loser = resA.statusCode === 409 ? resA : resB;
    const winnerNarrative = winner === resA ? "Concurrent PLAAFP save A" : "Concurrent PLAAFP save B";

    expect(loser.json()).toMatchObject({
      code: "STALE_VERSION",
      currentVersion: winner.json().updatedAt,
      updatedAt: winner.json().updatedAt,
    });

    const listRes = await app.inject({
      method: "GET",
      url: `/api/iep/versions/${versionId}/present-levels`,
      headers: cm,
    });
    expect(listRes.statusCode).toBe(200);
    const persisted = (listRes.json() as Array<{ id: string; narrative: string }>).find((r) => r.id === presentLevel.id);
    expect(persisted?.narrative).toBe(winnerNarrative);
  });

  it("support PATCH (accommodations): two concurrent saves with the same token yield one 200 and one 409 STALE_VERSION, keeping the winner", async (ctx) => {
    if (!stack) return ctx.skip(skipReason);
    const { app, cm, accommodation, versionId } = await seedDraftFixtures(stack);

    const [resA, resB] = await Promise.all([
      app.inject({
        method: "PATCH",
        url: `/api/iep/accommodations/${accommodation.id}`,
        headers: cm,
        payload: { description: "Concurrent accommodation save A", expectedVersion: accommodation.updatedAt },
      }),
      app.inject({
        method: "PATCH",
        url: `/api/iep/accommodations/${accommodation.id}`,
        headers: cm,
        payload: { description: "Concurrent accommodation save B", expectedVersion: accommodation.updatedAt },
      }),
    ]);

    const statuses = [resA.statusCode, resB.statusCode].sort();
    expect(statuses).toEqual([200, 409]);

    const winner = resA.statusCode === 200 ? resA : resB;
    const loser = resA.statusCode === 409 ? resA : resB;
    const winnerDescription = winner === resA ? "Concurrent accommodation save A" : "Concurrent accommodation save B";

    expect(loser.json()).toMatchObject({
      code: "STALE_VERSION",
      currentVersion: winner.json().updatedAt,
      updatedAt: winner.json().updatedAt,
    });

    const listRes = await app.inject({
      method: "GET",
      url: `/api/iep/versions/${versionId}/accommodations`,
      headers: cm,
    });
    expect(listRes.statusCode).toBe(200);
    const persisted = (listRes.json() as Array<{ id: string; description: string }>).find((r) => r.id === accommodation.id);
    expect(persisted?.description).toBe(winnerDescription);
  });
});
