/**
 * Governed accommodation entries written by an approved recommendation
 * (D-D) — against REAL Postgres (the apply saga is transactional).
 *
 * Pinned guarantees:
 *   - accommodation_add writes the CANONICAL AccommodationEntry shape
 *     (@aivo/pedagogy: { source, accommodation, required, confidence }) plus
 *     the recommendationId — never the legacy `{ token }` shape, which every
 *     governed reader (requiredAccommodationSourcesOf, the family
 *     projection) cannot see;
 *   - accommodation_remove removes a matching canonical, non-required entry
 *     the synthesizer wrote (by `accommodation`), and a legacy `{ token }`
 *     row a pre-fix apply wrote;
 *   - accommodation_remove NEVER removes a required entry or an
 *     IEP / school-sourced (iep, teacher, therapist) entry: the apply is
 *     refused with a typed reason, writes no revision and sends no brain
 *     command.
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
  requiredAccommodationsOf,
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

function rec(
  learnerId: string,
  tenantId: string,
  type: ProfileRecommendation["type"],
  proposedValue: unknown,
  confidence = 0.8,
): ProfileRecommendation {
  const now = new Date().toISOString();
  return {
    id: randomUUID(),
    learnerId,
    tenantId,
    type,
    title: "t",
    parentSummary: "s",
    currentValue: null,
    proposedValue,
    confidence,
    evidenceSufficiency: "adequate",
    severity: "notice",
    evidence: [],
    safety: {
      requiresParentApproval: true,
      affectsIEP: false,
      affectsInstructionalAccess: true,
      reversible: true,
    },
    status: "APPROVED",
    requiredRecipients: [{ role: "parent" }],
    createdAt: now,
    updatedAt: now,
  };
}

/** The synthesizer's canonical entries (profile-synthesizer.ts pushAcc) + one legacy pre-fix row. */
const SEEDED_ACCOMMODATIONS = [
  { source: "iep", accommodation: "extra_time", required: true, confidence: 0.9 },
  { source: "parent", accommodation: "read_aloud", required: false, confidence: 0.6 },
  { source: "teacher", accommodation: "Quiet space", required: false, confidence: 0.5 },
  { source: "therapist", accommodation: "fidget_tool", required: false, confidence: 0.5 },
  { source: "parent", accommodation: "visual_schedule", required: true, confidence: 0.7 },
  {
    token: "large_print",
    source: "parent_approved_recommendation",
    required: false,
    recommendationId: "00000000-0000-4000-8000-000000000001",
  },
];

describeDb("persistAppliedRecommendation — governed accommodation entries (Postgres)", () => {
  let db: Database;
  let tenantId: string;
  let parentId: string;
  let learnerId: string;

  async function latestRevision() {
    const [row] = await db
      .select()
      .from(learnerAdaptiveProfiles)
      .where(eq(learnerAdaptiveProfiles.learnerId, learnerId))
      .orderBy(desc(learnerAdaptiveProfiles.profileVersion))
      .limit(1);
    return row;
  }

  const namesOf = (accommodations: unknown) =>
    (accommodations as Array<Record<string, unknown>>).map((a) => a.accommodation ?? a.token);

  beforeAll(async () => {
    db = createDb(DATABASE_URL!);
    tenantId = randomUUID();
    parentId = randomUUID();
    learnerId = randomUUID();
    await db.insert(tenants).values({ id: tenantId, name: "apply-acc-test", type: "B2C_FAMILY" });
    await db.insert(users).values({
      id: parentId,
      tenantId,
      name: "Acc Parent",
      role: "PARENT",
      email: `apply-acc-${tenantId}@test.local`,
    });
    await db.insert(learners).values({
      id: learnerId,
      tenantId,
      userId: parentId,
      parentId,
      name: "Acc Learner",
      gradeLevel: "4",
      curriculumAlignment: { grade_band: "4", delivery_level: "4" },
    });
    await db.insert(brainStates).values({
      tenantId,
      learnerId,
      activeAccommodations: ["extra_time", "read_aloud", "large_print"],
      functioningLevelProfile: { level: "STANDARD" },
      curriculumAlignment: { grade_band: "4", delivery_level: "4" },
      masteryLevels: { math: 0.5 },
    });
    await db.insert(learnerAdaptiveProfiles).values({
      tenantId,
      learnerId,
      profileVersion: 1,
      enrolledGrade: "4",
      targetCurriculumGrade: "4",
      accommodations: SEEDED_ACCOMMODATIONS,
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

  it("accommodation_add writes the canonical AccommodationEntry shape the governed readers see", async () => {
    const r = rec(learnerId, tenantId, "accommodation_add", "graphic_organizer", 0.72);
    const outcome = await persistAppliedRecommendation(db, log, r, ACTOR);
    expect(outcome.ok).toBe(true);

    const governing = await selectGoverningRevision(db, { tenantId, learnerId });
    expect(governing?.revisionReason).toBe("recommendation_effect");
    const entries = governing!.accommodations as Array<Record<string, unknown>>;
    const added = entries.find((a) => a.accommodation === "graphic_organizer");
    expect(added).toEqual({
      source: "parent_approved_recommendation",
      accommodation: "graphic_organizer",
      required: false,
      confidence: 0.72,
      recommendationId: r.id,
    });
    // Every entry on the new revision is canonical: a legacy `{ token }` row
    // carried forward from the base is normalized onto `accommodation`.
    for (const entry of entries) {
      expect(typeof entry.accommodation, JSON.stringify(entry)).toBe("string");
      expect(entry).not.toHaveProperty("token");
      expect(typeof entry.source).toBe("string");
      expect(typeof entry.required).toBe("boolean");
      expect(typeof entry.confidence).toBe("number");
    }
    expect(namesOf(entries)).toContain("large_print");
    // The required (never-fade) entries survive the add untouched.
    expect(requiredAccommodationsOf(governing)).toEqual(["extra_time", "visual_schedule"]);
  });

  it("re-adding an accommodation already on file (any spelling) does not duplicate it", async () => {
    const before = await latestRevision();
    const outcome = await persistAppliedRecommendation(
      db,
      log,
      rec(learnerId, tenantId, "accommodation_add", "Read Aloud"),
      ACTOR,
    );
    expect(outcome.ok).toBe(true);
    const after = await latestRevision();
    expect(after.profileVersion).toBe(before.profileVersion + 1);
    expect(namesOf(after.accommodations).filter((n) => String(n).toLowerCase().replace(/[\s_-]+/g, "_") === "read_aloud")).toHaveLength(1);
  });

  it("accommodation_remove removes a canonical non-required entry the synthesizer wrote", async () => {
    const outcome = await persistAppliedRecommendation(
      db,
      log,
      rec(learnerId, tenantId, "accommodation_remove", "read_aloud"),
      ACTOR,
    );
    expect(outcome.ok).toBe(true);
    const after = await latestRevision();
    expect(namesOf(after.accommodations)).not.toContain("read_aloud");
    expect(requiredAccommodationsOf(after)).toEqual(["extra_time", "visual_schedule"]);
  });

  it("accommodation_remove removes a legacy { token } row a pre-fix apply wrote", async () => {
    // A fresh legacy base: the governing revision still holds the token row.
    const [newest] = await db
      .select({ v: learnerAdaptiveProfiles.profileVersion })
      .from(learnerAdaptiveProfiles)
      .where(eq(learnerAdaptiveProfiles.learnerId, learnerId))
      .orderBy(desc(learnerAdaptiveProfiles.profileVersion))
      .limit(1);
    await db.insert(learnerAdaptiveProfiles).values({
      tenantId,
      learnerId,
      profileVersion: newest.v + 1,
      enrolledGrade: "4",
      targetCurriculumGrade: "4",
      accommodations: SEEDED_ACCOMMODATIONS,
      revisionReason: "recommendation_effect",
      reviewStatus: "approved",
    });
    const outcome = await persistAppliedRecommendation(
      db,
      log,
      rec(learnerId, tenantId, "accommodation_remove", "large_print"),
      ACTOR,
    );
    expect(outcome.ok).toBe(true);
    const after = await latestRevision();
    expect(namesOf(after.accommodations)).not.toContain("large_print");
    expect(namesOf(after.accommodations)).toContain("read_aloud");
  });

  it.each([
    ["an IEP-sourced required entry", "extra_time", { source: "iep", required: true }],
    ["a parent-sourced REQUIRED entry", "visual_schedule", { source: "parent", required: true }],
    ["a school (teacher)-sourced entry, matched across spelling", "quiet_space", { source: "teacher", required: false }],
    ["a therapist-sourced entry", "fidget_tool", { source: "therapist", required: false }],
  ])("accommodation_remove of %s is REFUSED with a typed reason and writes nothing", async (_label, token, entry) => {
    const before = await latestRevision();
    const r = rec(learnerId, tenantId, "accommodation_remove", token);
    const outcome = await persistAppliedRecommendation(db, log, r, ACTOR);
    expect(outcome.ok).toBe(false);
    if (outcome.ok) return;
    expect(outcome.reason).toBe("accommodation_removal_refused");
    expect(outcome.refusal).toMatchObject({
      code: "accommodation_removal_refused",
      requested: token,
      protectedEntry: expect.objectContaining(entry),
    });
    // Nothing landed: no revision, no brain command for this recommendation.
    const after = await latestRevision();
    expect(after.profileVersion).toBe(before.profileVersion);
    const commands = await db
      .select()
      .from(adaptiveEventOutbox)
      .where(eq(adaptiveEventOutbox.idempotencyKey, `brain-cmd:recommendation-effect:${r.id}`));
    expect(commands).toHaveLength(0);
    // Lane T review: the refusal line is live (the route log); it names the
    // refusal code and the protecting source, never the accommodation itself
    // next to the learner id.
    const line = log.warn.mock.calls
      .map((c) => c[0] as Record<string, unknown>)
      .filter((o) => o?.event === "recommendation.accommodation_removal_refused" && o.recommendationId === r.id)
      .at(-1);
    expect(line).toMatchObject({ learnerId, refusalCode: "accommodation_removal_refused", protectedSource: entry.source, protectedRequired: entry.required });
    expect(JSON.stringify(line)).not.toContain(token);
  });
});
