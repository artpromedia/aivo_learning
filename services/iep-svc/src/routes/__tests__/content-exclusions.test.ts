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

describe("team content exclusions (DV18, DB-14)", () => {
  it("the case manager records IEP/504 exclusions against a plan, supersedes a parent's, and never clears the family's", async (ctx) => {
    if (!stack) return ctx.skip(skipReason);
    const { app, db } = stack;
    const identity = await seedIdentity(db);
    const cm = { authorization: `Bearer ${identity.caseManager.token}` };
    const mkPlan = async (planType?: string) => {
      const res = await app.inject({ method: "POST", url: "/api/iep/plans", headers: cm, payload: { learnerId: identity.learnerId, ...(planType ? { planType } : {}) } });
      expect(res.statusCode, res.body).toBe(201);
      return res.json().id as string;
    };
    const iep = await mkPlan();
    const s504 = await mkPlan("section_504");
    const mtss = await mkPlan("mtss_tier2");
    await db.execute(sql`UPDATE learners SET support_profile = ${JSON.stringify({ version: 1, learnerId: identity.learnerId, healthSafety: { seizurePlanOnFile: false, checkWhenUnresponsive: false }, contentExclusions: [], provenance: {} })}::jsonb, support_profile_version = 1, support_profile_updated_at = now() WHERE id = ${identity.learnerId}`);
    const url = (topic: string) => `/api/iep/learners/${identity.learnerId}/content-exclusions/${topic}`;

    await db.execute(sql`INSERT INTO learner_whole_learner_exclusions (tenant_id, learner_id, topic, source, set_by) VALUES (${identity.tenantId}, ${identity.learnerId}, 'death_and_grief', 'parent', ${identity.guardian.id})`);
    const over = await app.inject({ method: "PUT", url: url("death_and_grief"), headers: cm, payload: { planId: iep } });
    expect(over.statusCode, over.body).toBe(201);
    expect(over.json()).toMatchObject({ source: "iep_team", planRef: iep, supersededParent: true });
    const again = await app.inject({ method: "PUT", url: url("death_and_grief"), headers: cm, payload: { planId: iep } });
    expect(again.json().changed).toBe(false);

    const via504 = await app.inject({ method: "PUT", url: url("body_and_weight"), headers: cm, payload: { planId: s504 } });
    expect(via504.statusCode, via504.body).toBe(201);
    expect(via504.json().source).toBe("504_team");
    expect((await app.inject({ method: "PUT", url: url("body_and_weight"), headers: cm, payload: { planId: mtss } })).statusCode).toBe(409);
    const mt = await app.inject({ method: "PUT", url: url("family_structure"), headers: cm, payload: { planId: mtss } });
    expect(mt.statusCode).toBe(409);
    expect(mt.json().error).toBe("not_a_team_plan");

    await db.execute(sql`INSERT INTO learner_whole_learner_exclusions (tenant_id, learner_id, topic, source, set_by) VALUES (${identity.tenantId}, ${identity.learnerId}, 'family_structure', 'parent', ${identity.guardian.id})`);
    const famClear = await app.inject({ method: "DELETE", url: url("family_structure"), headers: cm, payload: { planId: iep } });
    expect(famClear.statusCode).toBe(409);
    expect(famClear.json().error).toBe("set_by_parent");
    expect((await app.inject({ method: "DELETE", url: url("body_and_weight"), headers: cm, payload: { planId: s504 } })).statusCode).toBe(200);
    expect((await app.inject({ method: "PUT", url: url("body_and_weight"), headers: { authorization: `Bearer ${identity.guardian.token}` }, payload: { planId: iep } })).statusCode).toBe(403);

    const list = await app.inject({ method: "GET", url: `/api/iep/learners/${identity.learnerId}/content-exclusions`, headers: cm });
    expect(list.statusCode, list.body).toBe(200);
    expect(Object.fromEntries(list.json().exclusions.map((e: any) => [e.topic, e.source]))).toEqual({ death_and_grief: "iep_team", family_structure: "parent" });
    const prof: any = await db.execute(sql`SELECT support_profile->'contentExclusions' AS ex, support_profile->'provenance'->'contentExclusions'->>'recordedByRole' AS role, support_profile_version AS v FROM learners WHERE id = ${identity.learnerId}`);
    const p0 = (prof.rows ?? prof)[0];
    expect(p0.ex).toEqual([{ topic: "death_and_grief", source: "iep_team" }, { topic: "family_structure", source: "parent" }]);
    expect(p0.role).toBe("case_manager");
    expect(Number(p0.v)).toBe(4);
    const notes: any = await db.execute(sql`SELECT type, parent_id FROM parent_notifications WHERE learner_id = ${identity.learnerId} ORDER BY created_at, type`);
    const noteRows = notes.rows ?? notes;
    expect(noteRows.map((n: any) => n.type)).toEqual(["content_exclusion_team_set", "content_exclusion_team_set", "content_exclusion_team_cleared"]);
    expect(noteRows.every((n: any) => n.parent_id === identity.guardian.id)).toBe(true);
    const events: any = await db.execute(sql`SELECT payload->>'source' AS source, payload->>'change' AS change FROM adaptive_event_outbox WHERE learner_id = ${identity.learnerId} AND event_type = 'learner.content_exclusion.changed' ORDER BY created_at`);
    expect((events.rows ?? events).map((e: any) => `${e.change}:${e.source}`)).toEqual(["set:iep_team", "set:504_team", "cleared:504_team"]);
  });
});
