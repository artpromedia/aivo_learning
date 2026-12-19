/**
 * Shared learner-assessment store helpers — access control + get-or-create over
 * the role-keyed `learner_assessments` table. Used by both the GET (read) and
 * PATCH (save-section) routes so the same instrument is served to whichever
 * authenticated role (parent / caregiver / teacher / therapist) is providing it.
 */
import { and, eq, sql } from "drizzle-orm";
import type { Db } from "@/server/db/client";
import { learnerAssessments } from "@/server/db/schema";
import type { Actor } from "@/server/core/rbac";
import { isAdmin } from "@/server/core/rbac";
import { assertCanReadLearner } from "@/server/core/scope";

export interface AssessmentDto {
  /** Row id — keys the sync outbox + education-context projection sourceRef. */
  id: string;
  learnerId: string;
  answers: Record<string, unknown>;
  completedSections: string[];
  submitted: boolean;
  submittedAt: string | null;
  submissionVersion: number;
  /** draft | submitted | sync_pending | synced | sync_failed (ADR 0009 §3). */
  syncStatus: string;
  syncError: string | null;
  respondentRole: string;
  respondentRelationship: string | null;
  instrumentVersion: string | null;
  /** The actor this row belongs to: the one who drafts and submits it (OD-2 §3). */
  respondentId: string;
  /**
   * Where the caller's own task stands (OD-2 §2). `not_started`: nothing
   * saved; `draft`: answers saved, not submitted; `submitted`: submitted.
   */
  taskState: AssessmentTaskState;
  /**
   * How far the SUBMITTED version has travelled (OD-2 §3); null before a
   * submit. `accepted`: this app holds the submission and no canonical
   * delivery is in flight (`syncError` says when one failed); `sync_pending`:
   * queued or retrying; `canonically_accepted`: the canonical service
   * acknowledged this exact version. The read route raises it to `counted`
   * only when the canonical service says the evidence satisfies a requirement.
   */
  syncState: AssessmentSyncState | null;
}

export type AssessmentTaskState = "not_started" | "draft" | "submitted";
export type AssessmentSyncState = "accepted" | "sync_pending" | "canonically_accepted" | "counted";

const ASSESSOR_ROLES = new Set(["parent", "caregiver", "teacher", "therapist"]);

/**
 * May this actor provide an assessment for this learner?
 *
 * Relationship-scoped, not merely tenant-scoped (F-15): the same per-role rules
 * every learner-record read applies (`assertCanReadLearner`, server/core/scope):
 * - parent/caregiver: must guard the learner (`guardianIds` — where accepted
 *   caregiver access is recorded web-side).
 * - teacher: needs an ACCEPTED `learner_teachers` link (district enrollment or
 *   an accepted parent invite) — NOT any learner in the tenant.
 * - therapist: needs the learner on their IEP-service caseload.
 * - admin roles: tenant-scoped by design.
 * Fails closed when no relationship row exists.
 */
export async function canAssess(db: Db, actor: Actor, learnerId: string): Promise<boolean> {
  return (await assessmentAccess(db, actor, learnerId)) !== null;
}

/**
 * How this actor may provide an assessment for this learner, or null.
 *
 * `co_parent`: a parent holding a live co-parent seat on the learner (D10).
 * Web never treats that seat as guardianship, but the canonical service
 * accepts a parent assessment from any accepted co-parent seat
 * (assessment-svc resolveParentAssessmentSubmitter), and a contributor
 * invitation binds a required parent_assessment to exactly that seat. The
 * seat is the one family-svc reported on this parent's last answered roster
 * read, which assertCanReadLearner refreshes on a guardian miss. This grants
 * the caller's OWN assessment only; every other learner surface stays closed.
 */
export async function assessmentAccess(
  db: Db,
  actor: Actor,
  learnerId: string,
): Promise<"relationship" | "co_parent" | null> {
  if (!ASSESSOR_ROLES.has(actor.role) && !isAdmin(actor.role)) return null;
  if (await assertCanReadLearner(db, actor, learnerId)) return "relationship";
  if (actor.role !== "parent") return null;
  const { mirroredCoParentPermissions } = await import("@/server/services/family/guardian-scope-sync");
  return mirroredCoParentPermissions(actor.id, learnerId) !== null ? "co_parent" : null;
}

function toDto(row: typeof learnerAssessments.$inferSelect): AssessmentDto {
  const submitted = row.submitted;
  const syncStatus = !submitted
    ? "draft"
    : row.syncStatus === "draft"
      ? "submitted"
      : row.syncStatus;
  return {
    id: row.id,
    learnerId: row.learnerId,
    answers: (row.responses as Record<string, unknown>) ?? {},
    completedSections: (row.completedSections as string[]) ?? [],
    submitted,
    submittedAt: row.submittedAt ? row.submittedAt.toISOString() : null,
    submissionVersion: row.submissionVersion,
    syncStatus,
    syncError: row.syncError,
    respondentRole: row.respondentRole,
    respondentRelationship: row.respondentRelationship,
    instrumentVersion: row.instrumentVersion,
    respondentId: row.respondentId,
    taskState: submitted
      ? "submitted"
      : Object.keys((row.responses as Record<string, unknown>) ?? {}).length > 0 ||
          ((row.completedSections as string[]) ?? []).length > 0
        ? "draft"
        : "not_started",
    syncState: !submitted
      ? null
      : syncStatus === "synced"
        ? "canonically_accepted"
        : syncStatus === "sync_pending"
          ? "sync_pending"
          : "accepted",
  };
}

/**
 * The row an actor's assessment for a learner lives in: scoped to THIS actor,
 * in THIS role, in THIS tenant (migration 0074's unique key). The lookup used
 * to be (learner, respondent) alone — it ignored the tenant, and a person
 * acting in two roles shared one row whose role was whatever it was created
 * with.
 */
const actorScope = (actor: Actor, learnerId: string) =>
  and(
    eq(learnerAssessments.tenantId, actor.tenantId),
    eq(learnerAssessments.learnerId, learnerId),
    eq(learnerAssessments.respondentId, actor.id),
    eq(learnerAssessments.respondentRole, actor.role),
  );

/** Get-or-create the caller's assessment row for a learner, in their current role. */
export async function getOrCreateAssessment(db: Db, actor: Actor, learnerId: string): Promise<AssessmentDto> {
  const [existing] = await db.select().from(learnerAssessments).where(actorScope(actor, learnerId));
  if (existing) return toDto(existing);

  // A concurrent first read for the same scope loses the insert race to the
  // unique key and reads the winner's row.
  const [created] = await db
    .insert(learnerAssessments)
    .values({
      tenantId: actor.tenantId,
      learnerId,
      respondentId: actor.id,
      respondentRole: actor.role,
    })
    .onConflictDoNothing()
    .returning();
  if (created) return toDto(created);
  const [winner] = await db.select().from(learnerAssessments).where(actorScope(actor, learnerId));
  return toDto(winner);
}

/**
 * The explicit final-submission transition (ADR 0009 §3). Atomically flips
 * submitted/submittedAt, bumps submissionVersion, records relationship +
 * instrument metadata, and moves syncStatus to sync_pending. MUST be called
 * inside the same transaction that enqueues the outbox row.
 */
const sqlIncrement = () => sql`${learnerAssessments.submissionVersion} + 1`;

export async function markSubmitted(
  tx: Db,
  args: {
    /** The tenant and role the row belongs to (migration 0074's key). */
    tenantId: string;
    respondentRole: string;
    learnerId: string;
    respondentId: string;
    relationship?: string | null;
    instrumentVersion?: string | null;
    locale?: string | null;
    now?: Date;
    /**
     * The submissionVersion the caller READ before submitting. When set, the
     * increment applies only if the row still carries it — a concurrent
     * submit that already advanced the version yields `null` instead of
     * silently stamping a version the caller's projection sourceRef never
     * recorded (double-click / queued-retry race).
     */
    expectedVersion?: number;
  },
): Promise<typeof learnerAssessments.$inferSelect | null> {
  const now = args.now ?? new Date();
  const [updated] = await tx
    .update(learnerAssessments)
    .set({
      submitted: true,
      submittedAt: now,
      submissionVersion: sqlIncrement(),
      syncStatus: "sync_pending",
      syncError: null,
      ...(args.relationship !== undefined ? { respondentRelationship: args.relationship } : {}),
      ...(args.instrumentVersion !== undefined ? { instrumentVersion: args.instrumentVersion } : {}),
      ...(args.locale !== undefined ? { locale: args.locale } : {}),
      updatedAt: now,
    })
    .where(
      and(
        eq(learnerAssessments.tenantId, args.tenantId),
        eq(learnerAssessments.learnerId, args.learnerId),
        eq(learnerAssessments.respondentId, args.respondentId),
        eq(learnerAssessments.respondentRole, args.respondentRole),
        ...(args.expectedVersion !== undefined
          ? [eq(learnerAssessments.submissionVersion, args.expectedVersion)]
          : []),
      ),
    )
    .returning();
  return updated ?? null;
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
    .where(actorScope(actor, learnerId))
    .returning();
  return toDto(updated);
}
