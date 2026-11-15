import type { FastifyRequest } from "fastify";
import { homeworkAssignments, homeworkSessions } from "@aivo/db";
import { desc, eq } from "drizzle-orm";
import { STEP_ORDER, type HomeworkStepState } from "../services/homework-step-engine.js";
import { emitHomeworkCompletedLmsEvent } from "./lms-activity-event.js";
import type {
  HomeworkProfile,
  adaptHomeworkForProfile,
} from "../services/homework-profile-adapter.js";
import { homeworkRouteLog } from "./route-log.js";

export interface HomeworkSessionRecord {
  id: string;
  assignmentId?: string;
  learnerId: string;
  tenantId: string;
  subject: string;
  topic?: string;
  profile?: HomeworkProfile;
  adaptation?: ReturnType<typeof adaptHomeworkForProfile>;
  stepState: HomeworkStepState;
  /**
   * Classroom Sync (ADR 0044): full provenance of the external classwork
   * item this session is a companion for. AIVO adapts explanation/pace/
   * scaffolding around the item but never alters the teacher's source
   * instructions, due date, or submission destination — the L4 header and
   * L5 handoff render from this block.
   */
  sourceContext?: {
    itemId: string;
    provider: string;
    connectionId: string;
    externalCourseId: string;
    externalItemId: string;
    title: string;
    /** The item's sanitized plain-text instructions — the authorized source
     *  text companion problems are extracted from (B09). */
    description: string | null;
    courseName: string | null;
    itemKind: string;
    alternateUrl: string | null;
    dueAt: string | null;
    sourceUpdatedAt: string | null;
    contentFingerprint: string | null;
    alignmentId: string | null;
    /** The alignment's validated subject (lowercase enum), or null. */
    subject: string | null;
    curriculumVersionId: string | null;
    unitId: string | null;
    objectiveIds: string[];
    standardIds: string[];
    reviewStatus: string | null;
    /** authoritative (approved alignment) vs supplemental practice. */
    mode: "authoritative" | "supplemental";
    selectionReason: string;
  };
  /**
   * IX04: the tutor this homework help ran with, when the start named one —
   * the LMS homework activity id is `tutor:<slug>`.
   */
  tutorSlug?: string;
  /**
   * IX04: the LMS assignment the session was started from (provenance only;
   * the integration-svc intake still enforces tenant/enrollment/activity).
   */
  lmsAssignmentId?: string;
  events: Array<{ at: string; eventType: string }>;
  /**
   * Detected/worked problems for this session. `prompt` is the OCR/extracted text;
   * the optional per-problem outcome fields are populated as the learner works
   * (POST /api/homework-sessions/:id/answer) and are what summarizeCompletedSession
   * reads to produce REAL mastery signals at completion. Absent outcomes → the
   * problem is simply not counted (honest empty, never fabricated).
   */
  problems: Array<{
    id: string;
    prompt: string;
    /** Server-private answer key when deterministically derivable; never echoed in learner DTOs. */
    expectedAnswer?: string;
    /** Skill/standard id bound by the server (never overwritten by client input). */
    skill?: string;
    /** Subject override bound by the server when the problem differs from the session subject. */
    subject?: string;
    /** Learner's submitted typed response, when provided. */
    response?: string;
    /** Set true once the learner has submitted an answer for this problem. */
    attempted?: boolean;
    /** Server-verified correctness (never populated from caller-supplied booleans). */
    correct?: boolean;
    /** Advisory caller self-report (never treated as verified correctness or mastery). */
    selfReportedCorrect?: boolean;
    /** True only when the server evaluated a typed response against a server-owned key/scorer. */
    serverVerified?: boolean;
    /** True only for fresh independently qualified checks (never guided original homework). */
    independentEvidenceEligible?: boolean;
    /** Explicit evidence classification for BH05 / HW-04 boundary enforcement. */
    evidenceRole?: "participation_only" | "practice_only" | "independent_target";
  }>;
}

export interface PersistedSession {
  assignmentId: string;
  sessionId: string;
}

export interface PersistSessionInput {
  learnerId: string;
  subject: string;
  topic?: string;
  homeworkMode?: "STANDARD" | "SUPPORTED" | "LOW_VERBAL" | "NON_VERBAL" | "PRE_SYMBOLIC";
  tutorSku?: string;
  /**
   * R08: a REAL detected subject (the OCR/alignment subject enum, e.g.
   * "MATH"), never topic text. The pre-fix code wrote `topic` here, so a
   * "Poetry unit" companion could route the tutor start to the Math tutor
   * and its entitlement check. Absent detection stays honest null.
   */
  detectedSubject?: string | null;
  /**
   * B09: the REAL problems this session was prepared with. The pre-fix code
   * hardcoded empty arrays here, so companion practice persisted "ready"
   * homework with no content. Companion sessions must pass a nonempty set;
   * tutor-led freeform practice may legitimately start empty.
   */
  extractedProblems?: Array<Record<string, unknown>>;
  adaptedProblems?: Array<Record<string, unknown>>;
}

export async function persistHomeworkSessionStart(
  db: any | null | undefined,
  request: FastifyRequest,
  input: PersistSessionInput,
): Promise<PersistedSession | undefined> {
  if (!db) return undefined;
  try {
    const [assignment] = await db
      .insert(homeworkAssignments)
      .values({
        learnerId: input.learnerId,
        subject: input.subject,
        homeworkMode: input.homeworkMode ?? "STANDARD",
        status: "IN_PROGRESS",
        extractedProblems: input.extractedProblems ?? [],
        adaptedProblems: input.adaptedProblems ?? [],
        detectedSubject: input.detectedSubject ?? null,
      })
      .returning();
    if (!assignment) return undefined;
    const [session] = await db
      .insert(homeworkSessions)
      .values({
        homeworkAssignmentId: assignment.id,
        learnerId: input.learnerId,
        tutorSku: input.tutorSku ?? null,
        messages: [],
        runtimeState: {},
      })
      .returning();
    if (!session) return undefined;
    return { assignmentId: assignment.id, sessionId: session.id };
  } catch (err) {
    if (process.env.NODE_ENV === "production") throw err;
    homeworkRouteLog.logger.warn(
      { learnerId: input.learnerId, subject: input.subject, err },
      "homework-svc DB persist failed; using non-production memory fallback",
    );
    return undefined;
  }
}

/**
 * B09: the open companion session for (learner, source item), when one
 * exists — a repeat launch resumes it instead of creating a second
 * homework/tutor identity for the same handoff.
 */
export async function findOpenCompanionSession(
  db: any | null | undefined,
  learnerId: string,
  sourceItemId: string,
): Promise<HomeworkSessionRecord | undefined> {
  if (!db) return undefined;
  const { sql, isNull, and, eq, desc: descOp } = await import("drizzle-orm");
  const rows = await db
    .select({ runtimeState: homeworkSessions.runtimeState })
    .from(homeworkSessions)
    .where(
      and(
        eq(homeworkSessions.learnerId, learnerId),
        isNull(homeworkSessions.endedAt),
        sql`${homeworkSessions.runtimeState} -> 'sourceContext' ->> 'itemId' = ${sourceItemId}`,
      ),
    )
    .orderBy(descOp(homeworkSessions.startedAt))
    .limit(1);
  const state = rows[0]?.runtimeState;
  return isSessionRecord(state) ? state : undefined;
}

function isSessionRecord(value: unknown): value is HomeworkSessionRecord {
  if (!value || typeof value !== "object") return false;
  const candidate = value as Partial<HomeworkSessionRecord>;
  return (
    typeof candidate.id === "string" &&
    typeof candidate.learnerId === "string" &&
    typeof candidate.tenantId === "string" &&
    typeof candidate.subject === "string" &&
    Boolean(candidate.stepState) &&
    Array.isArray(candidate.events) &&
    Array.isArray(candidate.problems)
  );
}

export async function persistHomeworkSessionState(
  db: any | null | undefined,
  session: HomeworkSessionRecord,
): Promise<void> {
  if (!db) {
    if (process.env.NODE_ENV === "production") {
      throw new Error("homework-svc cannot persist session state without a database");
    }
    return;
  }

  const [updated] = await db
    .update(homeworkSessions)
    .set({
      runtimeState: session,
      messages: session.events,
      problemsAttempted: session.stepState.history.length,
      problemsCompleted: session.stepState.currentStep === "complete" ? session.problems.length : 0,
      endedAt: session.stepState.currentStep === "complete" ? new Date() : null,
    })
    .where(eq(homeworkSessions.id, session.id))
    .returning({ id: homeworkSessions.id });

  if (!updated) {
    throw new Error(`homework-svc session row not found while persisting state: ${session.id}`);
  }

  if (session.assignmentId && session.stepState.currentStep === "complete") {
    await db
      .update(homeworkAssignments)
      .set({ status: "COMPLETED" })
      .where(eq(homeworkAssignments.id, session.assignmentId));
  }
}

/**
 * IX04: persist a session that has just reached `complete` AND — when the
 * session shows work (`homeworkSessionShowsWork`) — enqueue its
 * `homework.session.completed` LMS activity event (completion only — no
 * score, no correctness, no problem text) in ONE transaction: the session
 * never reads completed without its event, and an aborted write leaves
 * neither. The event is keyed on the session id, so a second completion
 * path (step → complete, then /complete) can never enqueue twice. Tenant and
 * learner come from the caller's verified learner ownership, never a body.
 * Without a database (non-production only) there is no outbox to write.
 */
export async function persistCompletedHomeworkSession(
  db: any | null | undefined,
  session: HomeworkSessionRecord,
  owner: { tenantId: string; learnerId: string },
): Promise<void> {
  if (!db) return persistHomeworkSessionState(db, session);
  await db.transaction(async (tx: any) => {
    await persistHomeworkSessionState(tx, session);
    // A session completed with no work (start → /complete, no answer
    // recorded, the step flow not walked) still completes in AIVO, but
    // posts nothing to an LMS — completion credit is for work done.
    if (!homeworkSessionShowsWork(session)) return;
    await emitHomeworkCompletedLmsEvent(tx, {
      sessionId: session.id,
      tenantId: owner.tenantId,
      learnerId: owner.learnerId,
      homeworkAssignmentId: session.assignmentId ?? null,
      tutorSlug: session.tutorSlug ?? null,
      lmsAssignmentId: session.lmsAssignmentId ?? null,
      occurredAt: new Date(),
    });
  });
}

const WORKING_STEPS = STEP_ORDER.filter((s) => s !== "complete");

/**
 * IX04 — the server-side completion criterion for the LMS event: at least
 * one problem answered (`/answer` recorded an outcome), or every working
 * step (understand → plan → solve → check) walked before `complete`.
 * Reads only the session's own step/problem state.
 */
export function homeworkSessionShowsWork(session: Pick<HomeworkSessionRecord, "stepState" | "problems">): boolean {
  if ((session.problems ?? []).some((p) => p?.attempted === true)) return true;
  const walked = new Set(session.stepState?.history ?? []);
  return WORKING_STEPS.every((step) => walked.has(step));
}

export async function loadHomeworkSessionState(
  db: any | null | undefined,
  sessionId: string,
): Promise<HomeworkSessionRecord | undefined> {
  if (!db) return undefined;
  const [row] = await db
    .select({ runtimeState: homeworkSessions.runtimeState })
    .from(homeworkSessions)
    .where(eq(homeworkSessions.id, sessionId))
    .limit(1);
  return isSessionRecord(row?.runtimeState) ? row.runtimeState : undefined;
}

export async function listHomeworkSessionStates(
  db: any | null | undefined,
  learnerId: string,
): Promise<HomeworkSessionRecord[]> {
  if (!db) return [];
  const rows = await db
    .select({ runtimeState: homeworkSessions.runtimeState })
    .from(homeworkSessions)
    .where(eq(homeworkSessions.learnerId, learnerId))
    .orderBy(desc(homeworkSessions.startedAt))
    .limit(50);
  return rows
    .map((row: { runtimeState: unknown }) => row.runtimeState)
    .filter(isSessionRecord);
}
