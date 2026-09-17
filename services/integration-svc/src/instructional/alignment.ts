/**
 * Classroom Sync — curriculum-alignment pipeline for imported classwork.
 *
 * Deterministic rules first (subject/course context → active published
 * curriculum version → unit/objective keyword match), producing a versioned
 * suggestion with confidence and a plain-language rationale. Teacher review
 * is REQUIRED before an item becomes instructional authority, unless
 * district policy explicitly enables high-confidence auto-approval
 * (connection.config.reviewPolicy.autoApproveThreshold). Every transition
 * appends to status_events — edits never erase provenance.
 */
import { and, eq, inArray, isNull, sql } from "drizzle-orm";
import {
  curriculumAssignments,
  curriculumUnitObjectives,
  curriculumVersionUnits,
  curriculumVersions,
  classrooms,
  externalClassworkItems,
  externalContentAlignments,
  externalCourseMappings,
} from "@aivo/db";
import { jaccard, nameTokens } from "./matching.js";

export const ALIGNMENT_RULES_VERSION = "align-rules-v1";

export interface AlignmentSuggestion {
  subject?: string;
  curriculumVersionId?: string;
  unitId?: string;
  objectiveIds: string[];
  standardIds: string[];
  confidence: number;
  rationale: string;
}

/** Pure: score an item against one unit's title/topics/objectives. */
export function scoreUnitMatch(
  itemText: string,
  unit: { title: string; topics: unknown },
  objectives: Array<{ id: string; objectiveText: string }>,
): { unitScore: number; objectiveScores: Array<{ id: string; score: number }> } {
  const itemTokens = nameTokens(itemText);
  const topicText = Array.isArray(unit.topics) ? unit.topics.map(String).join(" ") : "";
  const unitScore = jaccard(itemTokens, nameTokens(`${unit.title} ${topicText}`));
  const objectiveScores = objectives
    .map((o) => ({ id: o.id, score: jaccard(itemTokens, nameTokens(o.objectiveText)) }))
    .filter((o) => o.score > 0.1)
    .sort((a, b) => b.score - a.score);
  return { unitScore, objectiveScores };
}

/**
 * Build a deterministic alignment suggestion for one imported item, using
 * the CONFIRMED course mapping's classroom to find the active published
 * curriculum. Returns null when no curriculum is resolvable — the item is
 * then reviewable only as SUPPLEMENTAL, never silently authoritative.
 */
export async function suggestAlignment(db: any, itemRowId: string): Promise<AlignmentSuggestion | null> {
  const [item] = await db
    .select()
    .from(externalClassworkItems)
    .where(eq(externalClassworkItems.id, itemRowId))
    .limit(1);
  if (!item) return null;

  const [mapping] = await db
    .select()
    .from(externalCourseMappings)
    .where(
      and(
        eq(externalCourseMappings.externalCourseId, item.externalCourseId),
        inArray(externalCourseMappings.mappingStatus, ["CONFIRMED", "AUTO_MATCHED"]),
      ),
    )
    .limit(1);
  if (!mapping?.aivoClassId) return null;

  const [classroom] = await db
    .select()
    .from(classrooms)
    .where(eq(classrooms.id, mapping.aivoClassId))
    .limit(1);
  const subject: string | undefined = classroom?.subject ? String(classroom.subject).toLowerCase() : undefined;

  // Active published curriculum for the classroom scope (school/district
  // scopes are the resolver's job; classroom scope is the teacher's own).
  const today = new Date().toISOString().slice(0, 10);
  const assignments = await db
    .select({
      versionId: curriculumAssignments.curriculumVersionId,
      subject: curriculumAssignments.subject,
      scopeType: curriculumAssignments.scopeType,
    })
    .from(curriculumAssignments)
    .innerJoin(curriculumVersions, eq(curriculumAssignments.curriculumVersionId, curriculumVersions.id))
    .where(
      and(
        eq(curriculumAssignments.scopeId, String(mapping.aivoClassId)),
        eq(curriculumAssignments.status, "active"),
        eq(curriculumVersions.status, "PUBLISHED"),
        sql`${curriculumAssignments.effectiveFrom} <= ${today}`,
        sql`(${curriculumAssignments.effectiveTo} IS NULL OR ${curriculumAssignments.effectiveTo} >= ${today})`,
      ),
    );
  const assignment =
    assignments.find((a: any) => !subject || String(a.subject).toLowerCase() === subject) ?? assignments[0];
  if (!assignment) return null;

  const units = await db
    .select()
    .from(curriculumVersionUnits)
    .where(eq(curriculumVersionUnits.versionId, assignment.versionId));
  if (units.length === 0) {
    return {
      subject: assignment.subject,
      curriculumVersionId: String(assignment.versionId),
      objectiveIds: [],
      standardIds: [],
      confidence: 0.3,
      rationale: "Matched the class's published curriculum, but it has no units to align against yet.",
    };
  }

  const itemText = `${item.title} ${item.description ?? ""}`;
  let best: { unit: any; unitScore: number; objectiveScores: Array<{ id: string; score: number }> } | null = null;
  for (const unit of units) {
    const objectives = await db
      .select({ id: curriculumUnitObjectives.id, objectiveText: curriculumUnitObjectives.objectiveText })
      .from(curriculumUnitObjectives)
      .where(eq(curriculumUnitObjectives.unitId, unit.id));
    const scored = scoreUnitMatch(itemText, unit, objectives);
    if (!best || scored.unitScore + (scored.objectiveScores[0]?.score ?? 0) > best.unitScore + (best.objectiveScores[0]?.score ?? 0)) {
      best = { unit, ...scored };
    }
  }
  if (!best) return null;

  const topObjectives = best.objectiveScores.slice(0, 3);
  const confidence = Math.min(
    1,
    Number((0.4 + best.unitScore * 0.35 + (topObjectives[0]?.score ?? 0) * 0.25).toFixed(3)),
  );
  const rationale =
    topObjectives.length > 0
      ? `"${item.title}" matches unit "${best.unit.title}" and ${topObjectives.length} objective(s) by shared vocabulary.`
      : `"${item.title}" matches unit "${best.unit.title}" by title/topic vocabulary; no single objective stood out.`;

  return {
    subject: assignment.subject,
    curriculumVersionId: String(assignment.versionId),
    unitId: String(best.unit.id),
    objectiveIds: topObjectives.map((o) => o.id),
    standardIds: [],
    confidence,
    rationale,
  };
}

/**
 * Ensure an alignment row exists for each new/changed item. Auto-approval
 * happens ONLY when the district's review policy explicitly allows it and
 * the confidence clears the configured threshold; the transition is
 * recorded as AUTO with a status event, never disguised as a human review.
 */
export async function upsertAlignmentSuggestions(
  db: any,
  connection: { id: string; tenantId: string; config?: Record<string, unknown> | null },
  itemRowIds: string[],
): Promise<{ suggested: number; autoApproved: number }> {
  const now = new Date();
  const result = { suggested: 0, autoApproved: 0 };
  const reviewPolicy = ((connection.config as any)?.reviewPolicy ?? {}) as {
    autoApprove?: boolean;
    autoApproveThreshold?: number;
  };
  const threshold = typeof reviewPolicy.autoApproveThreshold === "number" ? reviewPolicy.autoApproveThreshold : 0.9;

  for (const itemId of itemRowIds) {
    const suggestion = await suggestAlignment(db, itemId);
    const autoApprove =
      reviewPolicy.autoApprove === true && suggestion !== null && suggestion.confidence >= threshold;
    const reviewStatus = autoApprove ? "APPROVED" : "PENDING";
    const statusEvent = autoApprove
      ? [{ at: now.toISOString(), from: "PENDING", to: "APPROVED", actorId: null, reason: "policy_auto_approve" }]
      : [];

    await db
      .insert(externalContentAlignments)
      .values({
        tenantId: connection.tenantId,
        classworkItemId: itemId,
        subject: suggestion?.subject ?? null,
        curriculumVersionId: suggestion?.curriculumVersionId ?? null,
        unitId: suggestion?.unitId ?? null,
        objectiveIds: suggestion?.objectiveIds ?? [],
        standardIds: suggestion?.standardIds ?? [],
        alignmentSource: "AUTO",
        confidence: suggestion?.confidence ?? null,
        rationale:
          suggestion?.rationale ??
          "No published curriculum could be resolved for this course — review as supplemental or map the course first.",
        rulesVersion: ALIGNMENT_RULES_VERSION,
        reviewStatus,
        reviewedAt: autoApprove ? now : null,
        statusEvents: statusEvent,
        updatedAt: now,
      })
      .onConflictDoUpdate({
        target: [externalContentAlignments.classworkItemId],
        set: {
          // Refresh ONLY machine suggestions still awaiting review; human
          // decisions (any other review status) are never overwritten here.
          subject: suggestion?.subject ?? null,
          curriculumVersionId: suggestion?.curriculumVersionId ?? null,
          unitId: suggestion?.unitId ?? null,
          objectiveIds: suggestion?.objectiveIds ?? [],
          confidence: suggestion?.confidence ?? null,
          rationale: suggestion?.rationale ?? null,
          rulesVersion: ALIGNMENT_RULES_VERSION,
          updatedAt: now,
        },
        setWhere: sql`${externalContentAlignments.reviewStatus} = 'PENDING' AND ${externalContentAlignments.alignmentSource} = 'AUTO'`,
      });
    result.suggested++;
    if (autoApprove) result.autoApproved++;
  }
  return result;
}

export type ReviewAction = "approve" | "edit" | "reject" | "supplemental" | "ignore" | "pin" | "unpin";

const ACTION_TO_STATUS: Record<Exclude<ReviewAction, "pin" | "unpin">, string> = {
  approve: "APPROVED",
  edit: "EDITED",
  reject: "REJECTED",
  supplemental: "SUPPLEMENTAL",
  ignore: "IGNORED",
};

export interface ReviewInput {
  action: ReviewAction;
  reviewerId: string;
  /** For `edit`: replacement mapping fields (preserved edits, not merges). */
  edit?: {
    curriculumVersionId?: string | null;
    unitId?: string | null;
    objectiveIds?: string[];
    standardIds?: string[];
    subject?: string | null;
  };
  note?: string;
  /**
   * R04: the classroom IDs the caller actually teaches. When present, the
   * alignment must belong to a course mapped to one of these classes —
   * role + tenant alone is NOT authority over another class's alignment.
   * Leave undefined ONLY for callers with tenant-wide review authority
   * (district/platform admins).
   */
  authorizedClassIds?: string[];
}

/** An `edit` referenced a curriculum version/unit/objective that does not exist in scope. */
export class AlignmentEditValidationError extends Error {
  constructor(
    public readonly field: "curriculumVersionId" | "unitId" | "objectiveIds",
    message: string,
  ) {
    super(message);
    this.name = "AlignmentEditValidationError";
  }
}

/**
 * R04: an edited alignment must reference a real curriculum version in this
 * tenant's scope, a unit of THAT version, and objectives of THAT unit —
 * otherwise an approved-looking row can point learners at another tenant's
 * (or a withdrawn) curriculum.
 */
async function validateEditReferences(
  db: any,
  tenantId: string,
  current: Record<string, any>,
  edit: NonNullable<ReviewInput["edit"]>,
): Promise<void> {
  const versionId = edit.curriculumVersionId ?? current.curriculumVersionId;
  const unitId = edit.unitId ?? current.unitId;
  const objectiveIds = edit.objectiveIds ?? [];
  if (edit.curriculumVersionId) {
    const [version] = await db
      .select({ id: curriculumVersions.id, tenantId: curriculumVersions.tenantId })
      .from(curriculumVersions)
      .where(eq(curriculumVersions.id, edit.curriculumVersionId))
      .limit(1);
    if (!version || (version.tenantId != null && String(version.tenantId) !== String(tenantId))) {
      throw new AlignmentEditValidationError(
        "curriculumVersionId",
        "curriculum version not found in this tenant",
      );
    }
  }
  if (edit.unitId) {
    if (!versionId) {
      throw new AlignmentEditValidationError("unitId", "a unit requires a curriculum version");
    }
    const [unit] = await db
      .select({ id: curriculumVersionUnits.id })
      .from(curriculumVersionUnits)
      .where(
        and(eq(curriculumVersionUnits.id, edit.unitId), eq(curriculumVersionUnits.versionId, versionId)),
      )
      .limit(1);
    if (!unit) {
      throw new AlignmentEditValidationError("unitId", "unit does not belong to the curriculum version");
    }
  }
  if (edit.objectiveIds && edit.objectiveIds.length > 0) {
    if (!unitId) {
      throw new AlignmentEditValidationError("objectiveIds", "objectives require a unit");
    }
    const rows = await db
      .select({ id: curriculumUnitObjectives.id })
      .from(curriculumUnitObjectives)
      .where(
        and(
          inArray(curriculumUnitObjectives.id, objectiveIds),
          eq(curriculumUnitObjectives.unitId, unitId),
        ),
      );
    if (rows.length !== objectiveIds.length) {
      throw new AlignmentEditValidationError(
        "objectiveIds",
        "one or more objectives do not belong to the unit",
      );
    }
  }
}

/** Apply a teacher/district review decision to one alignment. */
export async function reviewAlignment(
  db: any,
  tenantId: string,
  alignmentId: string,
  input: ReviewInput,
): Promise<Record<string, unknown> | null> {
  const now = new Date();
  const [current] = await db
    .select()
    .from(externalContentAlignments)
    .where(and(eq(externalContentAlignments.id, alignmentId), eq(externalContentAlignments.tenantId, tenantId)))
    .limit(1);
  if (!current) return null;

  // R04: a class-scoped reviewer may only touch alignments whose course is
  // mapped to a class they teach. Resolved here, in the SHARED service, so
  // every route (single, bulk, pin) is covered. Out of scope reads as
  // not-found — no existence leak.
  if (input.authorizedClassIds) {
    const [item] = await db
      .select({ externalCourseId: externalClassworkItems.externalCourseId })
      .from(externalClassworkItems)
      .where(eq(externalClassworkItems.id, current.classworkItemId))
      .limit(1);
    if (!item) return null;
    const [mapping] = await db
      .select({ aivoClassId: externalCourseMappings.aivoClassId })
      .from(externalCourseMappings)
      .where(
        and(
          eq(externalCourseMappings.externalCourseId, item.externalCourseId),
          inArray(externalCourseMappings.mappingStatus, ["CONFIRMED", "AUTO_MATCHED"]),
        ),
      )
      .limit(1);
    if (!mapping?.aivoClassId || !input.authorizedClassIds.includes(String(mapping.aivoClassId))) {
      return null;
    }
  }

  if (input.action === "edit" && input.edit) {
    await validateEditReferences(db, tenantId, current, input.edit);
  }

  if (input.action === "pin" || input.action === "unpin") {
    const [updated] = await db
      .update(externalContentAlignments)
      .set({
        pinnedAt: input.action === "pin" ? now : null,
        pinnedBy: input.action === "pin" ? input.reviewerId : null,
        statusEvents: sql`${externalContentAlignments.statusEvents} || ${JSON.stringify([
          { at: now.toISOString(), from: current.reviewStatus, to: current.reviewStatus, actorId: input.reviewerId, action: input.action },
        ])}::jsonb`,
        updatedAt: now,
      })
      .where(eq(externalContentAlignments.id, alignmentId))
      .returning();
    return updated ?? null;
  }

  const nextStatus = ACTION_TO_STATUS[input.action];
  const editSet =
    input.action === "edit" && input.edit
      ? {
          curriculumVersionId: input.edit.curriculumVersionId ?? current.curriculumVersionId,
          unitId: input.edit.unitId ?? current.unitId,
          objectiveIds: input.edit.objectiveIds ?? current.objectiveIds,
          standardIds: input.edit.standardIds ?? current.standardIds,
          subject: input.edit.subject ?? current.subject,
          alignmentSource: "TEACHER" as const,
        }
      : {};

  const [updated] = await db
    .update(externalContentAlignments)
    .set({
      ...editSet,
      reviewStatus: nextStatus,
      reviewedBy: input.reviewerId,
      reviewedAt: now,
      statusEvents: sql`${externalContentAlignments.statusEvents} || ${JSON.stringify([
        {
          at: now.toISOString(),
          from: current.reviewStatus,
          to: nextStatus,
          actorId: input.reviewerId,
          ...(input.note ? { note: input.note } : {}),
          ...(input.action === "edit" ? { edit: input.edit } : {}),
        },
      ])}::jsonb`,
      updatedAt: now,
    })
    .where(eq(externalContentAlignments.id, alignmentId))
    .returning();
  return updated ?? null;
}
