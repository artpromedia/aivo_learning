import { and, desc, eq, inArray } from "drizzle-orm";
import {
  consents,
  homeworkAssignments,
  homeworkSessions,
  learners,
  lessonSessions,
} from "@aivo/db";
import { isFamilyFlagKilled, isFamilyTenantFlagEnabled } from "../lib/tenant-flags.js";
import { resolveLearnerInstructionLocale } from "../lib/learner-instruction-locale.js";

export type SpeechCaptureContext = "lesson" | "homework" | "homework_intake";

export interface SpeechCapturePolicyInput {
  /** Absent = "lesson", the original contract. */
  context?: string;
  sessionId?: string;
  turnId?: string;
  legacy?: string;
  homeworkSessionId?: string;
  problemIndex?: number | string;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const present = (value: unknown) => value !== undefined && value !== null && value !== "";

/** Rechecked at upload, using the current persisted turn, purpose consent and response language. */
export async function readSpeechCapturePolicy(
  db: any,
  learnerId: string,
  input: SpeechCapturePolicyInput,
) {
  const context = input.context ?? "lesson";
  const [learner] = await db
    .select()
    .from(learners)
    .where(eq(learners.id, learnerId));
  const denied = (reason: string) => ({
    version: "speech-capture/v1",
    allowed: false,
    reason,
    learnerId,
    tenantId: learner?.tenantId ?? null,
    responseLanguage: null,
    // Lesson replies keep their original shape; the homework contexts name themselves.
    ...(context === "homework" || context === "homework_intake" ? { context } : {}),
  });
  if (
    !learner?.tenantId ||
    isFamilyFlagKilled("stageRealSpeechCapture") ||
    !(await isFamilyTenantFlagEnabled(db, learner.tenantId, "stageRealSpeechCapture"))
  )
    return denied("organization_disabled");
  const subjects = [learner.id, learner.userId].filter(Boolean);
  const [consent] = await db
    .select()
    .from(consents)
    .where(
      and(
        inArray(consents.subjectId, subjects),
        eq(consents.tenantId, learner.tenantId),
        eq(consents.consentType, "speech_capture"),
      ),
    )
    .orderBy(desc(consents.createdAt), desc(consents.id))
    .limit(1);
  const now = new Date();
  if (
    !consent?.granted ||
    consent.revokedAt ||
    (consent.effectiveFrom && consent.effectiveFrom > now) ||
    (consent.effectiveUntil && consent.effectiveUntil <= now)
  )
    return denied("purpose_consent_required");
  if (context === "homework" || context === "homework_intake")
    return readHomeworkCapturePolicy(db, learner, context, input, denied);
  // Partial or mixed context never downgrades: a lesson check carrying homework
  // fields is refused rather than answered as if they were absent.
  if (context !== "lesson" || present(input.homeworkSessionId) || present(input.problemIndex))
    return denied("session_context_required");
  if (
    input.legacy === "true" &&
    !input.sessionId &&
    !input.turnId &&
    (process.env.AIVO_LEGACY_SPEECH_UPLOADS ?? "on").toLowerCase() === "on"
  ) {
    // Compatibility for the shipped hook: current organization/purpose consent
    // is still authoritative, but this shape cannot attest a capture generation.
    return {
      version: "speech-capture/legacy-v1",
      allowed: true,
      reason: "legacy_client_compatibility",
      learnerId,
      tenantId: learner.tenantId,
      responseLanguage: null,
    };
  }
  if (
    !input.sessionId ||
    !/^[0-9a-f-]{36}$/i.test(input.sessionId) ||
    !input.turnId
  )
    return denied("session_context_required");
  const [session] = await db
    .select()
    .from(lessonSessions)
    .where(
      and(
        eq(lessonSessions.id, input.sessionId),
        eq(lessonSessions.learnerId, learnerId),
        eq(lessonSessions.tenantId, learner.tenantId),
      ),
    );
  const shell = session?.sessionData?.lessonShell;
  const step = shell?.lesson?.steps?.[shell?.state?.stepIndex];
  if (
    session?.status !== "IN_PROGRESS" ||
    shell?.state?.paused ||
    step?.id !== input.turnId
  )
    return denied("capture_turn_inactive");
  const method = shell?.state?.responseMethod ?? step?.responseMethod;
  if (step?.kind !== "speak" && method !== "voice")
    return denied("response_method_not_permitted");
  const responseLanguage =
    shell?.lesson?.languages?.responseLanguage ??
    session?.qualityGateResult?.languageContext?.responseLanguage ??
    null;
  if (typeof responseLanguage !== "string" || !responseLanguage.trim())
    return denied("response_language_unavailable");
  return {
    version: "speech-capture/v1",
    allowed: true,
    reason: "permitted",
    learnerId,
    tenantId: learner.tenantId,
    sessionId: session.id,
    turnId: step.id,
    responseLanguage,
  };
}

/**
 * Homework dictation. The browser's own recognizer fills the typed answer; nothing is
 * uploaded. The authority is the same organization flag and purpose consent as a lesson
 * (checked by the caller), plus, for a working session, the learner's own open homework
 * session and a problem that exists in it. Whether a row exists is never revealed: a
 * session that is someone else's, ended or unknown all read `capture_turn_inactive`.
 */
async function readHomeworkCapturePolicy(
  db: any,
  learner: { id: string; tenantId: string },
  context: Exclude<SpeechCaptureContext, "lesson">,
  input: SpeechCapturePolicyInput,
  denied: (reason: string) => Record<string, unknown>,
) {
  // Lesson fields never ride on a homework check, and intake carries no session at all.
  if (present(input.sessionId) || present(input.turnId) || present(input.legacy))
    return denied("session_context_required");
  let homework: { homeworkSessionId: string; problemIndex: number } | null = null;
  if (context === "homework_intake") {
    if (present(input.homeworkSessionId) || present(input.problemIndex))
      return denied("session_context_required");
  } else {
    const problemIndex = Number(input.problemIndex);
    if (
      typeof input.homeworkSessionId !== "string" ||
      !UUID.test(input.homeworkSessionId) ||
      !present(input.problemIndex) ||
      !Number.isSafeInteger(problemIndex) ||
      problemIndex < 0
    )
      return denied("session_context_required");
    const [row] = await db
      .select({
        endedAt: homeworkSessions.endedAt,
        adaptedProblems: homeworkAssignments.adaptedProblems,
      })
      .from(homeworkSessions)
      .innerJoin(
        homeworkAssignments,
        eq(homeworkAssignments.id, homeworkSessions.homeworkAssignmentId),
      )
      .where(
        and(
          eq(homeworkSessions.id, input.homeworkSessionId),
          // homework rows carry no tenant column; the self-resolved learner row is the
          // tenant binding, and the assignment must be that learner's too.
          eq(homeworkSessions.learnerId, learner.id),
          eq(homeworkAssignments.learnerId, learner.id),
        ),
      )
      .limit(1);
    const problems = Array.isArray(row?.adaptedProblems) ? row.adaptedProblems : [];
    if (!row || row.endedAt || problemIndex >= problems.length)
      return denied("capture_turn_inactive");
    homework = { homeworkSessionId: input.homeworkSessionId, problemIndex };
  }
  let responseLanguage: string | null = null;
  try {
    responseLanguage = await resolveLearnerInstructionLocale(db, learner.id, learner.tenantId);
  } catch {
    responseLanguage = null;
  }
  if (!responseLanguage) return denied("response_language_unavailable");
  return {
    version: "speech-capture/v1",
    allowed: true,
    reason: "permitted",
    learnerId: learner.id,
    tenantId: learner.tenantId,
    responseLanguage,
    context,
    ...(homework ?? {}),
  };
}
