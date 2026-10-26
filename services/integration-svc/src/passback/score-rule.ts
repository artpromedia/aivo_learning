/**
 * IX04 — what a completed AIVO activity is worth at an LMS line item
 * (contract §E). Pure; no I/O.
 *
 *  - homework.session.completed → ALWAYS completion only (no score), whatever
 *    the teacher's grading mode: homework help is help, never a correctness
 *    grade.
 *  - grading_mode `completion` → full credit (score_given = score_maximum).
 *  - grading_mode `graded` → the mastery estimate for the assigned activity:
 *    skill_practice reads `skillMastery[activity_id]` (the ASSIGNED skill's
 *    mastery, at the child's own level — the payload carries the number only);
 *    everything else reads `masteryScore`. No mastery value → completion only
 *    (`no_mastery_value`) — a score is never fabricated. Every MASTERY_BASES
 *    value (event.ts) is server-computed and scored the same way.
 */
import type {
  AgsGradingProgress,
  LmsActivityType,
  LmsGradingMode,
  LmsScoreBasis,
  LmsSourceEventType,
} from "@aivo/db";

export interface ScoreRuleAssignment {
  activityType: LmsActivityType;
  activityId: string;
  gradingMode: LmsGradingMode;
  scoreMaximum: number;
}

export interface ScoreRuleEvent {
  eventType: LmsSourceEventType;
  masteryScore?: number;
  skillMastery?: Record<string, number>;
}

export interface AttemptScore {
  scoreBasis: LmsScoreBasis;
  scoreGiven: number | null;
  basisReason: string | null;
  gradingProgress: AgsGradingProgress;
}

function clamp01(value: number): number {
  return Math.min(1, Math.max(0, value));
}

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

export function computeAttemptScore(assignment: ScoreRuleAssignment, event: ScoreRuleEvent): AttemptScore {
  if (event.eventType === "homework.session.completed") {
    return {
      scoreBasis: "completion_only",
      scoreGiven: null,
      basisReason: "homework_completion_only",
      gradingProgress: "PendingManual",
    };
  }
  if (assignment.gradingMode === "completion") {
    return {
      scoreBasis: "completion_credit",
      scoreGiven: round2(assignment.scoreMaximum),
      basisReason: null,
      gradingProgress: "FullyGraded",
    };
  }
  const mastery =
    assignment.activityType === "skill_practice"
      ? event.skillMastery?.[assignment.activityId]
      : event.masteryScore;
  if (typeof mastery !== "number" || !Number.isFinite(mastery)) {
    return {
      scoreBasis: "completion_only",
      scoreGiven: null,
      basisReason: "no_mastery_value",
      gradingProgress: "PendingManual",
    };
  }
  return {
    scoreBasis: "mastery",
    scoreGiven: Math.min(round2(assignment.scoreMaximum * clamp01(mastery)), round2(assignment.scoreMaximum)),
    basisReason: null,
    gradingProgress: "FullyGraded",
  };
}
