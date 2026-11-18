/**
 * Classroom Sync — instructional-focus resolver + learner queue rebuild.
 *
 * The published-curriculum resolver (brain-svc) stays authoritative for
 * WHAT the curriculum is; this module materializes an external OVERLAY —
 * the learner's prioritized instructional feed — with a configurable
 * priority ladder:
 *
 *   0   teacher-pinned active external item        (TEACHER_PINNED)
 *   100 aligned assigned item due in the window    (DUE_SOON)
 *   200 aligned newly published material           (NEW_MATERIAL)
 *   300 active curriculum objective                (CURRICULUM_ACTIVE)
 *   900 existing fallback                          (FALLBACK)
 *
 * Eligibility follows the alignment's MACHINE state (2026-09 model): an
 * ALIGNED item is instructional authority with no approval step; an
 * UNRESOLVED item still reaches the learner feed but only as
 * truthfully-labeled supplemental work in the curriculum band; EXCLUDED,
 * UNAVAILABLE, SUPERSEDED and still-RESOLVING items never materialize.
 * An ambiguous item can therefore NEVER override the published curriculum:
 * it simply never rises above band 300. Rebuilds are deterministic and
 * idempotent (natural-key upserts + supersede sweep), so replaying an event
 * converges.
 */
import { and, eq, inArray, isNull, notInArray, sql } from "drizzle-orm";
import {
  enqueueAdaptiveEvent,
  externalClassworkItems,
  externalContentAlignments,
  externalCourses,
  externalLearnerAssignments,
  learnerInstructionalQueue,
} from "@aivo/db";
import { isFeatureEnabled, isFeatureKilled } from "../lib/feature-gate.js";
import { resolveTenantSyncFlags } from "./capabilities.js";
import { machineStateFromLegacyReview } from "./alignment.js";

export const PRIORITY_BANDS = {
  TEACHER_PINNED: 0,
  DUE_SOON: 100,
  NEW_MATERIAL: 200,
  CURRICULUM_ACTIVE: 300,
  FALLBACK: 900,
} as const;

/** Due-window: items due within this horizon rank as DUE_SOON. */
const DUE_WINDOW_DAYS = 7;
/** "New material" horizon: published within this window. */
const NEW_MATERIAL_DAYS = 14;

export interface QueueEntryPlan {
  sourceType: "EXTERNAL_ASSIGNMENT" | "EXTERNAL_MATERIAL";
  itemKey: string;
  classworkItemId: string;
  alignmentId: string | null;
  priority: number;
  priorityReason: keyof typeof PRIORITY_BANDS;
  availableAt: Date | null;
  dueAt: Date | null;
  provenance: Record<string, unknown>;
}

/**
 * Pure priority decision for one learner-visible item. Returns null when
 * the item may not enter the queue at all (deleted, draft, excluded,
 * withdrawn, superseded, or still resolving).
 */
export function planQueueEntry(input: {
  item: {
    id: string;
    itemKind: string;
    sourceState: string;
    deletedAt: Date | null;
    dueAt: Date | null;
    availableAt: Date | null;
    publishedAt: Date | null;
    sourceCreatedAt: Date | null;
  };
  alignment: {
    id: string;
    reviewStatus: string;
    pinnedAt: Date | null;
    /** Absent on pre-0270 rows/fakes: derived from reviewStatus instead. */
    machineState?: string | null;
  } | null;
  provenance: Record<string, unknown>;
  now?: Date;
  /**
   * classroomSyncFocus gate: when false, external items still materialize
   * (the learner feed renders them) but priority is capped at the
   * CURRICULUM_ACTIVE band — external work can never steer instructional
   * focus above the published curriculum until the flag turns on.
   */
  focusInfluenceEnabled?: boolean;
}): QueueEntryPlan | null {
  const { item, alignment, provenance } = input;
  const now = input.now ?? new Date();
  const focusKilled = isFeatureKilled("classroomSync") || isFeatureKilled("classroomSyncFocus");
  const focusInfluence =
    !focusKilled && (input.focusInfluenceEnabled ?? isFeatureEnabled("classroomSyncFocus"));
  if (item.deletedAt || item.sourceState !== "PUBLISHED") return null;
  // B05: an item the provider has not made available yet is not queueable —
  // the audit probe enqueued a future-availableAt item as ACTIVE work. The
  // next rebuild (delta/notification/reconciliation) admits it on time.
  if (item.availableAt && item.availableAt.getTime() > now.getTime()) return null;
  if (!alignment) return null;
  const machineState = alignment.machineState ?? machineStateFromLegacyReview(alignment.reviewStatus);
  if (machineState !== "ALIGNED" && machineState !== "UNRESOLVED") {
    // EXCLUDED / UNAVAILABLE / SUPERSEDED / RESOLVING never reach the feed.
    return null;
  }
  const machineAligned = machineState === "ALIGNED";
  // Banding authority additionally requires the focus-influence gate; the
  // provenance keeps the honest alignment truth either way.
  const authoritative = machineAligned && focusInfluence;
  const isAssignment = item.itemKind !== "MATERIAL" && item.itemKind !== "ANNOUNCEMENT";
  const sourceType = isAssignment ? ("EXTERNAL_ASSIGNMENT" as const) : ("EXTERNAL_MATERIAL" as const);

  let priorityReason: keyof typeof PRIORITY_BANDS;
  if (authoritative && alignment.pinnedAt) {
    priorityReason = "TEACHER_PINNED";
  } else if (
    authoritative &&
    isAssignment &&
    item.dueAt &&
    item.dueAt.getTime() >= now.getTime() - 24 * 3600_000 &&
    item.dueAt.getTime() <= now.getTime() + DUE_WINDOW_DAYS * 24 * 3600_000
  ) {
    priorityReason = "DUE_SOON";
  } else if (
    authoritative &&
    (item.publishedAt ?? item.sourceCreatedAt) &&
    now.getTime() - (item.publishedAt ?? item.sourceCreatedAt)!.getTime() <= NEW_MATERIAL_DAYS * 24 * 3600_000
  ) {
    priorityReason = "NEW_MATERIAL";
  } else {
    // Aligned-but-old, or unresolved/supplemental: sits with the curriculum
    // band so it never outranks the active published curriculum.
    priorityReason = "CURRICULUM_ACTIVE";
  }

  return {
    sourceType,
    itemKey: item.id,
    classworkItemId: item.id,
    alignmentId: alignment.id,
    priority: PRIORITY_BANDS[priorityReason] + (item.dueAt ? Math.max(0, Math.min(99, Math.floor((item.dueAt.getTime() - now.getTime()) / 3600_000 / 24))) : 50),
    priorityReason,
    availableAt: item.availableAt,
    dueAt: item.dueAt,
    provenance: {
      ...provenance,
      supplemental: !machineAligned,
      focusInfluence,
      machineState,
      reviewStatus: alignment.reviewStatus,
    },
  };
}

/**
 * Rebuild the external overlay of one learner's instructional queue.
 * Curriculum-objective entries are owned by the resolver path and left
 * untouched; only EXTERNAL_* rows are swept.
 */
export async function rebuildLearnerQueue(
  db: any,
  tenantId: string,
  learnerId: string,
): Promise<{ active: number; superseded: number }> {
  const now = new Date();
  const syncFlags = await resolveTenantSyncFlags(db, tenantId);
  const focusInfluenceEnabled = syncFlags.classroomSync && syncFlags.classroomSyncFocus;

  const rows = await db
    .select({
      assignment: externalLearnerAssignments,
      item: externalClassworkItems,
      alignment: externalContentAlignments,
      course: externalCourses,
    })
    .from(externalLearnerAssignments)
    .innerJoin(externalClassworkItems, eq(externalLearnerAssignments.classworkItemId, externalClassworkItems.id))
    .leftJoin(externalContentAlignments, eq(externalContentAlignments.classworkItemId, externalClassworkItems.id))
    .innerJoin(externalCourses, eq(externalClassworkItems.externalCourseId, externalCourses.id))
    .where(
      and(
        eq(externalLearnerAssignments.learnerId, learnerId),
        eq(externalLearnerAssignments.tenantId, tenantId),
        isNull(externalLearnerAssignments.deletedAt),
      ),
    );

  const plans: QueueEntryPlan[] = [];
  for (const row of rows) {
    const plan = planQueueEntry({
      item: row.item,
      alignment: row.alignment
        ? {
            id: row.alignment.id,
            reviewStatus: row.alignment.reviewStatus,
            pinnedAt: row.alignment.pinnedAt,
            machineState: row.alignment.machineState,
          }
        : null,
      provenance: {
        provider: row.course.provider,
        connectionId: row.course.connectionId,
        externalCourseId: row.course.externalId,
        externalCourseRowId: row.course.id,
        externalItemId: row.item.externalId,
        alternateUrl: row.item.alternateUrl,
        courseName: row.course.name,
        curriculumVersionId: row.alignment?.curriculumVersionId ?? null,
        unitId: row.alignment?.unitId ?? null,
        objectiveIds: row.alignment?.objectiveIds ?? [],
        fingerprint: row.item.contentFingerprint,
        sourceUpdatedAt: row.item.sourceUpdatedAt,
      },
      now,
      focusInfluenceEnabled,
    });
    if (plan) plans.push(plan);
  }

  for (const plan of plans) {
    await db
      .insert(learnerInstructionalQueue)
      .values({
        tenantId,
        learnerId,
        sourceType: plan.sourceType,
        itemKey: plan.itemKey,
        classworkItemId: plan.classworkItemId,
        alignmentId: plan.alignmentId,
        priority: plan.priority,
        priorityReason: plan.priorityReason,
        availableAt: plan.availableAt,
        dueAt: plan.dueAt,
        state: "ACTIVE",
        provenance: plan.provenance,
        supersededAt: null,
        updatedAt: now,
      })
      .onConflictDoUpdate({
        target: [
          learnerInstructionalQueue.learnerId,
          learnerInstructionalQueue.sourceType,
          learnerInstructionalQueue.itemKey,
        ],
        set: {
          priority: plan.priority,
          priorityReason: plan.priorityReason,
          alignmentId: plan.alignmentId,
          availableAt: plan.availableAt,
          dueAt: plan.dueAt,
          provenance: plan.provenance,
          updatedAt: now,
          // COMPLETED stays completed; anything else reactivates.
          state: sql`CASE WHEN ${learnerInstructionalQueue.state} = 'COMPLETED' THEN 'COMPLETED' ELSE 'ACTIVE' END`,
          supersededAt: null,
        },
      });
  }

  const keepKeys = plans.map((p) => p.itemKey);
  const superseded = await db
    .update(learnerInstructionalQueue)
    .set({ state: "SUPERSEDED", supersededAt: now, updatedAt: now })
    .where(
      and(
        eq(learnerInstructionalQueue.learnerId, learnerId),
        inArray(learnerInstructionalQueue.sourceType, ["EXTERNAL_ASSIGNMENT", "EXTERNAL_MATERIAL"]),
        inArray(learnerInstructionalQueue.state, ["ACTIVE", "SELECTED"]),
        keepKeys.length > 0 ? notInArray(learnerInstructionalQueue.itemKey, keepKeys) : sql`true`,
      ),
    )
    .returning({ id: learnerInstructionalQueue.id });

  try {
    await enqueueAdaptiveEvent(db, {
      tenantId,
      learnerId,
      eventType: "learner.instructional_queue.rebuilt",
      aggregateType: "learner_instructional_queue",
      aggregateId: learnerId,
      payload: { active: plans.length, superseded: superseded.length, at: now.toISOString() },
      sourceService: "integration-svc",
      audience: "audit-svc",
      targetPath: "/api/audit-events",
      idempotencyKey: `queue-rebuilt:${learnerId}:${now.toISOString().slice(0, 16)}`,
    });
  } catch {
    // Best-effort event; the queue rows are the durable truth.
  }

  return { active: plans.length, superseded: superseded.length };
}

/** Rebuild queues for every learner touched by a course's items. */
export async function rebuildQueuesForCourse(
  db: any,
  tenantId: string,
  externalCourseRowId: string,
): Promise<{ learners: number }> {
  const learnerRows = await db
    .selectDistinct({ learnerId: externalLearnerAssignments.learnerId })
    .from(externalLearnerAssignments)
    .innerJoin(externalClassworkItems, eq(externalLearnerAssignments.classworkItemId, externalClassworkItems.id))
    .where(eq(externalClassworkItems.externalCourseId, externalCourseRowId));
  for (const row of learnerRows) {
    await rebuildLearnerQueue(db, tenantId, String(row.learnerId));
  }
  return { learners: learnerRows.length };
}
