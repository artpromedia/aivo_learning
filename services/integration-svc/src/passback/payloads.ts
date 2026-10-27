/**
 * IX04 — every LMS-bound request body, built from an explicit allowlist
 * (contract §F2/§F3). Each builder takes only the typed values it needs and
 * returns a FRESH object whose key set is fixed; nothing from an event, a
 * ledger row, a learner record or a provider response can ride along. The
 * passback tests pin each builder's key set exactly and assert no profile
 * field (accommodations, functioning level, IEP/504, disability, sensory,
 * grade/delivery bands, names, emails, free text) ever appears.
 */
import type { AgsActivityProgress, AgsGradingProgress, LmsGradingMode, LmsScoreBasis } from "@aivo/db";

// ---------------------------------------------------------------------------
// Grade passback
// ---------------------------------------------------------------------------

export interface AgsScoreBody {
  userId: string;
  scoreGiven?: number;
  scoreMaximum?: number;
  activityProgress: AgsActivityProgress;
  gradingProgress: AgsGradingProgress;
  timestamp: string;
}

/**
 * IMS AGS score. `completion_only` omits scoreGiven AND scoreMaximum (a
 * completion signal, no grade). No `comment` and no other key, ever.
 */
export function buildAgsScoreBody(input: {
  platformUserId: string;
  scoreBasis: LmsScoreBasis;
  scoreGiven: number | null;
  scoreMaximum: number;
  activityProgress: AgsActivityProgress;
  gradingProgress: AgsGradingProgress;
  occurredAt: Date;
}): AgsScoreBody {
  const body: AgsScoreBody = {
    userId: String(input.platformUserId),
    activityProgress: input.activityProgress,
    gradingProgress: input.gradingProgress,
    timestamp: new Date(input.occurredAt).toISOString(),
  };
  if (input.scoreBasis !== "completion_only" && typeof input.scoreGiven === "number") {
    body.scoreGiven = Number(input.scoreGiven);
    body.scoreMaximum = Number(input.scoreMaximum);
  }
  return body;
}

/** Google Classroom studentSubmissions.patch (updateMask=assignedGrade,draftGrade). */
export function buildClassroomGradePatch(scoreGiven: number): { assignedGrade: number; draftGrade: number } {
  const grade = Number(scoreGiven);
  return { assignedGrade: grade, draftGrade: grade };
}

/**
 * The Canvas grading_type an AIVO grading mode creates (the assignment-create
 * body and the grade body share this, so the grade always matches the type
 * Canvas holds). PATCH /api/lms/assignments refuses grading-mode changes on
 * Canvas rows, so the row's mode stays the create-time type.
 */
export function canvasGradingType(gradingMode: LmsGradingMode): "pass_fail" | "points" {
  return gradingMode === "completion" ? "pass_fail" : "points";
}

/**
 * Canvas submissions PUT. A pass_fail assignment (created from a completion
 * assignment) takes "complete"; a points assignment takes the numeric score
 * (completion credit there is the full score_maximum, as score-rule sets it).
 */
export function buildCanvasGradeBody(input: {
  gradingType: "pass_fail" | "points";
  scoreGiven: number;
}): { submission: { posted_grade: string } } {
  const posted = input.gradingType === "pass_fail" ? "complete" : String(Number(input.scoreGiven));
  return { submission: { posted_grade: posted } };
}

/** Schoology section grades PUT. */
export function buildSchoologyGradeBody(input: {
  assignmentId: string;
  enrollmentId: string;
  scoreGiven: number;
}): {
  grades: { grade: Array<{ type: "assignment"; assignment_id: string; enrollment_id: string; grade: number }> };
} {
  return {
    grades: {
      grade: [
        {
          type: "assignment",
          assignment_id: String(input.assignmentId),
          enrollment_id: String(input.enrollmentId),
          grade: Number(input.scoreGiven),
        },
      ],
    },
  };
}

// ---------------------------------------------------------------------------
// Teacher assignment creation (API connections)
// ---------------------------------------------------------------------------

export interface AssignmentCreateInput {
  title: string;
  scoreMaximum: number;
  gradingMode: LmsGradingMode;
  /** The AIVO activity URL — the ONLY content AIVO puts in a provider description/material. */
  activityUrl: string;
  dueAt?: Date;
}

export function buildClassroomCourseWorkBody(input: AssignmentCreateInput): Record<string, unknown> {
  const body: Record<string, unknown> = {
    title: String(input.title),
    workType: "ASSIGNMENT",
    state: "PUBLISHED",
    maxPoints: Number(input.scoreMaximum),
    materials: [{ link: { url: String(input.activityUrl) } }],
  };
  if (input.dueAt) {
    const d = new Date(input.dueAt);
    body.dueDate = { year: d.getUTCFullYear(), month: d.getUTCMonth() + 1, day: d.getUTCDate() };
    body.dueTime = { hours: d.getUTCHours(), minutes: d.getUTCMinutes() };
  }
  return body;
}

export function buildCanvasAssignmentBody(input: AssignmentCreateInput): {
  assignment: {
    name: string;
    points_possible: number;
    grading_type: "pass_fail" | "points";
    submission_types: ["none"];
    published: true;
    description: string;
  };
} {
  return {
    assignment: {
      name: String(input.title),
      points_possible: Number(input.scoreMaximum),
      grading_type: canvasGradingType(input.gradingMode),
      submission_types: ["none"],
      published: true,
      description: String(input.activityUrl),
    },
  };
}

export function buildSchoologyAssignmentBody(input: AssignmentCreateInput): {
  title: string;
  max_points: number;
  description: string;
} {
  return {
    title: String(input.title),
    max_points: Number(input.scoreMaximum),
    description: String(input.activityUrl),
  };
}
