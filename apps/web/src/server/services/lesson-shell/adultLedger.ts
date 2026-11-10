/**
 * Adult-console ledger read (design handoff §7 — "One SessionSummary, six
 * lenses"). Two of those lenses need evidence the SessionSummary payload does
 * not carry:
 *
 *   - Teacher re-teach drill-in: the ADAPT/RETEACH ledger
 *     (`LessonShellState.reteach.entries` — diagnosis + whether the re-check
 *     was then passed independently). The summary only flattens it into a
 *     story chip.
 *   - Therapist gentle roll-up: how many submissions a gentle-scored tutor
 *     ACCEPTED (never "right"/"wrong"), how often the learner fell back to
 *     typing instead of speaking (`voice_fallback_used`), and the verbatim
 *     check-in chips (never scored).
 *
 * Both already exist in durable storage — the shell state inside
 * `web_lesson_shell_sessions.session_data` and the `web_lesson_shell_events`
 * log. This module is a projection over exactly those rows: it counts and
 * relabels what the runtime recorded and derives nothing else. No percentages,
 * no inferred pedagogy, no fabricated attribution.
 */
import { and, desc, eq, inArray } from "drizzle-orm";
import { getTutorShell, type LessonShellState, type Lesson, type StepOutcome } from "@aivo/lesson-shell/server";
import type { Db } from "../../db/client";
import * as s from "../../db/schema";
// Type-only: the projection stays importable (and unit-testable) without
// dragging the whole prepare/answer runtime graph in behind it.
import type { ShellSessionData } from "./store";

/** Narrow a stored row to a real shell payload (mirrors store.shellOf). */
function shellOf(row: { sessionData: unknown }): ShellSessionData | null {
  const data = row.sessionData as ShellSessionData | null;
  return data && data.lesson && data.state ? data : null;
}

/** One reteach branch, as an adult reads it. Mirrors `ReteachEntry`. */
export interface AdultLedgerReteachEntry {
  skillCode: string;
  diagnosis: "hint_dependent" | "concept_gap" | "modality_mismatch" | "misconception";
  at: string;
  /** null = the inserted re-check has not been answered yet. */
  passed: boolean | null;
  /** C03: the re-check's pass was guided practice (the narrated item) — never an independent pass. */
  practice?: "guided";
}

export interface AdultLedgerSession {
  sessionId: string;
  tutorSlug: string;
  tutorName: string;
  subject: string;
  mode: string;
  status: string;
  /** From the tutor registry: gentle tutors never mark an attempt wrong. */
  scoringMode: "graded" | "gentle" | "unscored_reflective" | null;
  lessonTitle: string;
  skillCode: string;
  startedAt: string | null;
  completedAt: string | null;
  reteach: AdultLedgerReteachEntry[];
  /** Submissions the runtime resolved as "accepted" on a practice step. */
  acceptedAttempts: number;
  /** `voice_fallback_used` events — typed instead of spoken; counts equally. */
  voiceFallbacks: number;
  /** Verbatim check-in chip text, in answer order. Never scored. */
  checkins: string[];
  confidence: { start: string | null; end: string | null };
}

/**
 * Step kinds that are never an "attempt" at the skill (welcomes, check-ins,
 * teaching cards, reflections, homework intake). Everything else that lands
 * as `accepted` is a real submission a gentle tutor took without a verdict.
 */
const NON_ATTEMPT_KINDS = new Set(["welcome", "checkin", "teach", "reflect", "intake", "exit"]);

/** Check-in chip text for an outcome, resolved through the composed lesson. */
function checkinLabel(lesson: Lesson, outcome: StepOutcome): string | null {
  const step = lesson.steps.find((candidate) => candidate.id === outcome.stepId);
  if (!step) return null;
  const graded = (step.choices ?? []).some((choice) => choice.correct);
  // Check-ins and ungraded exit tickets ("how did that feel?") only.
  if (!(outcome.kind === "checkin" || (outcome.kind === "exit" && !graded))) return null;
  const response = outcome.response;
  if (!response || typeof response !== "object") return null;
  const index = (response as { choiceIndex?: unknown }).choiceIndex;
  if (typeof index !== "number") return null;
  return step.choices?.[index]?.t ?? null;
}

/** Pure projection of one stored session row (+ its typed-fallback count). */
export function projectAdultLedgerSession(
  row: Pick<
    s.WebLessonShellSession,
    "id" | "tutorSlug" | "subject" | "mode" | "status" | "sessionData" | "startedAt" | "completedAt"
  >,
  voiceFallbacks: number,
): AdultLedgerSession | null {
  const data = shellOf(row);
  if (!data) return null;
  const state: LessonShellState = data.state;
  const shell = getTutorShell(row.tutorSlug);

  const checkins: string[] = [];
  let acceptedAttempts = 0;
  for (const outcome of state.outcomes) {
    const label = checkinLabel(data.lesson, outcome);
    if (label) checkins.push(label);
    if (outcome.result === "accepted" && !NON_ATTEMPT_KINDS.has(outcome.kind)) acceptedAttempts += 1;
  }

  return {
    sessionId: row.id,
    tutorSlug: row.tutorSlug,
    tutorName: shell?.name ?? row.tutorSlug,
    subject: row.subject,
    mode: row.mode,
    status: row.status,
    scoringMode: shell?.scoringMode ?? null,
    lessonTitle: data.lesson.title,
    skillCode: data.lesson.skillCode,
    startedAt: row.startedAt ? new Date(row.startedAt).toISOString() : null,
    completedAt: row.completedAt ? new Date(row.completedAt).toISOString() : null,
    reteach: (state.reteach?.entries ?? []).map((entry) => ({
      skillCode: entry.skillCode,
      diagnosis: entry.diagnosis,
      at: entry.at,
      passed: entry.passed,
      // C03: a re-check passed on the explainer's narrated item is guided practice, not an independent pass.
      ...(entry.practice === "guided" ? { practice: "guided" as const } : {}),
    })),
    acceptedAttempts,
    voiceFallbacks,
    checkins,
    confidence: { start: state.confidenceStart, end: state.confidenceEnd },
  };
}

/** Count `voice_fallback_used` rows per session id. */
export function countVoiceFallbacks(
  events: Array<{ sessionId: string; eventType: string }>,
): Map<string, number> {
  const counts = new Map<string, number>();
  for (const event of events) {
    if (event.eventType !== "voice_fallback_used") continue;
    counts.set(event.sessionId, (counts.get(event.sessionId) ?? 0) + 1);
  }
  return counts;
}

/** Recent shell sessions for one learner, projected for the adult console. */
export async function readAdultLedger(
  db: Db,
  tenantId: string,
  learnerId: string,
  limit = 20,
): Promise<AdultLedgerSession[]> {
  const rows = await db
    .select({
      id: s.webLessonShellSessions.id,
      tutorSlug: s.webLessonShellSessions.tutorSlug,
      subject: s.webLessonShellSessions.subject,
      mode: s.webLessonShellSessions.mode,
      status: s.webLessonShellSessions.status,
      sessionData: s.webLessonShellSessions.sessionData,
      startedAt: s.webLessonShellSessions.startedAt,
      completedAt: s.webLessonShellSessions.completedAt,
    })
    .from(s.webLessonShellSessions)
    .where(
      and(
        eq(s.webLessonShellSessions.tenantId, tenantId),
        eq(s.webLessonShellSessions.learnerId, learnerId),
      ),
    )
    .orderBy(desc(s.webLessonShellSessions.startedAt))
    .limit(limit);
  if (rows.length === 0) return [];

  const sessionIds = rows.map((row) => row.id);
  const events = await db
    .select({
      sessionId: s.webLessonShellEvents.sessionId,
      eventType: s.webLessonShellEvents.eventType,
    })
    .from(s.webLessonShellEvents)
    .where(
      and(
        eq(s.webLessonShellEvents.tenantId, tenantId),
        inArray(s.webLessonShellEvents.sessionId, sessionIds),
        eq(s.webLessonShellEvents.eventType, "voice_fallback_used"),
      ),
    );
  const fallbacks = countVoiceFallbacks(events);

  return rows
    .map((row) => projectAdultLedgerSession(row, fallbacks.get(row.id) ?? 0))
    .filter((row): row is AdultLedgerSession => row !== null);
}
