/**
 * Drizzle-backed persistence for the recommendations-v2 table.
 *
 * Contract (ADR 0011 §5): tenant/school/district scope is populated by the
 * store FROM THE AUTHORITATIVE LEARNER ROW at creation, never from request
 * input. A create with a tenant mismatch against the learner row throws —
 * a recommendation must never exist outside its learner's tenant.
 */

import { and, desc, eq, inArray, sql } from "drizzle-orm";
import type { Database } from "@aivo/db";
import {
  RECOMMENDATION_V2_OPEN_STATUSES,
  learners,
  profileRecommendationSnapshots,
  profileRecommendationsV2,
} from "@aivo/db";
import type {
  AppliedReceipt,
  BrainSnapshot,
  ProfileRecommendation,
  RecommendationDecisionScope,
  RecommendationEvidence,
  RequiredRecipient,
} from "./types.js";
import type { UpdateGuard } from "./recommendation-store.js";
import { DAY_MS, PROGRESSION_EXPIRY_DAYS, PROGRESSION_POLICY_VERSIONS, PROGRESSION_UNANSWERED_STATUSES } from "./progression-timing.js";

export function rowToRecommendation(
  row: typeof profileRecommendationsV2.$inferSelect,
): ProfileRecommendation {
  return {
    id: row.id,
    learnerId: row.learnerId,
    tenantId: row.tenantId,
    schoolId: row.schoolId ?? null,
    districtId: row.districtId ?? null,
    type: row.type as ProfileRecommendation["type"],
    title: row.title,
    parentSummary: row.parentSummary,
    teacherSummary: row.teacherSummary ?? null,
    therapistSummary: row.therapistSummary ?? null,
    caregiverSummary: row.caregiverSummary ?? null,
    learnerSummary: row.learnerSummary ?? null,
    decisionScope: (row.decisionScope as RecommendationDecisionScope) ?? "family_b2c",
    districtCategory: row.districtCategory ?? null,
    currentValue: row.currentValue,
    proposedValue: row.proposedValue,
    amendedValue: row.amendedValue ?? undefined,
    confidence: row.confidence,
    evidenceSufficiency:
      (row.evidenceSufficiency as ProfileRecommendation["evidenceSufficiency"]) ?? "minimal",
    severity: (row.severity as ProfileRecommendation["severity"]) ?? "notice",
    evidence: (row.evidenceJson as RecommendationEvidence[]) ?? [],
    findingId: row.findingId ?? null,
    baseProfileVersion: row.baseProfileVersion ?? null,
    baseObservedStateVersion: row.baseObservedStateVersion ?? null,
    safety: {
      requiresParentApproval: true,
      affectsIEP: row.affectsIep,
      affectsInstructionalAccess: row.affectsInstructionalAccess,
      reversible: row.reversible,
    },
    status: row.status as ProfileRecommendation["status"],
    dedupKey: row.dedupKey ?? null,
    cooldownUntil: row.cooldownUntil ? row.cooldownUntil.toISOString() : null,
    expiresAt: row.expiresAt ? row.expiresAt.toISOString() : null,
    supersededBy: row.supersededBy ?? null,
    decidedBy: row.decidedBy ?? null,
    decidedRole: row.decidedRole ?? null,
    decidedAt: row.decidedAt ? row.decidedAt.toISOString() : null,
    appliedReceipt: (row.appliedReceipt as AppliedReceipt | null) ?? null,
    requiredRecipients: (row.requiredRecipients as RequiredRecipient[]) ?? [],
    modelVersion: row.modelVersion ?? null,
    policyVersion: row.policyVersion ?? null,
    promptVersion: row.promptVersion ?? null,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
    appliedAt: row.appliedAt ? row.appliedAt.toISOString() : undefined,
    declineReason: row.declineReason ?? undefined,
  };
}

export class DrizzleRecommendationStore {
  constructor(private readonly db: Database) {}

  /**
   * Create a recommendation. Tenant/school/district scope comes from the
   * learner row; the caller's tenantId (when provided) is validated against
   * it — mismatch throws rather than persisting a mis-scoped row.
   */
  async create(rec: ProfileRecommendation): Promise<ProfileRecommendation> {
    const [learner] = await this.db
      .select({
        tenantId: learners.tenantId,
        schoolId: learners.schoolId,
        districtId: learners.districtId,
      })
      .from(learners)
      .where(eq(learners.id, rec.learnerId))
      .limit(1);
    if (!learner) {
      throw new Error(`recommendation_create_learner_not_found:${rec.learnerId}`);
    }
    if (rec.tenantId && rec.tenantId !== learner.tenantId) {
      throw new Error(
        `recommendation_create_tenant_mismatch:${rec.learnerId}:${rec.tenantId}`,
      );
    }
    const [row] = await this.db
      .insert(profileRecommendationsV2)
      .values({
        id: rec.id,
        learnerId: rec.learnerId,
        tenantId: learner.tenantId,
        schoolId: learner.schoolId ?? null,
        districtId: learner.districtId ?? null,
        type: rec.type,
        title: rec.title,
        parentSummary: rec.parentSummary,
        teacherSummary: rec.teacherSummary ?? null,
        therapistSummary: rec.therapistSummary ?? null,
        caregiverSummary: rec.caregiverSummary ?? null,
        learnerSummary: rec.learnerSummary ?? null,
        // Absent → the column default ('family_b2c') applies.
        decisionScope: rec.decisionScope ?? undefined,
        districtCategory: rec.districtCategory ?? null,
        currentValue: rec.currentValue,
        proposedValue: rec.proposedValue,
        amendedValue: rec.amendedValue,
        confidence: rec.confidence,
        evidenceSufficiency: rec.evidenceSufficiency,
        severity: rec.severity,
        evidenceJson: rec.evidence,
        findingId: rec.findingId ?? null,
        baseProfileVersion: rec.baseProfileVersion ?? null,
        baseObservedStateVersion: rec.baseObservedStateVersion ?? null,
        requiresParentApproval: rec.safety.requiresParentApproval,
        affectsIep: rec.safety.affectsIEP,
        affectsInstructionalAccess: rec.safety.affectsInstructionalAccess,
        reversible: rec.safety.reversible,
        status: rec.status,
        dedupKey: rec.dedupKey ?? null,
        cooldownUntil: rec.cooldownUntil ? new Date(rec.cooldownUntil) : null,
        expiresAt: rec.expiresAt ? new Date(rec.expiresAt) : null,
        requiredRecipients: rec.requiredRecipients ?? [],
        modelVersion: rec.modelVersion ?? null,
        policyVersion: rec.policyVersion ?? null,
        promptVersion: rec.promptVersion ?? null,
        declineReason: rec.declineReason,
      })
      .returning();
    return rowToRecommendation(row);
  }

  async get(id: string): Promise<ProfileRecommendation | undefined> {
    const [row] = await this.db
      .select()
      .from(profileRecommendationsV2)
      .where(eq(profileRecommendationsV2.id, id));
    return row ? rowToRecommendation(row) : undefined;
  }

  /**
   * Patch a row. With `guard.expectStatusIn` this is a compare-and-swap:
   * `WHERE id AND status IN (…)` — zero rows updated returns null (CAS
   * miss; a concurrent decision moved the row first) and the caller
   * re-reads to answer a typed conflict. Without the guard the historic
   * semantics hold (undefined = row not found). An explicit `null` in the
   * patch CLEARS decision fields (stale-base revert to PENDING); `undefined`
   * leaves a column untouched.
   */
  async update(
    id: string,
    patch: Partial<ProfileRecommendation>,
    guard?: UpdateGuard,
  ): Promise<ProfileRecommendation | undefined | null> {
    const r = profileRecommendationsV2;
    const where = and(
      eq(r.id, id),
      guard?.expectStatusIn ? inArray(r.status, guard.expectStatusIn) : undefined,
      guard?.requireBeforeDeadline ? sql`(NOT (${inArray(r.status, PROGRESSION_UNANSWERED_STATUSES)}) OR
        COALESCE(${r.expiresAt},
          CASE WHEN ${r.type} = 'delivery_level_change' AND ${inArray(r.policyVersion, PROGRESSION_POLICY_VERSIONS)}
          THEN ${r.createdAt} + ${PROGRESSION_EXPIRY_DAYS * DAY_MS} * interval '1 millisecond' END,
          'infinity'::timestamp) > (clock_timestamp() AT TIME ZONE 'UTC'))` : undefined,
    );
    const write = (db: Pick<Database, "update">) => db
      .update(profileRecommendationsV2)
      .set({
        status: patch.status,
        amendedValue: patch.amendedValue,
        appliedAt: patch.appliedAt ? new Date(patch.appliedAt) : undefined,
        declineReason: patch.declineReason,
        decidedBy: patch.decidedBy,
        decidedRole: patch.decidedRole,
        decidedAt:
          patch.decidedAt === null ? null : patch.decidedAt ? new Date(patch.decidedAt) : undefined,
        appliedReceipt: patch.appliedReceipt ?? undefined,
        supersededBy: patch.supersededBy ?? undefined,
        cooldownUntil: patch.cooldownUntil ? new Date(patch.cooldownUntil) : undefined,
        updatedAt: new Date(),
      })
      .where(where)
      .returning();
    const [row] = guard?.requireBeforeDeadline
      ? await this.db.transaction(async (tx) => {
          await tx.select({ id: r.id }).from(r).where(eq(r.id, id)).for("update");
          return write(tx);
        })
      : await write(this.db);
    if (row) return rowToRecommendation(row);
    return guard?.expectStatusIn || guard?.requireBeforeDeadline ? null : undefined;
  }

  async listByLearner(learnerId: string): Promise<ProfileRecommendation[]> {
    const rows = await this.db
      .select()
      .from(profileRecommendationsV2)
      .where(eq(profileRecommendationsV2.learnerId, learnerId))
      .orderBy(desc(profileRecommendationsV2.createdAt));
    return rows.map(rowToRecommendation);
  }

  /** Open rows (dedup scope) for a learner, optionally by dedup key. */
  async listOpenByLearner(
    learnerId: string,
    dedupKey?: string,
  ): Promise<ProfileRecommendation[]> {
    const conditions = [
      eq(profileRecommendationsV2.learnerId, learnerId),
      inArray(profileRecommendationsV2.status, [...RECOMMENDATION_V2_OPEN_STATUSES]),
    ];
    if (dedupKey) conditions.push(eq(profileRecommendationsV2.dedupKey, dedupKey));
    const rows = await this.db
      .select()
      .from(profileRecommendationsV2)
      .where(and(...conditions))
      .orderBy(desc(profileRecommendationsV2.createdAt));
    return rows.map(rowToRecommendation);
  }

  async recordSnapshot(snapshot: BrainSnapshot, recommendationId: string): Promise<void> {
    await this.db.insert(profileRecommendationSnapshots).values({
      recommendationId,
      learnerId: snapshot.learnerId,
      beforeJson: snapshot.before,
      afterJson: snapshot.after,
    });
  }
}
