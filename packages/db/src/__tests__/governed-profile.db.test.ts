/**
 * Governing-revision selector (governed-profile.ts) against REAL Postgres.
 *
 * Pinned guarantees:
 *   - the governing revision is the newest APPROVED one by profile_version,
 *     however many newer pending/superseded revisions exist — the historic
 *     "10 newest of any status, then find approved" window lost it at 10;
 *   - a newer pending revision never displaces it and is reported by
 *     selectNewerRevisionContext (its own query) with the non-governing count;
 *   - tenant scoping: a row with the same learner_id under another tenant
 *     is invisible, even when it is approved and newer;
 *   - a learner with no approved revision has no governing revision (null),
 *     and its pending revisions are still reported.
 *
 * Needs a migrated database in DATABASE_URL (run with
 * `DATABASE_URL=… npx vitest run src/__tests__/governed-profile.db.test.ts`).
 * Skips without one on ordinary runs; under AIVO_REQUIRE_DB_CERTIFICATION=1 a
 * missing database FAILS instead of skipping.
 */
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { desc, eq, inArray } from "drizzle-orm";
import { createDb } from "../index.js";
import { learnerAdaptiveProfiles } from "../schema/adaptive.js";
import {
  selectGoverningRevision,
  selectNewerRevisionContext,
} from "../governed-profile.js";

const url = process.env.DATABASE_URL;
if (!url && process.env.AIVO_REQUIRE_DB_CERTIFICATION === "1") {
  throw new Error(
    "AIVO_REQUIRE_DB_CERTIFICATION=1 but DATABASE_URL is not set — the governed-profile selector suite must execute, not skip",
  );
}

describe.runIf(!!url)("governing-revision selector (live Postgres)", () => {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let db: any;
  const learnerIds: string[] = [];

  function revision(
    tenantId: string,
    learnerId: string,
    profileVersion: number,
    reviewStatus: "approved" | "pending_review" | "superseded",
    revisionReason = "evidence_synthesis",
  ) {
    return {
      tenantId,
      learnerId,
      profileVersion,
      enrolledGrade: "6",
      targetCurriculumGrade: "6",
      academicPlacements: {},
      revisionReason,
      reviewStatus,
    };
  }

  function newLearner() {
    const learnerId = randomUUID();
    learnerIds.push(learnerId);
    return { tenantId: randomUUID(), learnerId };
  }

  beforeAll(() => {
    db = createDb(url!, { max: 2 });
  });

  afterAll(async () => {
    if (learnerIds.length > 0) {
      await db.delete(learnerAdaptiveProfiles).where(inArray(learnerAdaptiveProfiles.learnerId, learnerIds));
    }
    await db.$client?.end?.({ timeout: 2 });
  });

  it("finds the approved revision beneath more than ten newer pending/superseded revisions", async () => {
    const { tenantId, learnerId } = newLearner();
    const [approved] = await db
      .insert(learnerAdaptiveProfiles)
      .values(revision(tenantId, learnerId, 1, "approved", "baseline"))
      .returning();
    // v2..v13: twelve newer non-approved rows, alternating statuses; v13 is
    // the newest pending one.
    const newer = Array.from({ length: 12 }, (_, i) =>
      revision(tenantId, learnerId, i + 2, i % 2 === 0 ? "superseded" : "pending_review"),
    );
    await db.insert(learnerAdaptiveProfiles).values(newer);

    // The historic window (10 newest of any status) holds no approved row.
    const window: Array<{ reviewStatus: string }> = await db
      .select({ reviewStatus: learnerAdaptiveProfiles.reviewStatus })
      .from(learnerAdaptiveProfiles)
      .where(eq(learnerAdaptiveProfiles.learnerId, learnerId))
      .orderBy(desc(learnerAdaptiveProfiles.profileVersion))
      .limit(10);
    expect(window.some((r) => r.reviewStatus === "approved")).toBe(false);

    const governing = await selectGoverningRevision(db, { tenantId, learnerId });
    expect(governing?.id).toBe(approved.id);
    expect(governing?.profileVersion).toBe(1);
    expect(governing?.reviewStatus).toBe("approved");

    const ctx = await selectNewerRevisionContext(db, { tenantId, learnerId, governingVersion: 1 });
    expect(ctx.newestPending?.profileVersion).toBe(13);
    expect(ctx.newestPending?.createdAt).toBeInstanceOf(Date);
    expect(ctx.newerNonGoverningCount).toBe(12);
  });

  it("a newer pending revision never displaces the governing one; a newer approved one does", async () => {
    const { tenantId, learnerId } = newLearner();
    const [v1] = await db
      .insert(learnerAdaptiveProfiles)
      .values(revision(tenantId, learnerId, 1, "approved", "baseline"))
      .returning();
    const [v2] = await db
      .insert(learnerAdaptiveProfiles)
      .values(revision(tenantId, learnerId, 2, "pending_review"))
      .returning();

    expect((await selectGoverningRevision(db, { tenantId, learnerId }))?.id).toBe(v1.id);
    const ctx = await selectNewerRevisionContext(db, { tenantId, learnerId, governingVersion: 1 });
    expect(ctx.newestPending?.id).toBe(v2.id);
    expect(ctx.newerNonGoverningCount).toBe(1);

    const [v3] = await db
      .insert(learnerAdaptiveProfiles)
      .values(revision(tenantId, learnerId, 3, "approved", "recommendation_effect"))
      .returning();
    expect((await selectGoverningRevision(db, { tenantId, learnerId }))?.id).toBe(v3.id);
    // Nothing is newer than the new head.
    expect(await selectNewerRevisionContext(db, { tenantId, learnerId, governingVersion: 3 })).toEqual({
      newestPending: null,
      newerNonGoverningCount: 0,
    });
  });

  it("is tenant-scoped: the same learner_id under another tenant never leaks", async () => {
    const { tenantId, learnerId } = newLearner();
    const foreignTenant = randomUUID();
    const [own] = await db
      .insert(learnerAdaptiveProfiles)
      .values(revision(tenantId, learnerId, 1, "approved", "baseline"))
      .returning();
    // Foreign rows are NEWER on both axes: an approved v5 and a pending v6.
    await db
      .insert(learnerAdaptiveProfiles)
      .values([
        revision(foreignTenant, learnerId, 5, "approved"),
        revision(foreignTenant, learnerId, 6, "pending_review"),
      ]);

    expect((await selectGoverningRevision(db, { tenantId, learnerId }))?.id).toBe(own.id);
    expect(await selectNewerRevisionContext(db, { tenantId, learnerId, governingVersion: 1 })).toEqual({
      newestPending: null,
      newerNonGoverningCount: 0,
    });
    // And the foreign tenant sees only its own rows.
    expect((await selectGoverningRevision(db, { tenantId: foreignTenant, learnerId }))?.profileVersion).toBe(5);
  });

  it("no approved revision → null, and pending revisions are still reported", async () => {
    const { tenantId, learnerId } = newLearner();
    await db
      .insert(learnerAdaptiveProfiles)
      .values([revision(tenantId, learnerId, 1, "superseded"), revision(tenantId, learnerId, 2, "pending_review")]);

    expect(await selectGoverningRevision(db, { tenantId, learnerId })).toBeNull();
    const ctx = await selectNewerRevisionContext(db, { tenantId, learnerId, governingVersion: 0 });
    expect(ctx.newestPending?.profileVersion).toBe(2);
    expect(ctx.newerNonGoverningCount).toBe(2);
  });
});
