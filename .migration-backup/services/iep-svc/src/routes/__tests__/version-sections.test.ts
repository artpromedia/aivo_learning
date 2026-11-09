process.env.NODE_ENV = "test";

import { beforeAll, describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { spedIepVersions } from "@aivo/db";
import { setupTestStack, seedIdentity, createDraftPlanAndVersion, type TestStack } from "./helpers.js";

let stack: TestStack | null = null;
let skipReason = "";

beforeAll(async () => {
  stack = await setupTestStack();
  if (!stack) skipReason = "AIVO_TEST_DATABASE_URL not set (no reachable Postgres) — see db-rollback-runbook.md";
}, 120_000);

describe("draft-version content-section routes", () => {
  it("creates present levels / placement / assessment participation / special factors on a DRAFT version, re-stamping the content hash each time, and 409s once the version leaves draft", async (ctx) => {
    if (!stack) return ctx.skip(skipReason);
    const { app, db } = stack;
    const identity = await seedIdentity(db);
    const { versionId } = await createDraftPlanAndVersion(app, identity.caseManager.token, identity.learnerId);
    const auth = { authorization: `Bearer ${identity.caseManager.token}` };

    const hashBefore = (await app.inject({ method: "GET", url: `/api/iep/versions/${versionId}`, headers: auth })).json().contentHash;

    const plRes = await app.inject({
      method: "POST",
      url: `/api/iep/versions/${versionId}/present-levels`,
      headers: auth,
      payload: { area: "reading", narrative: "The learner reads below grade level with support." },
    });
    expect(plRes.statusCode, plRes.body).toBe(201);

    const hashAfterPresentLevel = (await app.inject({ method: "GET", url: `/api/iep/versions/${versionId}`, headers: auth })).json().contentHash;
    expect(hashAfterPresentLevel).not.toBe(hashBefore);

    const listPl = await app.inject({ method: "GET", url: `/api/iep/versions/${versionId}/present-levels`, headers: auth });
    expect(listPl.json()).toHaveLength(1);

    const updatedPl = await app.inject({
      method: "PATCH",
      url: `/api/iep/present-levels/${plRes.json().id}`,
      headers: auth,
      payload: { narrative: "Updated narrative after further probing." },
    });
    expect(updatedPl.statusCode, updatedPl.body).toBe(200);
    expect(updatedPl.json().narrative).toBe("Updated narrative after further probing.");

    const placementRes = await app.inject({
      method: "POST",
      url: `/api/iep/versions/${versionId}/placements`,
      headers: auth,
      payload: {
        placementDescription: "General education with pull-out support.",
        lreStatement: "80% general education.",
        nonparticipationExplanation: "Pull-out reading instruction 45min 5x/week.",
      },
    });
    expect(placementRes.statusCode, placementRes.body).toBe(201);

    // Alternate assessment REQUIRES a rationale — a validation 400, not a 500.
    const badAssessment = await app.inject({
      method: "POST",
      url: `/api/iep/versions/${versionId}/assessment-participation`,
      headers: auth,
      payload: { assessmentProgram: "state-ela", participation: "alternate_assessment" },
    });
    expect(badAssessment.statusCode).toBe(400);

    const goodAssessment = await app.inject({
      method: "POST",
      url: `/api/iep/versions/${versionId}/assessment-participation`,
      headers: auth,
      payload: { assessmentProgram: "state-ela", participation: "with_accommodations", accommodations: ["extended time"] },
    });
    expect(goodAssessment.statusCode, goodAssessment.body).toBe(201);

    const specialFactorsRes = await app.inject({
      method: "POST",
      url: `/api/iep/versions/${versionId}/special-factors`,
      headers: auth,
      payload: { behaviorConsidered: true, behaviorAddressedBy: "Behavior support plan section." },
    });
    expect(specialFactorsRes.statusCode, specialFactorsRes.body).toBe(201);

    // Force the version non-draft (activation is a full legal flow out of
    // scope for this route-level test) to prove the 409 discipline.
    await db.update(spedIepVersions).set({ state: "active" }).where(eq(spedIepVersions.id, versionId));

    const blocked = await app.inject({
      method: "POST",
      url: `/api/iep/versions/${versionId}/present-levels`,
      headers: auth,
      payload: { area: "math", narrative: "Should be rejected." },
    });
    expect(blocked.statusCode).toBe(409);
    expect(blocked.json().code).toBe("version_not_draft");

    const blockedUpdate = await app.inject({
      method: "PATCH",
      url: `/api/iep/present-levels/${plRes.json().id}`,
      headers: auth,
      payload: { narrative: "Should also be rejected." },
    });
    expect(blockedUpdate.statusCode).toBe(409);
  }, 30_000);

  it("creates a service prescription on a DRAFT version and re-stamps the content hash; 409s once non-draft", async (ctx) => {
    if (!stack) return ctx.skip(skipReason);
    const { app, db } = stack;
    const identity = await seedIdentity(db);
    const { versionId } = await createDraftPlanAndVersion(app, identity.caseManager.token, identity.learnerId);
    const auth = { authorization: `Bearer ${identity.caseManager.token}` };

    const hashBefore = (await app.inject({ method: "GET", url: `/api/iep/versions/${versionId}`, headers: auth })).json().contentHash;

    const created = await app.inject({
      method: "POST",
      url: `/api/iep/versions/${versionId}/service-prescriptions`,
      headers: auth,
      payload: {
        serviceType: "specialized_reading_instruction",
        category: "special_education",
        providerRole: "special_education_teacher",
        providerId: identity.provider.id,
        frequencyCount: 5,
        frequencyPeriod: "weekly",
        sessionMinutes: 45,
        location: "resource_room",
        groupSize: "small_group",
        startDate: new Date().toISOString().slice(0, 10),
        endDate: new Date(Date.now() + 300 * 24 * 3600 * 1000).toISOString().slice(0, 10),
      },
    });
    expect(created.statusCode, created.body).toBe(201);
    expect(created.json().category).toBe("special_education");

    const hashAfter = (await app.inject({ method: "GET", url: `/api/iep/versions/${versionId}`, headers: auth })).json().contentHash;
    expect(hashAfter).not.toBe(hashBefore);

    const list = await app.inject({ method: "GET", url: `/api/iep/versions/${versionId}/service-prescriptions`, headers: auth });
    expect(list.json()).toHaveLength(1);

    await db.update(spedIepVersions).set({ state: "active" }).where(eq(spedIepVersions.id, versionId));
    const blocked = await app.inject({
      method: "POST",
      url: `/api/iep/versions/${versionId}/service-prescriptions`,
      headers: auth,
      payload: {
        serviceType: "ot",
        category: "related_service",
        providerRole: "occupational_therapist",
        frequencyCount: 1,
        frequencyPeriod: "weekly",
        sessionMinutes: 30,
        location: "gym",
        groupSize: "individual",
        startDate: new Date().toISOString().slice(0, 10),
        endDate: new Date(Date.now() + 300 * 24 * 3600 * 1000).toISOString().slice(0, 10),
      },
    });
    expect(blocked.statusCode).toBe(409);
  }, 30_000);
});
