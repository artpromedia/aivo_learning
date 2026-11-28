/**
 * D-08 — a post-approval decline is durable and tenant-isolated, against REAL
 * Postgres (migration 0469 `recommendation_follow_ups`, FORCE ROW LEVEL
 * SECURITY):
 *   - a parent approves a delivery_level_change, then declines it; the
 *     approval stands and the decline is recorded;
 *   - a FRESH `registerRecommendationRoutes` instance (a restart) still sees
 *     that decline when the next one is recorded;
 *   - under the runtime role, another tenant's context sees none of it, and a
 *     row cannot be written into another tenant.
 *
 * Requires DATABASE_URL; skipped otherwise.
 */
import { randomUUID } from "node:crypto";
import { eq, inArray, sql } from "drizzle-orm";
import Fastify from "fastify";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  brainStates,
  createDb,
  learnerAdaptiveProfiles,
  learners,
  profileRecommendationSnapshots,
  profileRecommendationsV2,
  recommendationFollowUps,
  resolveLearnerAccess,
  tenants,
  users,
  withTenantContext,
  type Database,
} from "@aivo/db";
import { DrizzleRecommendationStore } from "../services/drizzle-recommendation-store.js";
import { registerRecommendationRoutes } from "../routes/recommendations.js";
import type { ProfileRecommendation } from "../services/types.js";

const DATABASE_URL = process.env.DATABASE_URL;
const describeDb = DATABASE_URL ? describe : describe.skip;

describeDb("D-08 post-approval follow-up declines (Postgres, FORCE RLS)", () => {
  let db: Database;
  const tenantA = randomUUID();
  const tenantB = randomUUID();
  const parentA = randomUUID();
  const parentB = randomUUID();
  const learnerA = randomUUID();
  const learnerB = randomUUID();
  const apps: Array<ReturnType<typeof Fastify>> = [];
  let recA = "";
  let recB = "";

  async function freshApp(tenantId: string) {
    const app = Fastify({ logger: false });
    app.addHook("onRequest", async (req) => {
      const actorRole = req.headers["x-actor-role"];
      const actorId = req.headers["x-actor-id"];
      if (typeof actorRole === "string" && typeof actorId === "string") {
        req.enterpriseContext = {
          requestId: "d08-follow-ups",
          actorId,
          actorRole,
          tenant: { tenantId, role: actorRole },
        } as never;
      }
    });
    registerRecommendationRoutes(app, {
      store: new DrizzleRecommendationStore(db),
      db,
      resolveAccess: (input) => resolveLearnerAccess(db, input),
    });
    await app.ready();
    apps.push(app);
    return app;
  }

  async function seedFamily(tenantId: string, parentId: string, learnerId: string): Promise<string> {
    await db.insert(tenants).values({ id: tenantId, name: `d08-${tenantId.slice(0, 8)}`, type: "B2C_FAMILY" });
    await db.insert(users).values({
      id: parentId,
      tenantId,
      name: "Follow-up Parent",
      role: "PARENT",
      email: `d08-${parentId}@test.local`,
    });
    await db.insert(learners).values({
      id: learnerId,
      tenantId,
      userId: parentId,
      parentId,
      name: "Follow-up Learner",
      gradeLevel: "4",
      curriculumAlignment: { grade_band: "4", delivery_level: "3", delivery_levels: { math: "3" } },
    });
    await db.insert(brainStates).values({
      tenantId,
      learnerId,
      curriculumAlignment: { grade_band: "4", delivery_level: "3" },
      masteryLevels: { math: 0.8 },
    });
    await db.insert(learnerAdaptiveProfiles).values({
      tenantId,
      learnerId,
      profileVersion: 1,
      enrolledGrade: "4",
      targetCurriculumGrade: "4",
      reviewStatus: "approved",
    });
    const now = new Date().toISOString();
    const rec: ProfileRecommendation = {
      id: randomUUID(),
      learnerId,
      tenantId,
      type: "delivery_level_change",
      title: "Raise math delivery level",
      parentSummary: "Step math delivery from grade 3 to grade 4.",
      districtCategory: "delivery_level_change",
      currentValue: "3",
      proposedValue: { subjectId: "math", subjectKey: "math", from: "3", to: "4" },
      confidence: 0.85,
      evidenceSufficiency: "adequate",
      severity: "notice",
      evidence: [
        { source: "lesson", metric: "mastery_signal", value: 0.86, summary: "Mastered skill 1" },
        { source: "lesson", metric: "mastery_signal", value: 0.88, summary: "Mastered skill 2" },
      ],
      safety: { requiresParentApproval: true, affectsIEP: false, affectsInstructionalAccess: true, reversible: true },
      status: "PENDING",
      dedupKey: `delivery_level_change:math:${learnerId}`,
      requiredRecipients: [{ role: "parent" }],
      policyVersion: "candidate-policy-v2",
      createdAt: now,
      updatedAt: now,
    };
    const created = await new DrizzleRecommendationStore(db).create(rec);
    return created.id;
  }

  const asParent = (parentId: string) => ({ "x-actor-id": parentId, "x-actor-role": "parent" });

  /** Count follow-ups visible to the runtime role under a tenant context (or none). */
  async function runtimeCount(tenantContext: string | null, recommendationId: string): Promise<number> {
    return db.transaction(async (tx) => {
      await tx.execute(sql.raw("SET LOCAL ROLE app_runtime"));
      if (tenantContext) await tx.execute(sql.raw(`SET LOCAL app.tenant_id = '${tenantContext}'`));
      const rows = await tx
        .select({ id: recommendationFollowUps.id })
        .from(recommendationFollowUps)
        .where(eq(recommendationFollowUps.recommendationId, recommendationId));
      return rows.length;
    });
  }

  beforeAll(async () => {
    db = createDb(DATABASE_URL!);
    recA = await seedFamily(tenantA, parentA, learnerA);
    recB = await seedFamily(tenantB, parentB, learnerB);
  });

  afterAll(async () => {
    for (const app of apps) await app.close();
    if (process.env.AIVO_REQUIRE_DB_CERTIFICATION !== "1") {
      for (const [tenantId, recId] of [
        [tenantA, recA],
        [tenantB, recB],
      ] as const) {
        if (!recId) continue;
        await withTenantContext(db, tenantId, (tx) =>
          tx.delete(recommendationFollowUps).where(eq(recommendationFollowUps.recommendationId, recId)),
        );
      }
      const learnerIds = [learnerA, learnerB];
      for (const table of [profileRecommendationSnapshots, profileRecommendationsV2, learnerAdaptiveProfiles, brainStates] as const) {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        await db.delete(table as any).where(inArray((table as any).learnerId, learnerIds));
      }
      await db.delete(learners).where(inArray(learners.id, learnerIds));
      await db.delete(users).where(inArray(users.id, [parentA, parentB]));
      await db.delete(tenants).where(inArray(tenants.id, [tenantA, tenantB]));
    }
    await (db as unknown as { $client?: { end?: () => Promise<void> } }).$client?.end?.();
  });

  it("the table is under FORCE ROW LEVEL SECURITY", async () => {
    const result = await db.execute(
      sql`select relrowsecurity, relforcerowsecurity from pg_class where relname = 'recommendation_follow_ups'`,
    );
    const row = ((result as unknown as { rows?: unknown[] }).rows ?? (result as unknown as unknown[]))[0] as {
      relrowsecurity: boolean;
      relforcerowsecurity: boolean;
    };
    expect(row).toEqual({ relrowsecurity: true, relforcerowsecurity: true });
  });

  it("a decline after approval is recorded, the approval stands, and a fresh route instance still sees it", async () => {
    const first = await freshApp(tenantA);
    const accepted = await first.inject({ method: "POST", url: `/api/recommendations/${recA}/accept`, headers: asParent(parentA) });
    expect(accepted.statusCode).toBe(200);
    expect(["APPROVED", "APPLIED"]).toContain(accepted.json().recommendation.status);

    const declined = await first.inject({
      method: "POST",
      url: `/api/recommendations/${recA}/decline`,
      headers: asParent(parentA),
      payload: { reason: "Busy week", context: { freeText: "Busy soccer week at home" } },
    });
    expect(declined.statusCode).toBe(200);
    const body = declined.json();
    expect(body.recorded).toBe(true);
    expect(body.approvalStands).toBe(true);
    expect(body.followUpResponses).toHaveLength(1);
    expect(body.followUpResponses[0].context.freeText).toContain("soccer");

    // A restart: a brand-new route registration and store, same database.
    const restarted = await freshApp(tenantA);
    const again = await restarted.inject({
      method: "POST",
      url: `/api/recommendations/${recA}/decline`,
      headers: asParent(parentA),
      payload: { reason: "Still prefer to wait", context: { freeText: "Still prefer to wait" } },
    });
    expect(again.statusCode).toBe(200);
    const responses = again.json().followUpResponses as Array<{ actorId: string; context: { freeText?: string } }>;
    expect(responses).toHaveLength(2);
    expect(responses[0]!.context.freeText).toContain("soccer");
    expect(responses.every((r) => r.actorId === parentA)).toBe(true);
    expect(again.json().recommendation.status).toBe(accepted.json().recommendation.status);
  });

  it("is tenant-isolated for the runtime role: other tenant or no context sees nothing", async () => {
    expect(await runtimeCount(tenantA, recA)).toBe(2);
    expect(await runtimeCount(tenantB, recA)).toBe(0);
    expect(await runtimeCount(null, recA)).toBe(0);
  });

  it("refuses a write into another tenant's recommendation under the runtime role", async () => {
    await expect(
      db.transaction(async (tx) => {
        await tx.execute(sql.raw("SET LOCAL ROLE app_runtime"));
        await tx.execute(sql.raw(`SET LOCAL app.tenant_id = '${tenantB}'`));
        await tx.insert(recommendationFollowUps).values({
          tenantId: tenantA,
          recommendationId: recA,
          learnerId: learnerA,
          actorId: parentB,
          actorRole: "parent",
          responseType: "decline",
          contextJson: { freeText: "cross-tenant" },
        });
      }),
    ).rejects.toThrow();
    expect(await runtimeCount(tenantA, recA)).toBe(2);
    expect(recB).not.toBe("");
  });
});
