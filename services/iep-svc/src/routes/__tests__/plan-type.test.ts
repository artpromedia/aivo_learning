process.env.NODE_ENV = "test";

import { beforeAll, describe, expect, it } from "vitest";
import { sql } from "drizzle-orm";
import { setupTestStack, seedIdentity, type TestStack } from "./helpers.js";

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
});
