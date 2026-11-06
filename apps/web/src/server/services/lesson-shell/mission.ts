/**
 * Learner mission (design handoff D2): the web-local derivation.
 *
 * The in-process twin of services/learning-svc/src/routes/mission.ts. The
 * shape is IDENTICAL on both transports (the client's dual() cannot see which
 * one answered), and so is the derivation: the same rung order, the same
 * closed vocabularies, the same refusal to estimate. Only the evidence
 * SOURCES differ, which is exactly the split every other lesson-shell mirror
 * already makes (store.ts header).
 *
 * THE RULE THIS FILE EXISTS TO KEEP: every field is either real server
 * evidence or null. The self-contained topology genuinely holds less evidence
 * than learning-svc does (there is no local teacher-assignment, classwork or
 * adaptive-decision store), and the honest consequence is `null`, never a
 * stand-in. `deriveMission` is pure so each rung is directly testable.
 */
import type { Lesson } from "@aivo/lesson-shell/server";

/** Mission rungs (D2). Closed set; the client renders one card per rung. */
export const MISSION_KINDS = ["continue", "homeworkFirst", "start", "chooseTutor"] as const;
export type MissionKind = (typeof MISSION_KINDS)[number];

/** What the learner is expected to do next. Closed set. */
export const MISSION_NEXT_ACTIONS = [
  "resume_step",
  "start_lesson",
  "open_homework",
  "choose_tutor",
] as const;
export type MissionNextAction = (typeof MISSION_NEXT_ACTIONS)[number];

/**
 * Which system the due date came from. Closed set: a due date with no named
 * source is a due date nobody can check, so there is no "other".
 */
export const MISSION_DUE_SOURCES = ["teacher_assignment", "external_classwork"] as const;
export type MissionDueSource = (typeof MISSION_DUE_SOURCES)[number];

/**
 * What the SERVER knows about offline readiness. "cached" is deliberately
 * unreachable: the server cannot see a client's cache. A resumable lesson is
 * "unknown" (its script is durable server-side and was delivered once, but
 * only the client knows whether it kept it); anything needing a fresh prepare
 * is "requires_network".
 */
export const MISSION_OFFLINE_AVAILABILITY = ["cached", "requires_network", "unknown"] as const;
export type MissionOfflineAvailability = (typeof MISSION_OFFLINE_AVAILABILITY)[number];

/** Closed recommendation-reason vocabulary (mirrors learning-svc). */
export const MISSION_RECOMMENDATION_REASON_CODES = [
  "class_goal_focus",
  "next_in_sequence",
  "variety_rotation",
  "nearest_band_match",
  "review_practice",
  "no_eligible_skill",
  "adult_choice",
  "learner_choice",
] as const;
export type MissionRecommendationReasonCode = (typeof MISSION_RECOMMENDATION_REASON_CODES)[number];

/**
 * Closed "why this" key vocabulary: the SERVER picks the key, the CLIENT owns
 * the words. Params are short substitution values only, never sentences.
 */
export const MISSION_WHY_KEYS = ["resumeSaved", "dueSoon", "classGoal", "nextSkill", "pickTutor"] as const;
export type MissionWhyKey = (typeof MISSION_WHY_KEYS)[number];

export interface MissionDTO {
  kind: MissionKind;
  lessonId: string | null;
  tutorSlug: string | null;
  title: string | null;
  currentStepIndex: number | null;
  totalSteps: number | null;
  estimatedMinutesRemaining: number | null;
  lastActivityAt: string | null;
  resumeSessionId: string | null;
  nextExpectedAction: MissionNextAction;
  offlineAvailability: MissionOfflineAvailability;
  dueAt: string | null;
  dueSource: MissionDueSource | null;
  recommendationReasonCode: MissionRecommendationReasonCode | null;
  whyKey: MissionWhyKey | null;
  whyParams: Record<string, string> | null;
}

/** A resumable lesson-shell run, already validated by `isResumable`. */
export interface MissionResumeEvidence {
  sessionId: string;
  tutorSlug: string | null;
  templateId: string | null;
  title: string | null;
  currentStepIndex: number;
  totalSteps: number;
  lastActivityAt: string | null;
  /** Minutes the lesson itself declares are left. Null when it declares none. */
  estimatedMinutesRemaining: number | null;
}

export interface MissionDueEvidence {
  dueAt: string;
  source: MissionDueSource;
}

export interface MissionEvidence {
  resume: MissionResumeEvidence | null;
  /**
   * Earliest UPCOMING due item. The web-local topology has no due store at
   * all, so this is null here today; the parameter stays so the twin keeps
   * one derivation when a local source appears.
   */
  due: MissionDueEvidence | null;
  /**
   * Latest adaptive next-action decision, mapped to the closed vocabulary.
   * Null in the web-local topology (the decision ledger lives in learning-svc).
   */
  recommendationReasonCode: MissionRecommendationReasonCode | null;
  /** The tutor of the learner's most recent run, when there is one. */
  lastTutorSlug: string | null;
}

/** A due item is "imminent" inside this window (D2). */
export const DUE_IMMINENT_HOURS = 48;

/**
 * The lesson contract (@aivo/lesson-shell) carries NO timing: no per-step
 * duration, no lesson length, nothing to divide. A remaining-minutes estimate
 * could therefore only be `remainingSteps * a number somebody made up`, so
 * this returns null and the home renders "saved at step N" instead. When
 * steps gain a real duration this is the ONE place that changes.
 */
export function estimatedMinutesRemainingFor(_lesson: Lesson, _stepIndex: number): number | null {
  return null;
}

/**
 * Parse a stored due value into an ISO instant, or null. Defensive on
 * purpose: an unparseable value is NOT a due date, and a mission with no due
 * date is more useful than one with a guessed one.
 */
export function parseDueValue(raw: unknown): string | null {
  if (raw instanceof Date) return Number.isNaN(raw.getTime()) ? null : raw.toISOString();
  if (typeof raw !== "string") return null;
  const trimmed = raw.trim();
  if (trimmed === "") return null;
  const ms = Date.parse(trimmed);
  if (Number.isNaN(ms)) return null;
  return new Date(ms).toISOString();
}

/**
 * The earliest UPCOMING due item. Past-due items are deliberately excluded:
 * AIVO holds no completion state for them, so "this was due yesterday" cannot
 * be told apart from "this was due yesterday and you finished it". Telling a
 * learner they are late when the server cannot know is the shaming failure
 * mode the design rules out.
 */
export function earliestUpcomingDue(
  candidates: readonly MissionDueEvidence[],
  now: Date,
): MissionDueEvidence | null {
  const nowMs = now.getTime();
  let best: MissionDueEvidence | null = null;
  let bestMs = Number.POSITIVE_INFINITY;
  for (const candidate of candidates) {
    const ms = Date.parse(candidate.dueAt);
    if (Number.isNaN(ms) || ms < nowMs) continue;
    if (ms < bestMs) {
      best = candidate;
      bestMs = ms;
    }
  }
  return best;
}

/** Assemble the mission from evidence. Pure: every branch is directly testable. */
export function deriveMission(evidence: MissionEvidence, now: Date): MissionDTO {
  const due = evidence.due;
  // Imminent means "inside the window and still ahead". A due date already
  // behind us is not a nudge the server can justify: see earliestUpcomingDue.
  const dueMs = due ? Date.parse(due.dueAt) : Number.NaN;
  const dueImminent =
    !Number.isNaN(dueMs) &&
    dueMs >= now.getTime() &&
    dueMs - now.getTime() <= DUE_IMMINENT_HOURS * 60 * 60 * 1000;
  const recommendationReasonCode = evidence.recommendationReasonCode;

  const base = {
    lessonId: null,
    tutorSlug: null,
    title: null,
    currentStepIndex: null,
    totalSteps: null,
    estimatedMinutesRemaining: null,
    lastActivityAt: null,
    resumeSessionId: null,
    dueAt: due?.dueAt ?? null,
    dueSource: due?.source ?? null,
    recommendationReasonCode,
    whyParams: null,
  } satisfies Omit<MissionDTO, "kind" | "nextExpectedAction" | "offlineAvailability" | "whyKey">;

  // A lesson mid-flight outranks everything: the learner already started it,
  // and a homework nudge that abandons their own work is not help.
  if (evidence.resume) {
    const r = evidence.resume;
    const whyParams =
      r.totalSteps > 0 ? { step: String(r.currentStepIndex + 1), total: String(r.totalSteps) } : null;
    return {
      ...base,
      kind: "continue",
      lessonId: r.templateId,
      tutorSlug: r.tutorSlug,
      title: r.title,
      currentStepIndex: r.currentStepIndex,
      totalSteps: r.totalSteps,
      estimatedMinutesRemaining: r.estimatedMinutesRemaining,
      lastActivityAt: r.lastActivityAt,
      resumeSessionId: r.sessionId,
      nextExpectedAction: "resume_step",
      // The script is durable server-side and was delivered once, but only the
      // client knows whether it kept it.
      offlineAvailability: "unknown",
      whyKey: "resumeSaved",
      whyParams,
    };
  }

  // Nothing mid-flight and something real is due soon.
  if (dueImminent) {
    return {
      ...base,
      kind: "homeworkFirst",
      nextExpectedAction: "open_homework",
      offlineAvailability: "requires_network",
      whyKey: "dueSoon",
    };
  }

  // A tutor we have actually seen this learner work with can be started.
  if (evidence.lastTutorSlug) {
    return {
      ...base,
      kind: "start",
      tutorSlug: evidence.lastTutorSlug,
      nextExpectedAction: "start_lesson",
      offlineAvailability: "requires_network",
      // A named planner reason earns a "why" line; no reason earns silence.
      // learning-svc keys the second branch off the decision ROW rather than
      // its mapped code; locally there is no decision store at all, so both
      // readings answer null here and the twin cannot diverge in practice.
      whyKey:
        recommendationReasonCode === "class_goal_focus"
          ? "classGoal"
          : recommendationReasonCode
            ? "nextSkill"
            : null,
    };
  }

  // No history at all: the honest ask is "pick someone to learn with".
  return {
    ...base,
    kind: "chooseTutor",
    nextExpectedAction: "choose_tutor",
    offlineAvailability: "requires_network",
    whyKey: "pickTutor",
  };
}
