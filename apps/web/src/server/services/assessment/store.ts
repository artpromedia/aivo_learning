/**
 * Shared learner-assessment store helpers — access control + get-or-create over
 * the role-keyed `learner_assessments` table. Used by both the GET (read) and
 * PATCH (save-section) routes so the same instrument is served to whichever
 * authenticated role (parent / caregiver / teacher / therapist) is providing it.
 */
import { and, eq } from "drizzle-orm";
import type { Db } from "@/server/db/client";
import { learners, learnerAssessments } from "@/server/db/schema";
import type { Actor } from "@/server/core/rbac";
import { isAdmin } from "@/server/core/rbac";

export interface AssessmentDto {
  learnerId: string;
  answers: Record<string, unknown>;
  completedSections: string[];
  submitted: boolean;
}

const ASSESSOR_ROLES = new Set(["parent", "caregiver", "teacher", "therapist"]);

/** A learner row scoped to the actor's tenant, or null when not visible. */
async function findLearner(db: Db, actor: Actor, learnerId: string) {
  const [row] = await db
    .select({ id: learners.id, tenantId: learners.tenantId, guardianIds: learners.guardianIds })
    .from(learners)
    .where(and(eq(learners.id, learnerId), eq(learners.tenantId, actor.tenantId)));
  return row ?? null;
}

/**
 * May this actor provide an assessment for this learner?
 * - parent/caregiver: must guard the learner.
 * - teacher/therapist/admin: tenant-scoped (the invite established the relationship).
 */
export async function canAssess(db: Db, actor: Actor, learnerId: string): Promise<boolean> {
  if (!ASSESSOR_ROLES.has(actor.role) && !isAdmin(actor.role)) return false;
  const learner = await findLearner(db, actor, learnerId);
  if (!learner) return false;
  if (actor.role === "parent" || actor.role === "caregiver") {
    return (learner.guardianIds ?? []).includes(actor.id);
  }
  return true; // staff/admin already tenant-matched by findLearner
}

function toDto(row: typeof learnerAssessments.$inferSelect): AssessmentDto {
  return {
    learnerId: row.learnerId,
    answers: (row.responses as Record<string, unknown>) ?? {},
    completedSections: (row.completedSections as string[]) ?? [],
    submitted: row.submitted,
  };
}

/** Get-or-create the caller's assessment row for a learner (tagged with their role). */
export async function getOrCreateAssessment(db: Db, actor: Actor, learnerId: string): Promise<AssessmentDto> {
  const [existing] = await db
    .select()
    .from(learnerAssessments)
    .where(and(eq(learnerAssessments.learnerId, learnerId), eq(learnerAssessments.respondentId, actor.id)));
  if (existing) return toDto(existing);

  const [created] = await db
    .insert(learnerAssessments)
    .values({
      tenantId: actor.tenantId,
      learnerId,
      respondentId: actor.id,
      respondentRole: actor.role,
    })
    .returning();
  return toDto(created);
}

/** Merge one section's answers into the caller's assessment; tracks completed sections. */
export async function saveSection(
  db: Db,
  actor: Actor,
  learnerId: string,
  section: string,
  data: Record<string, unknown>,
): Promise<AssessmentDto> {
  const current = await getOrCreateAssessment(db, actor, learnerId);
  const responses = { ...current.answers };
  for (const [field, value] of Object.entries(data ?? {})) {
    responses[`${section}.${field}`] = value;
  }
  const completedSections = Array.from(new Set([...current.completedSections, section]));

  const [updated] = await db
    .update(learnerAssessments)
    .set({ responses, completedSections, updatedAt: new Date() })
    .where(and(eq(learnerAssessments.learnerId, learnerId), eq(learnerAssessments.respondentId, actor.id)))
    .returning();
  return toDto(updated);
}
