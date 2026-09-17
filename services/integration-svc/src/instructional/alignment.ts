/**
 * Classroom Sync — automatic curriculum alignment for imported classwork.
 *
 * Deterministic rules first (subject/course context → active published
 * curriculum version → unit/objective keyword match), producing a versioned
 * resolution with confidence and a plain-language rationale. Alignment is
 * AUTOMATIC: a confident match binds as ALIGNED and becomes instructional
 * authority without a teacher approval step; an ambiguous or unalignable
 * item lands UNRESOLVED and can only serve as truthfully-labeled
 * supplemental work. Teacher actions are corrections and exclusions
 * (class-scoped, R04), not gates — an EXCLUDED row is never overwritten by
 * re-resolution, and a TEACHER-sourced correction is preserved until the
 * item itself changes at source. Every transition appends to status_events;
 * edits never erase provenance.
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
/** Policy that maps a scored suggestion to a machine state. Bump on any
 * threshold/shape change so stored resolutions are distinguishable. */
export const ALIGNMENT_POLICY_VERSION = "align-policy-v2-machine";
/** ALIGNED requires a unit + at least one objective AND this confidence.
 * The score is deterministic vocabulary overlap against the class's own
 * active published curriculum — validated evidence, not a model score. */
export const ALIGNED_CONFIDENCE_MIN = 0.6;

export type AlignmentMachineState =
  | "RESOLVING"
  | "ALIGNED"
  | "UNRESOLVED"
  | "UNAVAILABLE"
  | "EXCLUDED"
  | "SUPERSEDED";

/**
 * Rows written before migration 0270 (and fake rows in tests) may carry only
 * the legacy review decision; map it to the equivalent machine state.
 */
export function machineStateFromLegacyReview(
  reviewStatus: string | null | undefined,
): AlignmentMachineState {
  switch (reviewStatus) {
    case "APPROVED":
    case "EDITED":
      return "ALIGNED";
    case "REJECTED":
    case "IGNORED":
      return "EXCLUDED";
    case "SUPPLEMENTAL":
      return "UNRESOLVED";
    default:
      return "RESOLVING";
  }
}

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
 * B05 (pure): pick the effective syllabus assignment for a classroom.
 * A known classroom subject aligns ONLY against that subject's assignment;
 * without a classroom subject a single active assignment is unambiguous,
 * while several candidates are not — unresolved beats aligning classwork
 * to an unrelated subject's first assignment.
 */
export function chooseAssignmentForClassSubject<T extends { subject: unknown }>(
  assignments: T[],
  classSubject: string | undefined,
): T | undefined {
  if (classSubject) {
    return assignments.find((a) => String(a.subject).toLowerCase() === classSubject);
  }
  return assignments.length === 1 ? assignments[0] : undefined;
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
  // B05: never fall back to an unrelated subject's syllabus.
  const assignment = chooseAssignmentForClassSubject<{
    versionId: string;
    subject: string;
    scopeType: string;
  }>(assignments, subject);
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
 * Resolve (or re-resolve) the alignment for each item. Automatic: a
 * confident, evidence-backed match binds as ALIGNED with no approval step;
 * anything else is UNRESOLVED (or UNAVAILABLE for withdrawn items). Each
 * resolution is bound to the item's content fingerprint, this policy
 * version, and the connection's grant generation. Teacher corrections
 * (alignmentSource TEACHER) and exclusions (EXCLUDED) are never overwritten
 * here — ingest resets them to AUTO/RESOLVING only when the item itself
 * changes at source.
 */
export async function upsertAlignmentSuggestions(
  db: any,
  connection: {
    id: string;
    tenantId: string;
    config?: Record<string, unknown> | null;
    connectedAt?: Date | string | null;
  },
  itemRowIds: string[],
): Promise<{ suggested: number; aligned: number; unresolved: number }> {
  const now = new Date();
  const result = { suggested: 0, aligned: 0, unresolved: 0 };
  const authorizationGeneration = connection.connectedAt
    ? new Date(connection.connectedAt).toISOString()
    : null;

  for (const itemId of itemRowIds) {
    const [item] = await db
      .select({
        id: externalClassworkItems.id,
        contentFingerprint: externalClassworkItems.contentFingerprint,
        deletedAt: externalClassworkItems.deletedAt,
        sourceState: externalClassworkItems.sourceState,
      })
      .from(externalClassworkItems)
      .where(eq(externalClassworkItems.id, itemId))
      .limit(1);
    if (!item) continue;

    const withdrawn = Boolean(item.deletedAt) || item.sourceState === "DELETED";
    const suggestion = withdrawn ? null : await suggestAlignment(db, itemId);
    const machineState: AlignmentMachineState = withdrawn
      ? "UNAVAILABLE"
      : suggestion !== null &&
          suggestion.unitId &&
          suggestion.objectiveIds.length > 0 &&
          suggestion.confidence >= ALIGNED_CONFIDENCE_MIN
        ? "ALIGNED"
        : "UNRESOLVED";
    const transitionEvent = JSON.stringify([
      { at: now.toISOString(), to: machineState, actorId: null, reason: "machine_resolution" },
    ]);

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
          (withdrawn
            ? "The source item was deleted or withdrawn upstream."
            : "No published curriculum could be resolved for this course — link a syllabus or map the course, or correct the match."),
        rulesVersion: ALIGNMENT_RULES_VERSION,
        machineState,
        sourceFingerprint: item.contentFingerprint ?? null,
        policyVersion: ALIGNMENT_POLICY_VERSION,
        authorizationGeneration,
        resolvedAt: now,
        statusEvents: JSON.parse(transitionEvent),
        updatedAt: now,
      })
      .onConflictDoUpdate({
        target: [externalContentAlignments.classworkItemId],
        set: {
          subject: suggestion?.subject ?? null,
          curriculumVersionId: suggestion?.curriculumVersionId ?? null,
          unitId: suggestion?.unitId ?? null,
          objectiveIds: suggestion?.objectiveIds ?? [],
          confidence: suggestion?.confidence ?? null,
          rationale: suggestion?.rationale ?? null,
          rulesVersion: ALIGNMENT_RULES_VERSION,
          machineState,
          sourceFingerprint: item.contentFingerprint ?? null,
          policyVersion: ALIGNMENT_POLICY_VERSION,
          authorizationGeneration,
          resolvedAt: now,
          // Append a transition event only when the state actually moves —
          // steady-state re-resolutions must not grow the log unbounded.
          statusEvents: sql`CASE WHEN ${externalContentAlignments.machineState} = ${machineState} THEN ${externalContentAlignments.statusEvents} ELSE ${externalContentAlignments.statusEvents} || ${transitionEvent}::jsonb END`,
          updatedAt: now,
        },
        // Machine refresh never overwrites a teacher correction or an
        // explicit exclusion; ingest flips those back to AUTO/RESOLVING
        // when (and only when) the source content changes.
        setWhere: sql`${externalContentAlignments.alignmentSource} = 'AUTO' AND ${externalContentAlignments.machineState} <> 'EXCLUDED'`,
      });
    result.suggested++;
    if (machineState === "ALIGNED") result.aligned++;
    if (machineState === "UNRESOLVED") result.unresolved++;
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

/** Human decisions move the machine state too: corrections confirm the
 * binding, reject/ignore are explicit exclusions, supplemental demotes. */
const ACTION_TO_MACHINE_STATE: Record<Exclude<ReviewAction, "pin" | "unpin">, AlignmentMachineState> = {
  approve: "ALIGNED",
  edit: "ALIGNED",
  reject: "EXCLUDED",
  supplemental: "UNRESOLVED",
  ignore: "EXCLUDED",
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
      machineState: ACTION_TO_MACHINE_STATE[input.action],
      resolvedAt: now,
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
