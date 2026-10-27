/**
 * IX04 passback — pure rules (no database, no network):
 *   - intake validation + the forbidden-field scan (privacy, fail closed);
 *   - the score rule (homework → completion only; graded vs completion;
 *     skill_practice uses the ASSIGNED skill's mastery; no fabricated score);
 *   - activity matching;
 *   - outbound payload builders: exact key sets, no profile fields;
 *   - outcome classification + backoff (retry vs dead, Retry-After, max).
 */
import { describe, expect, it } from "vitest";
import { findForbiddenField, parseLmsActivityEvent } from "../passback/event.js";
import { computeAttemptScore } from "../passback/score-rule.js";
import { activityMatches, candidateActivities } from "../passback/intake.js";
import {
  buildAgsScoreBody,
  buildCanvasAssignmentBody,
  buildCanvasGradeBody,
  canvasGradingType,
  buildClassroomCourseWorkBody,
  buildClassroomGradePatch,
  buildSchoologyAssignmentBody,
  buildSchoologyGradeBody,
} from "../passback/payloads.js";
import { attemptPatchFor, backoffDelayMs, classifyHttpOutcome, MAX_BACKOFF_MS } from "../passback/outcome.js";
import { classifyTokenMintError } from "../passback/writers.js";

const TENANT = "11111111-1111-4111-8111-111111111111";
const LEARNER = "22222222-2222-4222-8222-222222222222";

function lessonEvent(overrides: Record<string, unknown> = {}) {
  return {
    schema: "aivo.lms-activity-event/1",
    eventType: "learning.lesson_completed",
    sourceEventId: "lesson-session-1",
    tenantId: TENANT,
    learnerId: LEARNER,
    occurredAt: "2026-10-25T12:00:00.000Z",
    activity: { tutorSlug: "fractions", unitId: "u1", skillIds: ["math.frac.add", "math.frac.sub"] },
    completion: "completed",
    masteryScore: 0.6,
    skillMastery: { "math.frac.add": 0.9, "math.frac.sub": 0.3 },
    masteryBasis: "bkt_p_mastery",
    ...overrides,
  };
}

/** Every key the privacy rule forbids, in the spellings producers might use. */
const FORBIDDEN_SAMPLES: Array<[string, unknown]> = [
  ["accommodations", ["extended_time"]],
  ["functioningLevel", "below"],
  ["functioning_level", "below"],
  ["iepGoals", ["g1"]],
  ["IEP", true],
  ["section504", true],
  ["plan504", true],
  ["disability", "x"],
  ["diagnoses", ["x"]],
  ["sensoryProfile", { noise: "low" }],
  ["deliveryBand", "K-2"],
  ["deliveryLevel", 2],
  ["gradeBand", "3-5"],
  ["enrolledGrade", "4"],
  ["gradeLevel", "4"],
  ["name", "Ada Lovelace"],
  ["firstName", "Ada"],
  ["lastName", "Lovelace"],
  ["displayName", "Ada"],
  ["email", "ada@example.org"],
  ["notes", "free text"],
  ["comment", "free text"],
  ["reason", "free text"],
  ["prompt", "free text"],
  ["answer", "42"],
  ["transcript", "..."],
  ["independentCorrect", 3],
  ["supportedSteps", 2],
  ["problemsCorrect", 5],
  ["stars", 3],
  ["xpEarned", 50],
];

describe("parseLmsActivityEvent — validation and allowlist", () => {
  it("accepts a valid lesson event and picks only allowlisted fields", () => {
    const r = parseLmsActivityEvent({ ...lessonEvent(), unknownExtra: { anything: 1 }, activity: { ...lessonEvent().activity, extra: "x" } });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(Object.keys(r.event).sort()).toEqual(
      ["activity", "completion", "eventType", "learnerId", "masteryBasis", "masteryScore", "occurredAt", "schema", "skillMastery", "sourceEventId", "tenantId"].sort(),
    );
    expect(Object.keys(r.event.activity).sort()).toEqual(["skillIds", "tutorSlug", "unitId"]);
    expect(r.event.occurredAt.toISOString()).toBe("2026-10-25T12:00:00.000Z");
  });

  it.each(FORBIDDEN_SAMPLES)("refuses forbidden field %s at the top level with 422", (key, value) => {
    const r = parseLmsActivityEvent({ ...lessonEvent(), [key]: value });
    expect(r).toMatchObject({ ok: false, status: 422, error: "forbidden_field", field: key });
  });

  it("refuses forbidden fields nested at any depth (activity, arrays, objects)", () => {
    expect(parseLmsActivityEvent(lessonEvent({ activity: { tutorSlug: "t", accommodations: [] } }))).toMatchObject({
      status: 422,
      field: "activity.accommodations",
    });
    expect(findForbiddenField({ a: [{ b: { learnerProfile: { iep_status: "active" } } }] })).toBe("a[0].b.learnerProfile.iep_status");
    expect(findForbiddenField({ wrapper: { deep: { email: "x" } } })).toBe("wrapper.deep.email");
  });

  it("homework events may not carry a correctness score", () => {
    const hw = { ...lessonEvent(), eventType: "homework.session.completed", activity: { tutorSlug: "fractions" } };
    expect(parseLmsActivityEvent({ ...hw, skillMastery: undefined, masteryBasis: undefined })).toMatchObject({ ok: false, status: 400, field: "masteryScore" });
    expect(parseLmsActivityEvent({ ...hw, masteryScore: undefined, masteryBasis: undefined })).toMatchObject({ ok: false, status: 400, field: "masteryScore" });
    const clean = parseLmsActivityEvent({ ...hw, masteryScore: undefined, skillMastery: undefined, masteryBasis: undefined });
    expect(clean.ok).toBe(true);
  });

  it("accepts session_mastery_fold (learning-svc's no-BKT fallback) under the same 0..1 bound", () => {
    const fold = parseLmsActivityEvent(
      lessonEvent({ masteryBasis: "session_mastery_fold", masteryScore: 0.8, skillMastery: { "math.frac.add": 0.8 } }),
    );
    expect(fold).toMatchObject({
      ok: true,
      event: { masteryBasis: "session_mastery_fold", masteryScore: 0.8, skillMastery: { "math.frac.add": 0.8 } },
    });
    for (const masteryScore of [1.01, -0.2, Number.POSITIVE_INFINITY]) {
      expect(parseLmsActivityEvent(lessonEvent({ masteryBasis: "session_mastery_fold", masteryScore }))).toMatchObject({
        ok: false,
        status: 400,
        error: "invalid_event",
        field: "masteryScore",
      });
    }
    expect(
      parseLmsActivityEvent(lessonEvent({ masteryBasis: "session_mastery_fold", skillMastery: { "math.frac.add": 1.5 } })),
    ).toMatchObject({ ok: false, status: 400, field: "skillMastery" });
    // Homework carries no basis at all, this one included.
    const hw = { ...lessonEvent(), eventType: "homework.session.completed", activity: { tutorSlug: "fractions" }, masteryScore: undefined, skillMastery: undefined };
    expect(parseLmsActivityEvent({ ...hw, masteryBasis: "session_mastery_fold" })).toMatchObject({ ok: false, status: 400, field: "masteryBasis" });
  });

  it.each([
    ["schema", { schema: "aivo.lms-activity-event/2" }],
    ["eventType", { eventType: "lesson.done" }],
    ["sourceEventId", { sourceEventId: "" }],
    ["tenantId", { tenantId: "not-a-uuid" }],
    ["learnerId", { learnerId: 7 }],
    ["occurredAt", { occurredAt: "yesterday-ish" }],
    ["completion", { completion: "started" }],
    ["masteryScore", { masteryScore: 1.2 }],
    ["masteryScore", { masteryScore: Number.NaN }],
    ["skillMastery", { skillMastery: { s: -0.1 } }],
    ["masteryBasis", { masteryBasis: "vibes" }],
    ["activity.lmsAssignmentId", { activity: { tutorSlug: "t", lmsAssignmentId: "nope" } }],
  ])("400 invalid_event on %s", (field, patch) => {
    expect(parseLmsActivityEvent(lessonEvent(patch))).toMatchObject({ ok: false, status: 400, error: "invalid_event", field });
  });
});

describe("computeAttemptScore", () => {
  const graded = { activityType: "tutor_unit" as const, activityId: "fractions", gradingMode: "graded" as const, scoreMaximum: 100 };

  it("graded tutor unit → mastery × score maximum", () => {
    expect(computeAttemptScore(graded, { eventType: "learning.lesson_completed", masteryScore: 0.8 })).toEqual({
      scoreBasis: "mastery",
      scoreGiven: 80,
      basisReason: null,
      gradingProgress: "FullyGraded",
    });
    expect(computeAttemptScore({ ...graded, scoreMaximum: 10 }, { eventType: "assessment.completed", masteryScore: 0.6666 }).scoreGiven).toBe(6.67);
  });

  it("completion-only grading mode → full credit", () => {
    expect(computeAttemptScore({ ...graded, gradingMode: "completion", scoreMaximum: 25 }, { eventType: "learning.lesson_completed", masteryScore: 0.1 })).toEqual({
      scoreBasis: "completion_credit",
      scoreGiven: 25,
      basisReason: null,
      gradingProgress: "FullyGraded",
    });
  });

  it("homework → completion only regardless of grading mode or any mastery", () => {
    for (const gradingMode of ["graded", "completion"] as const) {
      expect(
        computeAttemptScore({ ...graded, activityType: "homework", gradingMode }, { eventType: "homework.session.completed", masteryScore: 1 }),
      ).toEqual({ scoreBasis: "completion_only", scoreGiven: null, basisReason: "homework_completion_only", gradingProgress: "PendingManual" });
    }
  });

  it("skill_practice uses the ASSIGNED skill's mastery, not the lesson mean", () => {
    const sp = { activityType: "skill_practice" as const, activityId: "math.frac.sub", gradingMode: "graded" as const, scoreMaximum: 100 };
    expect(
      computeAttemptScore(sp, { eventType: "learning.lesson_completed", masteryScore: 0.6, skillMastery: { "math.frac.add": 0.9, "math.frac.sub": 0.3 } }).scoreGiven,
    ).toBe(30);
    // The assigned skill has no value → no fabricated score (never the mean).
    expect(
      computeAttemptScore({ ...sp, activityId: "math.other" }, { eventType: "learning.lesson_completed", masteryScore: 0.6, skillMastery: { "math.frac.add": 0.9 } }),
    ).toEqual({ scoreBasis: "completion_only", scoreGiven: null, basisReason: "no_mastery_value", gradingProgress: "PendingManual" });
  });

  it("graded without a mastery value → completion only, no_mastery_value", () => {
    expect(computeAttemptScore(graded, { eventType: "learning.lesson_completed" }).scoreBasis).toBe("completion_only");
  });

  it("a session_mastery_fold value scores exactly like a BKT value; completion and homework rules unchanged", () => {
    const parsed = (masteryBasis: string) => {
      const r = parseLmsActivityEvent(lessonEvent({ masteryBasis, masteryScore: 0.8 }));
      if (!r.ok) throw new Error(`refused: ${r.field}`);
      return r.event;
    };
    const tenPoints = { ...graded, scoreMaximum: 10 };
    const fold = parsed("session_mastery_fold");
    expect(computeAttemptScore(tenPoints, fold)).toEqual({ scoreBasis: "mastery", scoreGiven: 8, basisReason: null, gradingProgress: "FullyGraded" });
    expect(computeAttemptScore(tenPoints, fold)).toEqual(computeAttemptScore(tenPoints, parsed("bkt_p_mastery")));
    expect(computeAttemptScore({ ...tenPoints, gradingMode: "completion" }, fold)).toEqual({
      scoreBasis: "completion_credit",
      scoreGiven: 10,
      basisReason: null,
      gradingProgress: "FullyGraded",
    });
    expect(computeAttemptScore({ ...tenPoints, activityType: "homework" }, { ...fold, eventType: "homework.session.completed" })).toEqual({
      scoreBasis: "completion_only",
      scoreGiven: null,
      basisReason: "homework_completion_only",
      gradingProgress: "PendingManual",
    });
  });
});

describe("activity matching", () => {
  const lesson = { eventType: "learning.lesson_completed" as const, activity: { tutorSlug: "fractions", unitId: "u1", skillIds: ["s1"] } };
  it("tutor unit by slug or slug:unit; skill practice by skill id", () => {
    expect(activityMatches({ activityType: "tutor_unit", activityId: "fractions" }, lesson)).toBe(true);
    expect(activityMatches({ activityType: "tutor_unit", activityId: "fractions:u1" }, lesson)).toBe(true);
    expect(activityMatches({ activityType: "tutor_unit", activityId: "fractions:u2" }, lesson)).toBe(false);
    expect(activityMatches({ activityType: "skill_practice", activityId: "s1" }, lesson)).toBe(true);
    expect(activityMatches({ activityType: "assessment", activityId: "fractions" }, lesson)).toBe(false);
  });
  it("assessment and homework vocabularies", () => {
    expect(activityMatches({ activityType: "assessment", activityId: "baseline" }, { eventType: "assessment.completed", activity: { assessmentId: "baseline" } })).toBe(true);
    const hw = { eventType: "homework.session.completed" as const, activity: { tutorSlug: "reading", homeworkAssignmentId: "hw-9" } };
    expect(candidateActivities(hw)).toEqual([
      { activityType: "homework", activityId: "hw-9" },
      { activityType: "homework", activityId: "tutor:reading" },
    ]);
    expect(activityMatches({ activityType: "tutor_unit", activityId: "reading" }, hw)).toBe(false);
  });
});

describe("outbound payload builders — exact allowlists", () => {
  const occurredAt = new Date("2026-10-25T12:00:00.000Z");

  it("AGS score body: exact keys; completion_only omits scoreGiven AND scoreMaximum", () => {
    const graded = buildAgsScoreBody({ platformUserId: "sub-1", scoreBasis: "mastery", scoreGiven: 80, scoreMaximum: 100, activityProgress: "Completed", gradingProgress: "FullyGraded", occurredAt });
    expect(Object.keys(graded).sort()).toEqual(["activityProgress", "gradingProgress", "scoreGiven", "scoreMaximum", "timestamp", "userId"]);
    expect(graded.timestamp).toBe("2026-10-25T12:00:00.000Z");
    const completion = buildAgsScoreBody({ platformUserId: "sub-1", scoreBasis: "completion_only", scoreGiven: null, scoreMaximum: 100, activityProgress: "Completed", gradingProgress: "PendingManual", occurredAt });
    expect(Object.keys(completion).sort()).toEqual(["activityProgress", "gradingProgress", "timestamp", "userId"]);
  });

  it("provider grade bodies have exactly the contract keys", () => {
    expect(buildClassroomGradePatch(80)).toEqual({ assignedGrade: 80, draftGrade: 80 });
    expect(buildCanvasGradeBody({ gradingType: "points", scoreGiven: 80 })).toEqual({ submission: { posted_grade: "80" } });
    // The grade follows the Canvas assignment's grading type, never the basis alone.
    expect(buildCanvasGradeBody({ gradingType: "points", scoreGiven: 100 })).toEqual({ submission: { posted_grade: "100" } });
    expect(buildCanvasGradeBody({ gradingType: "pass_fail", scoreGiven: 100 })).toEqual({ submission: { posted_grade: "complete" } });
    expect(canvasGradingType("completion")).toBe("pass_fail");
    expect(canvasGradingType("graded")).toBe("points");
    expect(buildSchoologyGradeBody({ assignmentId: "a1", enrollmentId: "e1", scoreGiven: 7.5 })).toEqual({
      grades: { grade: [{ type: "assignment", assignment_id: "a1", enrollment_id: "e1", grade: 7.5 }] },
    });
  });

  it("assignment-create bodies carry title/points/grading type and the AIVO URL only", () => {
    const input = { title: "Fractions", scoreMaximum: 10, gradingMode: "completion" as const, activityUrl: "https://app.example.test/lti/activities/x" };
    expect(Object.keys(buildClassroomCourseWorkBody(input)).sort()).toEqual(["materials", "maxPoints", "state", "title", "workType"]);
    expect(Object.keys(buildClassroomCourseWorkBody({ ...input, dueAt: new Date("2026-11-01T15:30:00Z") })).sort()).toEqual(
      ["dueDate", "dueTime", "materials", "maxPoints", "state", "title", "workType"],
    );
    expect(buildCanvasAssignmentBody(input)).toEqual({
      assignment: { name: "Fractions", points_possible: 10, grading_type: "pass_fail", submission_types: ["none"], published: true, description: input.activityUrl },
    });
    expect(buildCanvasAssignmentBody({ ...input, gradingMode: "graded" }).assignment.grading_type).toBe("points");
    expect(buildSchoologyAssignmentBody(input)).toEqual({ title: "Fractions", max_points: 10, description: input.activityUrl });
  });

  it("no grade-passback body ever contains a forbidden field", () => {
    const bodies = [
      buildAgsScoreBody({ platformUserId: "s", scoreBasis: "mastery", scoreGiven: 1, scoreMaximum: 2, activityProgress: "Completed", gradingProgress: "FullyGraded", occurredAt }),
      buildClassroomGradePatch(1),
      buildCanvasGradeBody({ gradingType: "points", scoreGiven: 1 }),
      buildSchoologyGradeBody({ assignmentId: "a", enrollmentId: "e", scoreGiven: 1 }),
    ];
    for (const body of bodies) expect(findForbiddenField(body)).toBeNull();
  });

  it("assignment-create bodies carry no learner data: every string value is the title, the URL or a provider constant", () => {
    const input = { title: "T-title", scoreMaximum: 1, gradingMode: "graded" as const, activityUrl: "https://x.test/a" };
    const allowedStrings = new Set(["T-title", "https://x.test/a", "ASSIGNMENT", "PUBLISHED", "points", "pass_fail", "none"]);
    const strings = (v: unknown): string[] =>
      typeof v === "string" ? [v] : Array.isArray(v) ? v.flatMap(strings) : v && typeof v === "object" ? Object.values(v).flatMap(strings) : [];
    // (Canvas's `assignment.name` is the ASSIGNMENT title the API requires,
    // not a person's name — its value is pinned to the teacher's title here.)
    for (const body of [buildClassroomCourseWorkBody(input), buildCanvasAssignmentBody(input), buildSchoologyAssignmentBody(input)]) {
      for (const value of strings(body)) expect(allowedStrings.has(value)).toBe(true);
    }
  });
});

describe("outcome classification + backoff", () => {
  const now = new Date("2026-10-25T12:00:00.000Z");
  it("2xx posted; 503/429/408/network/timeout retry; other 4xx dead", () => {
    expect(classifyHttpOutcome({ kind: "ok", status: 200, json: null })).toEqual({ kind: "posted", status: 200 });
    expect(classifyHttpOutcome({ kind: "http", status: 503 })).toMatchObject({ kind: "retry", code: "http_503" });
    expect(classifyHttpOutcome({ kind: "http", status: 429, retryAfterSeconds: 120 })).toMatchObject({ kind: "retry", code: "http_429", retryAfterSeconds: 120 });
    expect(classifyHttpOutcome({ kind: "http", status: 408 })).toMatchObject({ kind: "retry" });
    expect(classifyHttpOutcome({ kind: "network" })).toEqual({ kind: "retry", code: "network" });
    expect(classifyHttpOutcome({ kind: "timeout" })).toEqual({ kind: "retry", code: "timeout" });
    expect(classifyHttpOutcome({ kind: "http", status: 404 })).toMatchObject({ kind: "dead", code: "http_404" });
    expect(classifyHttpOutcome({ kind: "http", status: 400 })).toMatchObject({ kind: "dead", code: "http_400" });
    expect(classifyHttpOutcome({ kind: "unsafe_url" })).toMatchObject({ kind: "dead", code: "outbound_url_unsafe" });
  });

  it("exponential backoff, capped at 6 h, jitter ≤ 10 %, Retry-After honoured", () => {
    expect(backoffDelayMs(1, undefined, () => 0)).toBe(30_000);
    expect(backoffDelayMs(2, undefined, () => 0)).toBe(60_000);
    expect(backoffDelayMs(3, undefined, () => 0.999)).toBeLessThanOrEqual(132_000);
    expect(backoffDelayMs(30, undefined, () => 0)).toBe(MAX_BACKOFF_MS);
    expect(backoffDelayMs(1, 600, () => 0)).toBe(600_000);
    expect(backoffDelayMs(1, 10 * 24 * 3600, () => 0)).toBe(MAX_BACKOFF_MS);
  });

  it("a retryable failure at max attempts dead-letters", () => {
    expect(attemptPatchFor({ kind: "retry", code: "http_503", status: 503 }, { attempts: 3, maxAttempts: 8, now, random: () => 0 })).toMatchObject({
      status: "failed",
      lastError: "http_503",
      lastStatusCode: 503,
      nextAttemptAt: new Date(now.getTime() + 120_000),
    });
    expect(attemptPatchFor({ kind: "retry", code: "http_503", status: 503 }, { attempts: 8, maxAttempts: 8, now })).toMatchObject({ status: "dead", lastError: "http_503" });
    expect(attemptPatchFor({ kind: "posted", status: 200 }, { attempts: 1, maxAttempts: 8, now })).toMatchObject({ status: "posted", postedAt: now, lastError: null });
  });

  it("AGS token mint: 400/401 dead (ags_token_rejected), 5xx/network retry (ags_token_unavailable)", () => {
    expect(classifyTokenMintError(new Error("platform token endpoint rejected client-credentials grant (HTTP 401)"))).toMatchObject({ kind: "dead", code: "ags_token_rejected" });
    expect(classifyTokenMintError(new Error("… (HTTP 400)"))).toMatchObject({ kind: "dead", code: "ags_token_rejected" });
    expect(classifyTokenMintError(new Error("… (HTTP 503)"))).toMatchObject({ kind: "retry", code: "ags_token_unavailable" });
    expect(classifyTokenMintError(new TypeError("fetch failed"))).toMatchObject({ kind: "retry", code: "ags_token_unavailable" });
  });
});
