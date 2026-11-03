/**
 * Approved self-regulation supports (D-F) — against REAL Postgres.
 *
 * Pedagogy reads a learner's regulation supports from the governing
 * revision's `synthesis_profile.regulationSupports`
 * (@aivo/pedagogy resolveInstructionalContext → sel.supports). Pinned:
 *   - an approved self_regulation_support_add appends its concrete supports
 *     THERE (base supports kept, no duplicates), never to
 *     accessProfile.regulationSupports, which nothing reads;
 *   - the brain effect carries the same supports (one list_add each);
 *   - a legacy pending proposal carrying the placeholder "on" never lands
 *     as a support named "on": it resolves to the vocabulary's default
 *     ("Movement breaks").
 *
 * Requires DATABASE_URL (skipped otherwise).
 */
import { randomUUID } from "node:crypto";
import { desc, eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import {
  adaptiveEventOutbox,
  brainStates,
  createDb,
  learnerAdaptiveProfiles,
  learners,
  selectGoverningRevision,
  tenants,
  users,
  type Database,
} from "@aivo/db";
import { persistAppliedRecommendation } from "../services/apply-persistence.js";
import type { ProfileRecommendation } from "../services/types.js";

const log = { info: vi.fn(), warn: vi.fn() };
const ACTOR = { actorId: randomUUID(), actorRole: "parent" };

const DATABASE_URL = process.env.DATABASE_URL;
const describeDb = DATABASE_URL ? describe : describe.skip;

function rec(learnerId: string, tenantId: string, proposedValue: unknown): ProfileRecommendation {
  const now = new Date().toISOString();
  return {
    id: randomUUID(),
    learnerId,
    tenantId,
    type: "self_regulation_support_add",
    title: "t",
    parentSummary: "s",
    currentValue: null,
    proposedValue,
    confidence: 0.7,
    evidenceSufficiency: "adequate",
    severity: "notice",
    evidence: [],
    safety: {
      requiresParentApproval: true,
      affectsIEP: false,
      affectsInstructionalAccess: false,
      reversible: true,
    },
    status: "APPROVED",
    requiredRecipients: [{ role: "parent" }],
    createdAt: now,
    updatedAt: now,
  };
}

describeDb("persistAppliedRecommendation — self-regulation supports (Postgres)", () => {
  let db: Database;
  let tenantId: string;
  let parentId: string;
  let learnerId: string;

  async function effectsOf(recommendationId: string) {
    const [row] = await db
      .select()
      .from(adaptiveEventOutbox)
      .where(eq(adaptiveEventOutbox.idempotencyKey, `brain-cmd:recommendation-effect:${recommendationId}`));
    return (row.payload as { payload: { effects: unknown[] } }).payload.effects;
  }

  beforeAll(async () => {
    db = createDb(DATABASE_URL!);
    tenantId = randomUUID();
    parentId = randomUUID();
    learnerId = randomUUID();
    await db.insert(tenants).values({ id: tenantId, name: "apply-reg-test", type: "B2C_FAMILY" });
    await db.insert(users).values({
      id: parentId,
      tenantId,
      name: "Reg Parent",
      role: "PARENT",
      email: `apply-reg-${tenantId}@test.local`,
    });
    await db.insert(learners).values({
      id: learnerId,
      tenantId,
      userId: parentId,
      parentId,
      name: "Reg Learner",
      gradeLevel: "3",
      curriculumAlignment: { grade_band: "3", delivery_level: "3" },
    });
    await db.insert(brainStates).values({
      tenantId,
      learnerId,
      activeAccommodations: [],
      functioningLevelProfile: { level: "STANDARD" },
      curriculumAlignment: { grade_band: "3", delivery_level: "3" },
      masteryLevels: {},
    });
    await db.insert(learnerAdaptiveProfiles).values({
      tenantId,
      learnerId,
      profileVersion: 1,
      enrolledGrade: "3",
      targetCurriculumGrade: "3",
      accessProfile: { responseMode: "point" },
      synthesisProfile: { regulationSupports: ["Quiet space"], strengths: ["Kind to peers"] },
      revisionReason: "evidence_synthesis",
      reviewStatus: "approved",
    });
  });

  afterAll(async () => {
    await db.delete(adaptiveEventOutbox).where(eq(adaptiveEventOutbox.learnerId, learnerId));
    await db.delete(learnerAdaptiveProfiles).where(eq(learnerAdaptiveProfiles.learnerId, learnerId));
    await db.delete(brainStates).where(eq(brainStates.learnerId, learnerId));
    await db.delete(learners).where(eq(learners.id, learnerId));
    await db.delete(users).where(eq(users.id, parentId));
    await db.delete(tenants).where(eq(tenants.id, tenantId));
  });

  it("approve → the governing revision's synthesisProfile.regulationSupports holds the concrete supports", async () => {
    const r = rec(learnerId, tenantId, ["Breaks before hard tasks", "Doing it together first"]);
    const outcome = await persistAppliedRecommendation(db, log, r, ACTOR);
    expect(outcome.ok).toBe(true);

    const governing = await selectGoverningRevision(db, { tenantId, learnerId });
    expect(governing?.revisionReason).toBe("recommendation_effect");
    const synthesis = governing!.synthesisProfile as Record<string, unknown>;
    expect(synthesis.regulationSupports).toEqual([
      "Quiet space",
      "Breaks before hard tasks",
      "Doing it together first",
    ]);
    // The rest of the base synthesis is carried verbatim.
    expect(synthesis.strengths).toEqual(["Kind to peers"]);
    // Never the field nothing reads.
    expect(governing!.accessProfile).toEqual({ responseMode: "point" });
    expect(await effectsOf(r.id)).toEqual([
      { kind: "list_add", field: "functioningLevelProfile", path: "regulationSupports", token: "Breaks before hard tasks" },
      { kind: "list_add", field: "functioningLevelProfile", path: "regulationSupports", token: "Doing it together first" },
    ]);
  });

  it("a token spelled differently resolves to the vocabulary label and is not duplicated", async () => {
    const r = rec(learnerId, tenantId, "quiet_space");
    expect((await persistAppliedRecommendation(db, log, r, ACTOR)).ok).toBe(true);
    const governing = await selectGoverningRevision(db, { tenantId, learnerId });
    expect((governing!.synthesisProfile as Record<string, unknown>).regulationSupports).toEqual([
      "Quiet space",
      "Breaks before hard tasks",
      "Doing it together first",
    ]);
    expect(await effectsOf(r.id)).toEqual([
      { kind: "list_add", field: "functioningLevelProfile", path: "regulationSupports", token: "Quiet space" },
    ]);
  });

  it("a legacy placeholder proposal ('on') lands as a real support, never as 'on'", async () => {
    const r = rec(learnerId, tenantId, "on");
    expect((await persistAppliedRecommendation(db, log, r, ACTOR)).ok).toBe(true);
    const [latest] = await db
      .select()
      .from(learnerAdaptiveProfiles)
      .where(eq(learnerAdaptiveProfiles.learnerId, learnerId))
      .orderBy(desc(learnerAdaptiveProfiles.profileVersion))
      .limit(1);
    const supports = (latest.synthesisProfile as Record<string, unknown>).regulationSupports as string[];
    expect(supports).not.toContain("on");
    expect(supports).toContain("Movement breaks");
    expect(JSON.stringify(await effectsOf(r.id))).not.toContain('"on"');
  });
});
