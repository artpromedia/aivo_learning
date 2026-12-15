process.env.NODE_ENV = "test";

import { beforeAll, expect, it } from "vitest";
import { createDraftVersion, seedIdentity, setupTestStack, type TestStack } from "./helpers.js";
import { allServingSkillEntries } from "../../lib/serving-skills.js";

let stack: TestStack | null = null;
beforeAll(async () => { stack = await setupTestStack(); }, 120_000);

it("accepts valid objective links, rejects malformed elements and reads the saved links back", async (ctx) => {
  if (!stack) return ctx.skip("No test Postgres configured");
  const { app, db } = stack;
  const identity = await seedIdentity(db);
  const headers = { authorization: `Bearer ${identity.caseManager.token}` };
  const versionId = await createDraftVersion(app, identity.caseManager.token, identity.planId!);
  const goal = await app.inject({
    method: "POST", url: `/api/iep/versions/${versionId}/goals`, headers,
    payload: { statement: "Read a passage", domain: "reading", baselineStatement: "One paragraph", targetStatement: "Two paragraphs" },
  });
  expect(goal.statusCode, goal.body).toBe(201);
  const url = `/api/iep/goals/${goal.json().id}/objectives`;
  const versionUrl = `/api/iep/versions/${versionId}`;
  const hash = async () => (await app.inject({ method: "GET", url: versionUrl, headers })).json().contentHash;
  const before = await hash();
  const objective = { statement: "Read the first paragraph", sequence: 1, criterion: "90% accuracy" };
  const post = (payload: object) => app.inject({ method: "POST", url, headers, payload: { ...objective, ...payload } });
  expect((await post({ skillRefs: [{ skillId: "read" }] })).statusCode).toBe(400);
  expect((await post({ skillRefs: [{ skillGraphId: "aivo-core", skillId: "read" }] })).statusCode).toBe(400);
  expect((await post({ standardRefs: [{ framework: "CCSS", code: "" }] })).statusCode).toBe(400);
  expect(await hash()).toBe(before);
  const serving = allServingSkillEntries()[0]!;
  const links = {
    skillRefs: [{ skillGraphId: serving.skillGraphId, skillId: serving.skillId }],
    standardRefs: [{ framework: "CCSS", code: "RL.1.1", description: "Reading" }],
  };
  const created = await post(links);
  expect(created.statusCode, created.body).toBe(201);
  expect(created.json()).toMatchObject(links);
  expect(await hash()).not.toBe(before);
  const listed = await app.inject({ method: "GET", url, headers });
  expect(listed.json()).toEqual([expect.objectContaining(links)]);
  const noLinks = await post({ sequence: 2 });
  expect(noLinks.statusCode, noLinks.body).toBe(201);
  expect(noLinks.json()).toMatchObject({ skillRefs: [], standardRefs: [] });
});
