process.env.NODE_ENV = "test";

/**
 * DV2-11 (SE-03): Real-Postgres hermetic tests covering:
 *  (1) Authorized author receives the serving skill list and every picked ref is accepted on write.
 *  (2) Typed unknown refs like `aivo-core` are refused (400 `invalid_skill_refs`) on new goals/objectives,
 *      while an already-stored legacy ref sent back unchanged is accepted on PATCH.
 *  (3) Seam test: a goal carrying a ref from the picker list receives a lesson `mastery_evidence` event
 *      and follows the Finding 12 rule (one open task when the goal has no mastery_probability plan).
 *  (4) A person who may not author goals (e.g., parent) gets 403 and no skill list.
 */
import { beforeAll, describe, expect, it } from "vitest";
import { and, eq } from "drizzle-orm";
import { auditEvents, spedGoals, spedIepPlans, spedIepVersions, spedTasks } from "@aivo/db";
import { createDraftVersion, seedIdentity, setupTestStack, type TestStack } from "./helpers.js";
import { ingestEvidence } from "../../lib/evidence-ingestion.js";

let stack: TestStack | null = null;
beforeAll(async () => {
  stack = await setupTestStack();
}, 120_000);

describe("DV2-11: IEP skill picker list, write validation, authz, and DV2-1 seam", () => {
  it("lists serving skills for an authorized author, refuses unauthorized callers, validates writes, and connects to DV2-1", async (ctx) => {
    if (!stack) return ctx.skip("No test Postgres configured");
    const { app, db } = stack;
    const identity = await seedIdentity(db);
    const authorHeaders = { authorization: `Bearer ${identity.caseManager.token}` };
    const parentHeaders = { authorization: `Bearer ${identity.guardian.token}` };
    const planId = identity.planId!;

    // (4) Parent may not author goals -> 403 and no skill list.
    const deniedList = await app.inject({
      method: "GET",
      url: `/api/iep/plans/${planId}/skills?limit=5`,
      headers: parentHeaders,
    });
    expect(deniedList.statusCode).toBe(403);
    expect(deniedList.json().skills).toBeUndefined();

    const deniedResolve = await app.inject({
      method: "POST",
      url: `/api/iep/plans/${planId}/skills/resolve`,
      headers: parentHeaders,
      payload: { refs: [{ skillGraphId: "aivo-core", skillId: "legacy" }] },
    });
    expect(deniedResolve.statusCode).toBe(403);

    // (1) Authorized author receives the serving skill list.
    const listed = await app.inject({
      method: "GET",
      url: `/api/iep/plans/${planId}/skills?limit=5`,
      headers: authorHeaders,
    });
    expect(listed.statusCode, listed.body).toBe(200);
    const page = listed.json();
    expect(page.total).toBeGreaterThan(4000);
    expect(page.skills).toHaveLength(5);
    const picked = page.skills[0] as { skillGraphId: string; skillId: string; title: string };
    expect(picked.skillGraphId).toBeTruthy();
    expect(picked.skillId).toBeTruthy();
    expect(picked.title).toBeTruthy();

    // Resolver returns valid=true for picked ref and valid=false for aivo-core.
    const resolved = await app.inject({
      method: "POST",
      url: `/api/iep/plans/${planId}/skills/resolve`,
      headers: authorHeaders,
      payload: {
        refs: [
          { skillGraphId: picked.skillGraphId, skillId: picked.skillId },
          { skillGraphId: "aivo-core", skillId: "math.legacy.1" },
        ],
      },
    });
    expect(resolved.statusCode, resolved.body).toBe(200);
    expect(resolved.json().resolved[0]).toMatchObject({ valid: true, title: picked.title });
    expect(resolved.json().resolved[1]).toMatchObject({ valid: false, title: null });

    // Finding 51: resolve POST must leave an IEP_SKILL_REFS_RESOLVED audit row.
    const resolveAudits = await db
      .select({ id: auditEvents.id, eventType: auditEvents.eventType })
      .from(auditEvents)
      .where(
        and(
          eq(auditEvents.resourceId, planId),
          eq(auditEvents.eventType, "IEP_SKILL_REFS_RESOLVED"),
        ),
      );
    expect(resolveAudits).toHaveLength(1);

    // (2) New goal with `aivo-core` is refused with 400 invalid_skill_refs.
    const versionId = await createDraftVersion(app, identity.caseManager.token, planId);
    const rejectedGoal = await app.inject({
      method: "POST",
      url: `/api/iep/versions/${versionId}/goals`,
      headers: authorHeaders,
      payload: {
        statement: "Legacy ref test",
        domain: "math",
        baselineStatement: "Baseline",
        targetStatement: "Target",
        skillRefs: [{ skillGraphId: "aivo-core", skillId: "math.legacy.1" }],
      },
    });
    expect(rejectedGoal.statusCode).toBe(400);
    expect(rejectedGoal.json().code).toBe("invalid_skill_refs");

    // New goal with picked serving skill ref is accepted (201).
    const createdGoal = await app.inject({
      method: "POST",
      url: `/api/iep/versions/${versionId}/goals`,
      headers: authorHeaders,
      payload: {
        statement: "Serving skill goal",
        domain: "math",
        baselineStatement: "Baseline",
        targetStatement: "Target",
        skillRefs: [{ skillGraphId: picked.skillGraphId, skillId: picked.skillId }],
      },
    });
    expect(createdGoal.statusCode, createdGoal.body).toBe(201);
    const goalId = createdGoal.json().id as string;

    // New objective with `aivo-core` is refused with 400 invalid_skill_refs.
    const rejectedObj = await app.inject({
      method: "POST",
      url: `/api/iep/goals/${goalId}/objectives`,
      headers: authorHeaders,
      payload: {
        statement: "Obj",
        sequence: 1,
        criterion: "80%",
        skillRefs: [{ skillGraphId: "aivo-core", skillId: "math.legacy.1" }],
      },
    });
    expect(rejectedObj.statusCode).toBe(400);
    expect(rejectedObj.json().code).toBe("invalid_skill_refs");

    // Legacy goal already storing `aivo-core` in DB can still be PATCHed unchanged.
    const legacyRef = { skillGraphId: "aivo-core", skillId: "legacy.stored" };
    await db.update(spedGoals).set({ skillRefs: [legacyRef] }).where(eq(spedGoals.id, goalId));
    const patchedLegacyUnchanged = await app.inject({
      method: "PATCH",
      url: `/api/iep/goals/${goalId}`,
      headers: authorHeaders,
      payload: { statement: "Updated statement", skillRefs: [legacyRef] },
    });
    expect(patchedLegacyUnchanged.statusCode, patchedLegacyUnchanged.body).toBe(200);

    // Restoring picked ref on PATCH succeeds.
    const patchedServing = await app.inject({
      method: "PATCH",
      url: `/api/iep/goals/${goalId}`,
      headers: authorHeaders,
      payload: { skillRefs: [{ skillGraphId: picked.skillGraphId, skillId: picked.skillId }] },
    });
    expect(patchedServing.statusCode, patchedServing.body).toBe(200);

    // (3) Seam test: activate version on plan, send a mastery_evidence event for the picked skill,
    // and verify Finding 12 behavior (matches the goal; opens one deduped task since no mastery_probability plan exists).
    await db.update(spedIepVersions).set({ state: "active" }).where(eq(spedIepVersions.id, versionId));
    await db.update(spedIepPlans).set({ activeVersionId: versionId, lifecycleState: "active" }).where(eq(spedIepPlans.id, planId));

    const first = await ingestEvidence(db, {
      tenantId: identity.tenantId,
      learnerId: identity.learnerId,
      sourceEventId: `dv2-11-seam-1-${crypto.randomUUID()}`,
      sourceKind: "mastery_evidence",
      instrument: "aivo.lesson.mastery_evidence",
      observerRole: "system",
      setting: "online_lesson",
      value: { raw: 0.85, normalized: 0.85 },
      quality: "good",
      observedAt: new Date().toISOString(),
      channel: "independent",
      skillRefs: [{ skillGraphId: picked.skillGraphId, skillId: picked.skillId }],
    });
    const second = await ingestEvidence(db, {
      tenantId: identity.tenantId,
      learnerId: identity.learnerId,
      sourceEventId: `dv2-11-seam-2-${crypto.randomUUID()}`,
      sourceKind: "mastery_evidence",
      instrument: "aivo.lesson.mastery_evidence",
      observerRole: "system",
      setting: "online_lesson",
      value: { raw: 0.9, normalized: 0.9 },
      quality: "good",
      observedAt: new Date().toISOString(),
      channel: "independent",
      skillRefs: [{ skillGraphId: picked.skillGraphId, skillId: picked.skillId }],
    });
    expect(first.linked).toBe(false);
    expect(second.linked).toBe(false);

    const tasks = await db
      .select()
      .from(spedTasks)
      .where(eq(spedTasks.learnerId, identity.learnerId));
    const seamTasks = tasks.filter((t) => t.dedupeKey?.includes(goalId));
    expect(seamTasks).toHaveLength(1);
  });

  async function seedLegacyGoal(app: TestStack["app"], db: TestStack["db"]) {
    const identity = await seedIdentity(db);
    const authorHeaders = { authorization: `Bearer ${identity.caseManager.token}` };
    const planId = identity.planId!;
    const versionId = await createDraftVersion(app, identity.caseManager.token, planId);
    const legacyRef = { skillGraphId: "aivo-core", skillId: "fluency.oral" };
    const created = await app.inject({
      method: "POST",
      url: `/api/iep/versions/${versionId}/goals`,
      headers: authorHeaders,
      payload: {
        statement: "Legacy oral fluency goal",
        domain: "reading",
        baselineStatement: "40 wpm",
        targetStatement: "80 wpm",
      },
    });
    expect(created.statusCode, created.body).toBe(201);
    const goalId = created.json().id as string;
    await db.update(spedGoals).set({ skillRefs: [legacyRef] }).where(eq(spedGoals.id, goalId));
    return { authorHeaders, goalId, legacyRef };
  }

  function validMeasurementPlanPayload(skillRefs: Array<{ skillGraphId: string; skillId: string }>) {
    return {
      skillRefs,
      instrument: "teacher_probe",
      metricType: "rate_per_min",
      unit: "wpm",
      direction: "increase",
      baseline: { value: 40, asOf: "2026-12-01" },
      target: { value: 80, by: "2027-06-01" },
      decisionRule: { kind: "consecutive_vs_aimline", params: { consecutive: 3 } },
      cadence: { period: "weekly", perPeriod: 1 },
      responsibleCollector: { role: "special_ed_teacher" },
      minimumObservations: 3,
      channels: ["independent"],
      effectivePeriod: { start: "2026-12-01", end: "2027-06-01" },
    };
  }

  it("Finding 53: accepts a new measurement plan carrying a legacy skillRef already stored on the goal (201)", async (ctx) => {
    if (!stack) return ctx.skip("No test Postgres configured");
    const { app, db } = stack;
    const { authorHeaders, goalId, legacyRef } = await seedLegacyGoal(app, db);

    const res = await app.inject({
      method: "POST",
      url: `/api/iep/goals/${goalId}/measurement-plans`,
      headers: authorHeaders,
      payload: validMeasurementPlanPayload([legacyRef]),
    });
    expect(res.statusCode, res.body).toBe(201);
    const [goalRow] = await db.select({ skillRefs: spedGoals.skillRefs }).from(spedGoals).where(eq(spedGoals.id, goalId));
    expect(goalRow?.skillRefs).toEqual([legacyRef]);
  });

  it("Finding 53: refuses a new measurement plan carrying a different unknown skillRef not on the goal (400)", async (ctx) => {
    if (!stack) return ctx.skip("No test Postgres configured");
    const { app, db } = stack;
    const { authorHeaders, goalId } = await seedLegacyGoal(app, db);

    const res = await app.inject({
      method: "POST",
      url: `/api/iep/goals/${goalId}/measurement-plans`,
      headers: authorHeaders,
      payload: validMeasurementPlanPayload([{ skillGraphId: "aivo-core", skillId: "other.unknown" }]),
    });
    expect(res.statusCode, res.body).toBe(400);
    expect(res.json().code).toBe("invalid_skill_refs");
  });

  it("Finding 53: accepts a new objective carrying a legacy skillRef already stored on the goal (201)", async (ctx) => {
    if (!stack) return ctx.skip("No test Postgres configured");
    const { app, db } = stack;
    const { authorHeaders, goalId, legacyRef } = await seedLegacyGoal(app, db);

    const res = await app.inject({
      method: "POST",
      url: `/api/iep/goals/${goalId}/objectives`,
      headers: authorHeaders,
      payload: {
        statement: "Read 60 wpm by midyear",
        sequence: 1,
        criterion: "60 wpm across 3 probes",
        skillRefs: [legacyRef],
      },
    });
    expect(res.statusCode, res.body).toBe(201);
  });

  it("Finding 53: refuses a new objective carrying a different unknown skillRef not on the goal (400)", async (ctx) => {
    if (!stack) return ctx.skip("No test Postgres configured");
    const { app, db } = stack;
    const { authorHeaders, goalId } = await seedLegacyGoal(app, db);

    const res = await app.inject({
      method: "POST",
      url: `/api/iep/goals/${goalId}/objectives`,
      headers: authorHeaders,
      payload: {
        statement: "Read with unstored unknown ref",
        sequence: 1,
        criterion: "80% accuracy",
        skillRefs: [{ skillGraphId: "aivo-core", skillId: "other.unknown" }],
      },
    });
    expect(res.statusCode, res.body).toBe(400);
    expect(res.json().code).toBe("invalid_skill_refs");
  });
});
