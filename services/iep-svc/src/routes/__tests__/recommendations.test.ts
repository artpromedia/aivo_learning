/**
 * F11 — recommendation submission integrity (real Postgres via
 * `AIVO_TEST_DATABASE_URL`, skip cleanly when unset). Semantic validation
 * must run BEFORE any insert: an invalid proposal persists no recommendation
 * row and no outbox side effect, and the SAME idempotencyKey retried gets
 * the SAME refusal — never a laundered 200 replay of an invalid row.
 */
import { beforeAll, describe, expect, it } from "vitest";
import { and, eq } from "drizzle-orm";
import { spedOutbox, spedRecommendations } from "@aivo/db";
import { EVENTS } from "@aivo/events";
import { createDraftVersion, seedIdentity, setupTestStack, type SeededIdentity, type TestStack } from "./helpers.js";

let stack: TestStack | null = null;
const skipReason = "AIVO_TEST_DATABASE_URL not set (no reachable Postgres) — see db-rollback-runbook.md";

beforeAll(async () => {
  stack = await setupTestStack();
}, 120_000);

async function seedPlanWithVersion(s: TestStack): Promise<{ identity: SeededIdentity; planId: string; versionId: string }> {
  const identity = await seedIdentity(s.db);
  const planId = identity.planId!;
  const versionId = await createDraftVersion(s.app, identity.caseManager.token, planId);
  return { identity, planId, versionId };
}

function recommendationBody(versionId: string, overrides: Record<string, unknown> = {}) {
  return {
    baseVersionId: versionId,
    title: "Add a preferential-seating accommodation",
    rationale: "Recent classroom evidence supports it",
    evidence: [{ evidenceId: crypto.randomUUID(), kind: "goal_observation" }],
    sufficiency: "Sufficient evidence per the case manager's review.",
    materiality: "minor",
    patches: [
      {
        kind: "add_accommodation",
        accommodation: {
          name: "Preferential seating",
          description: "Seat near the front of the room, away from high-traffic areas.",
          context: ["instruction"],
          settings: ["general education classroom"],
          evidence: [],
        },
      },
    ],
    impact: "Low-friction environmental accommodation.",
    idempotencyKey: crypto.randomUUID(),
    ...overrides,
  };
}

describe("POST /api/iep/plans/:planId/recommendations", () => {
  it("refuses an invalid proposal BEFORE any insert, and the identical retry stays refused with no row and no outbox event", async (ctx) => {
    if (!stack) return ctx.skip(skipReason);
    const { identity, planId, versionId } = await seedPlanWithVersion(stack);
    const body = recommendationBody(versionId, { evidence: [] });

    for (let attempt = 0; attempt < 2; attempt++) {
      const res = await stack.app.inject({
        method: "POST",
        url: `/api/iep/plans/${planId}/recommendations`,
        headers: { authorization: `Bearer ${identity.caseManager.token}` },
        payload: body,
      });
      expect(res.statusCode).toBe(400);
      const json = res.json();
      expect(json.error).toBe("Recommendation failed validation.");
      expect(json.issues).toContain("rec:evidence-empty");
    }

    const rows = await stack.db
      .select()
      .from(spedRecommendations)
      .where(and(eq(spedRecommendations.tenantId, identity.tenantId), eq(spedRecommendations.idempotencyKey, body.idempotencyKey as string)));
    expect(rows).toHaveLength(0);

    const outboxRows = await stack.db
      .select()
      .from(spedOutbox)
      .where(and(eq(spedOutbox.tenantId, identity.tenantId), eq(spedOutbox.eventType, EVENTS.IEP_RECOMMENDATION_CREATED)));
    expect(outboxRows).toHaveLength(0);
  }, 30_000);

  it("accepts a valid proposal once (201), replays it idempotently (200, same row) and enqueues exactly one creation event", async (ctx) => {
    if (!stack) return ctx.skip(skipReason);
    const { identity, planId, versionId } = await seedPlanWithVersion(stack);
    const body = recommendationBody(versionId);

    const first = await stack.app.inject({
      method: "POST",
      url: `/api/iep/plans/${planId}/recommendations`,
      headers: { authorization: `Bearer ${identity.caseManager.token}` },
      payload: body,
    });
    expect(first.statusCode).toBe(201);
    const createdId = first.json().id as string;

    const replay = await stack.app.inject({
      method: "POST",
      url: `/api/iep/plans/${planId}/recommendations`,
      headers: { authorization: `Bearer ${identity.caseManager.token}` },
      payload: body,
    });
    expect(replay.statusCode).toBe(200);
    expect(replay.json().id).toBe(createdId);

    const outboxRows = await stack.db
      .select()
      .from(spedOutbox)
      .where(and(eq(spedOutbox.tenantId, identity.tenantId), eq(spedOutbox.eventType, EVENTS.IEP_RECOMMENDATION_CREATED)));
    expect(outboxRows).toHaveLength(1);
  }, 30_000);
});

describe("POST /api/iep/learners/:learnerId/consents — recommendation binding", () => {
  it("refuses a dangling linkedRecommendationId and stores a valid one pinned to the recommendation's plan + base version", async (ctx) => {
    if (!stack) return ctx.skip(skipReason);
    const { identity, planId, versionId } = await seedPlanWithVersion(stack);

    // A recommendation to bind the consent to.
    const created = await stack.app.inject({
      method: "POST",
      url: `/api/iep/plans/${planId}/recommendations`,
      headers: { authorization: `Bearer ${identity.caseManager.token}` },
      payload: recommendationBody(versionId, { materiality: "material" }),
    });
    expect(created.statusCode).toBe(201);
    const recommendationId = created.json().id as string;

    const dangling = await stack.app.inject({
      method: "POST",
      url: `/api/iep/learners/${identity.learnerId}/consents`,
      headers: { authorization: `Bearer ${identity.caseManager.token}` },
      payload: {
        kind: "amendment",
        consentText: "We consent to the described amendment.",
        linkedRecommendationId: crypto.randomUUID(),
      },
    });
    expect(dangling.statusCode).toBe(400);
    expect(dangling.json().code).toBe("invalid_linked_recommendation");

    const linked = await stack.app.inject({
      method: "POST",
      url: `/api/iep/learners/${identity.learnerId}/consents`,
      headers: { authorization: `Bearer ${identity.caseManager.token}` },
      payload: {
        kind: "amendment",
        consentText: "We consent to the described amendment.",
        linkedRecommendationId: recommendationId,
      },
    });
    expect(linked.statusCode).toBe(201);
    const consent = linked.json();
    expect(consent.linkedRecommendationId).toBe(recommendationId);
    // plan/version default from the recommendation: the stored row pins the
    // EXACT base content the family is being asked about.
    expect(consent.planId).toBe(planId);
    expect(consent.versionId).toBe(versionId);
  }, 30_000);
});
