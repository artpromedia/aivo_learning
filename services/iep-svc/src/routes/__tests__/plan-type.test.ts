process.env.NODE_ENV = "test";

import { beforeAll, describe, expect, it } from "vitest";
import { sql } from "drizzle-orm";
import { createDraftVersion, setupTestStack, seedIdentity, type TestStack } from "./helpers.js";

let stack: TestStack | null = null;
let skipReason = "";

beforeAll(async () => {
  stack = await setupTestStack();
  if (!stack) skipReason = "AIVO_TEST_DATABASE_URL not set (no reachable Postgres)";
}, 120_000);

describe("plan types (DV10, DB-09)", () => {
  it("a plan is an IEP by default, can be created as a 504 or MTSS plan, and an unknown type is refused", async (ctx) => {
    if (!stack) return ctx.skip(skipReason);
    const { app, db } = stack;
    const identity = await seedIdentity(db);
    const create = (payload: Record<string, unknown>) =>
      app.inject({
        method: "POST",
        url: "/api/iep/plans",
        headers: { authorization: `Bearer ${identity.caseManager.token}` },
        payload: { learnerId: identity.learnerId, ...payload },
      });
    const iep = await create({});
    expect(iep.statusCode, iep.body).toBe(201);
    const s504 = await create({ planType: "section_504" });
    expect(s504.statusCode, s504.body).toBe(201);
    expect((await create({ planType: "gifted_plan" })).statusCode).toBe(400);
    const rows: any = await db.execute(sql`SELECT id, plan_type FROM sped_iep_plans WHERE id IN (${iep.json().id}, ${s504.json().id})`);
    const types = Object.fromEntries(((rows.rows ?? rows) as any[]).map((r) => [r.id, r.plan_type]));
    expect(types[iep.json().id]).toBe("iep");
    expect(types[s504.json().id]).toBe("section_504");
  });
  it("a 504 plan refuses annual goals; MTSS plans take goals for progress monitoring", async (ctx) => {
    if (!stack) return ctx.skip(skipReason);
    const { app, db } = stack;
    const identity = await seedIdentity(db);
    const token = identity.caseManager.token;
    const mk = async (planType: string) => {
      const res = await app.inject({ method: "POST", url: "/api/iep/plans", headers: { authorization: `Bearer ${token}` }, payload: { learnerId: identity.learnerId, planType } });
      expect(res.statusCode, res.body).toBe(201);
      return createDraftVersion(app, token, res.json().id);
    };
    const goal = (versionId: string) =>
      app.inject({ method: "POST", url: `/api/iep/versions/${versionId}/goals`, headers: { authorization: `Bearer ${token}` }, payload: { statement: "Reads 60 wpm", domain: "reading", baselineStatement: "b", targetStatement: "t" } });
    const on504 = await goal(await mk("section_504"));
    expect(on504.statusCode).toBe(409);
    expect(on504.json().code).toBe("no_goals_on_504_plan");
    const onMtss = await goal(await mk("mtss_tier2"));
    expect(onMtss.statusCode, onMtss.body).toBe(201);
  });
});
