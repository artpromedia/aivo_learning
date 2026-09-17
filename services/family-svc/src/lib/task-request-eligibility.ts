/**
 * B12 (2026-09-17 final pack) — CURRENT-relationship eligibility for role
 * task requests.
 *
 * A recipient user id on a request row is a routing fact, not authority:
 * the audit probe showed a recipient whose care-team relationship had ended
 * could still read the private request note and complete the request. Every
 * read and completion re-derives the viewer's LIVE relationships to the
 * request's learner at call time.
 */
import { and, eq, inArray } from "drizzle-orm";
import { learnerCaregivers, learnerTeachers, learnerTherapists, learners } from "@aivo/db";
import type { TaskRequestKind } from "../routes/task-requests.js";

export interface ViewerLearnerRelationships {
  parentOf: Set<string>;
  caregiverOf: Set<string>;
  teacherOf: Set<string>;
  therapistOf: Set<string>;
}

/** Batched: the viewer's live relationships across `learnerIds`. */
export async function loadViewerLearnerRelationships(
  db: any,
  userId: string,
  learnerIds: string[],
): Promise<ViewerLearnerRelationships> {
  const out: ViewerLearnerRelationships = {
    parentOf: new Set(),
    caregiverOf: new Set(),
    teacherOf: new Set(),
    therapistOf: new Set(),
  };
  if (learnerIds.length === 0) return out;
  const ids = [...new Set(learnerIds)];

  const parents = await db
    .select({ id: learners.id })
    .from(learners)
    .where(and(inArray(learners.id, ids), eq(learners.parentId, userId)));
  for (const row of parents) out.parentOf.add(String(row.id));

  const caregivers = await db
    .select({ learnerId: learnerCaregivers.learnerId })
    .from(learnerCaregivers)
    .where(
      and(
        inArray(learnerCaregivers.learnerId, ids),
        eq(learnerCaregivers.caregiverUserId, userId),
        eq(learnerCaregivers.status, "ACCEPTED"),
      ),
    );
  for (const row of caregivers) out.caregiverOf.add(String(row.learnerId));

  const teachers = await db
    .select({ learnerId: learnerTeachers.learnerId })
    .from(learnerTeachers)
    .where(
      and(
        inArray(learnerTeachers.learnerId, ids),
        eq(learnerTeachers.teacherUserId, userId),
        eq(learnerTeachers.status, "ACCEPTED"),
      ),
    );
  for (const row of teachers) out.teacherOf.add(String(row.learnerId));

  const therapists = await db
    .select({ learnerId: learnerTherapists.learnerId })
    .from(learnerTherapists)
    .where(
      and(
        inArray(learnerTherapists.learnerId, ids),
        eq(learnerTherapists.therapistUserId, userId),
        eq(learnerTherapists.status, "ACCEPTED"),
      ),
    );
  for (const row of therapists) out.therapistOf.add(String(row.learnerId));

  return out;
}

/** Whether the viewer currently holds the RECEIVING role a kind requires. */
export function recipientEligibleForKind(
  kind: TaskRequestKind,
  learnerId: string,
  rel: ViewerLearnerRelationships,
): boolean {
  if (kind === "observation_requested") {
    return rel.parentOf.has(learnerId) || rel.caregiverOf.has(learnerId);
  }
  // iep_input_requested: mirrors creation's receiving-role check — parent,
  // ACCEPTED teacher, or ACCEPTED therapist.
  return (
    rel.parentOf.has(learnerId) ||
    rel.teacherOf.has(learnerId) ||
    rel.therapistOf.has(learnerId)
  );
}
