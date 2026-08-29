/**
 * Learner-home client transport (design handoff D2 + D10).
 *
 * Same F-10 dual transport as the lesson shell: learning-svc through the BFF
 * proxy first, the in-process first-party route on the documented
 * setup-degrade codes only (see `dual` in ./lesson-shell). Both trees answer
 * the SAME contract, so nothing here re-shapes, defaults or patches a
 * response. A field the server left null stays null all the way to the card,
 * and the card renders nothing there.
 *
 * There is deliberately NO read fallback in this file. A read that fails is
 * reported as a failure: the alternative is a plausible-looking mission the
 * learner cannot act on (a title for a lesson that does not exist, a step
 * count nobody saved), which is exactly the fabricated-read class
 * scripts/check-fabricated-reads.mjs exists to keep out of lib/api. Offline
 * survivability belongs to the caller's last-good cache, where it can be
 * labelled as "as of" rather than passed off as fresh.
 */
import type { Result } from "@/lib/contracts/types";
import { dual, jsonCall } from "./lesson-shell";

// ---- Mission (D2) ----------------------------------------------------------

/** Mission rungs. Mirrors the server's closed set (learning-svc mission.ts). */
export type MissionKind = "continue" | "homeworkFirst" | "start" | "chooseTutor";

/** What the learner is expected to do next. Closed set. */
export type MissionNextAction = "resume_step" | "start_lesson" | "open_homework" | "choose_tutor";

/** Which system a due date came from. Closed set: no unattributed due dates. */
export type MissionDueSource = "teacher_assignment" | "external_classwork";

/** What the SERVER knows about offline readiness (it cannot see a client cache). */
export type MissionOfflineAvailability = "cached" | "requires_network" | "unknown";

/** Closed "why this" key vocabulary: the server picks the key, the client owns the words. */
export type MissionWhyKey = "resumeSaved" | "dueSoon" | "classGoal" | "nextSkill" | "pickTutor";

/**
 * The ONE next thing, as the server derived it.
 *
 * Every nullable field means "the server has no evidence for this", and the
 * renderer must treat it as "render nothing" rather than as "render a
 * default". In particular: no totalSteps means no progress indicator at all,
 * and a null estimatedMinutesRemaining means the copy says where the learner
 * was saved, never how long is left.
 */
export interface MissionDTO {
  kind: MissionKind;
  /** Lesson TEMPLATE id of the resumable run; null when nothing is mid-flight. */
  lessonId: string | null;
  tutorSlug: string | null;
  title: string | null;
  currentStepIndex: number | null;
  totalSteps: number | null;
  /** Null unless the lesson itself carries timing. Never a per-step guess. */
  estimatedMinutesRemaining: number | null;
  lastActivityAt: string | null;
  resumeSessionId: string | null;
  nextExpectedAction: MissionNextAction;
  offlineAvailability: MissionOfflineAvailability;
  dueAt: string | null;
  dueSource: MissionDueSource | null;
  recommendationReasonCode: string | null;
  whyKey: MissionWhyKey | null;
  whyParams: Record<string, string> | null;
}

/**
 * GET the learner's mission. learning-svc owns the canonical derivation; the
 * web-local mirror answers the same shape from the in-process stores, with
 * null wherever that topology holds no evidence (it has no due-date store, so
 * dueAt is null there and the home shows no due chip).
 */
export function getLearnerMission(learnerId: string): Promise<Result<{ mission: MissionDTO }>> {
  const id = encodeURIComponent(learnerId);
  return dual<{ mission: MissionDTO }>(
    `/api/learning/learners/${id}/mission`,
    `/api/learner/mission?learnerId=${id}`,
  );
}

// ---- Quiz attempt state (D10) ----------------------------------------------
// First-party ONLY: there is no learning-svc twin to dual against. The quiz
// itself and its grading live in family-svc; this is just the in-flight
// attempt, so that "finish later" and "come back to this one" are real.

/** Local attempt state. Never a score, never a claim about family-svc. */
export type QuizSessionStatus = "in_progress" | "submitted";

export interface QuizSession {
  quizId: string;
  /** questionId -> the learner's current response text. */
  answers: Record<string, string>;
  /** Question ids the learner marked to come back to, in flag order. */
  flaggedQuestionIds: string[];
  status: QuizSessionStatus;
  updatedAt: string;
}

/**
 * The learner's in-flight attempt at this quiz, or null when there is none.
 * Null is the honest answer for "never started" AND for "already submitted":
 * neither has anything left to restore, and the score comes from family-svc.
 */
export function getQuizSession(quizId: string): Promise<Result<{ session: QuizSession | null }>> {
  return jsonCall<{ session: QuizSession | null }>(
    `/api/quiz-sessions/${encodeURIComponent(quizId)}`,
    undefined,
    undefined,
    "QUIZ",
  );
}

/**
 * Save the in-flight attempt (answers + flags). Learner-self only, server-side:
 * `learnerId` must be the signed-in learner, and the route 404s otherwise.
 * A failure is returned as a failure, so the caller must not show "saved".
 */
export function saveQuizSession(
  quizId: string,
  input: {
    learnerId: string;
    answers: Record<string, string>;
    flaggedQuestionIds: string[];
    status?: QuizSessionStatus;
  },
): Promise<Result<{ session: QuizSession }>> {
  return jsonCall<{ session: QuizSession }>(
    `/api/quiz-sessions/${encodeURIComponent(quizId)}`,
    input,
    undefined,
    "QUIZ",
  );
}
