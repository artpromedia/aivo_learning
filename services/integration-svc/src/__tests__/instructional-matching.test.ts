/**
 * Classroom Sync — deterministic course→classroom matching rules.
 *
 * Pure functions only: token extraction, Jaccard similarity, the evidence-
 * weighted scorer, and the AUTO_MATCHED / PENDING / CONFLICT decision.
 * Ambiguity (two near-equal top candidates) must NEVER auto-resolve.
 */
import { describe, expect, it } from "vitest";
import {
  jaccard,
  nameTokens,
  scoreCandidate,
  suggestionStatus,
  type ClassroomCandidate,
  type CourseCandidate,
  type MatchSuggestion,
} from "../instructional/matching.js";

describe("nameTokens", () => {
  it("lowercases, strips punctuation, and drops noise words", () => {
    expect(nameTokens("The Grade 5 Math Class - Period 2")).toEqual(new Set(["5", "math", "2"]));
  });

  it("drops the gr/grade/section/class/period noise words", () => {
    expect(nameTokens("Gr 4 Science Section B")).toEqual(new Set(["4", "science", "b"]));
  });

  it("keeps meaningful hyphen/apostrophe fragments as separate tokens", () => {
    expect(nameTokens("Ms. O'Neil's Pre-Algebra")).toEqual(new Set(["ms", "o", "neil", "s", "pre", "algebra"]));
  });

  it("returns an empty set for noise-only or empty input", () => {
    expect(nameTokens("")).toEqual(new Set());
    expect(nameTokens("The Class")).toEqual(new Set());
  });
});

describe("jaccard", () => {
  it("is 0 when either set is empty", () => {
    expect(jaccard(new Set(), new Set(["a"]))).toBe(0);
    expect(jaccard(new Set(["a"]), new Set())).toBe(0);
    expect(jaccard(new Set(), new Set())).toBe(0);
  });

  it("is 1 for identical sets and 0 for disjoint sets", () => {
    expect(jaccard(new Set(["a", "b"]), new Set(["a", "b"]))).toBe(1);
    expect(jaccard(new Set(["a"]), new Set(["b"]))).toBe(0);
  });

  it("computes intersection over union for partial overlap", () => {
    expect(jaccard(new Set(["a", "b"]), new Set(["b", "c"]))).toBeCloseTo(1 / 3, 10);
    expect(jaccard(new Set(["algebra", "honors"]), new Set(["algebra"]))).toBeCloseTo(0.5, 10);
  });
});

function course(overrides: Partial<CourseCandidate> = {}): CourseCandidate {
  return {
    externalCourseName: "Algebra",
    externalCourseSection: null,
    gradeLevels: [],
    rosterLearnerIds: new Set(),
    ownerTeacherAivoId: null,
    ...overrides,
  };
}

function classroom(overrides: Partial<ClassroomCandidate> = {}): ClassroomCandidate {
  return {
    id: "class-1",
    name: "Algebra",
    gradeLevel: null,
    teacherId: null,
    enrolledLearnerIds: new Set(),
    ...overrides,
  };
}

describe("scoreCandidate — evidence composition", () => {
  it("name-only exact match: single name_similarity evidence at weight 0.4", () => {
    const s = scoreCandidate(course(), classroom());
    expect(s.classroomId).toBe("class-1");
    expect(s.evidence).toHaveLength(1);
    expect(s.evidence[0]).toMatchObject({ kind: "name_similarity", weight: 0.4 });
    expect(s.confidence).toBeCloseTo(0.4, 3);
  });

  it("partial name overlap scales the name weight by the jaccard score", () => {
    const s = scoreCandidate(course({ externalCourseName: "Algebra Honors" }), classroom());
    // jaccard({algebra,honors},{algebra}) = 0.5 → weight 0.5 * 0.4 = 0.2
    expect(s.evidence[0].weight).toBeCloseTo(0.2, 3);
    expect(s.confidence).toBeCloseTo(0.2, 3);
  });

  it("the course section participates in the course name tokens", () => {
    const s = scoreCandidate(
      course({ externalCourseName: "Math", externalCourseSection: "Period 3" }),
      classroom({ name: "Math 3" }),
    );
    // tokens: course {math, 3} (period is noise) vs class {math, 3} → jaccard 1
    expect(s.evidence[0].weight).toBeCloseTo(0.4, 3);
  });

  it("adds teacher_match (+0.25) only when both teacher ids exist and agree", () => {
    const matched = scoreCandidate(
      course({ ownerTeacherAivoId: "t-1" }),
      classroom({ teacherId: "t-1" }),
    );
    expect(matched.evidence.map((e) => e.kind)).toEqual(["name_similarity", "teacher_match"]);
    expect(matched.confidence).toBeCloseTo(0.65, 3);

    const mismatched = scoreCandidate(course({ ownerTeacherAivoId: "t-1" }), classroom({ teacherId: "t-2" }));
    expect(mismatched.evidence.map((e) => e.kind)).toEqual(["name_similarity"]);
    const oneSided = scoreCandidate(course({ ownerTeacherAivoId: "t-1" }), classroom({ teacherId: null }));
    expect(oneSided.evidence.map((e) => e.kind)).toEqual(["name_similarity"]);
  });

  it("adds grade_match (+0.1) when the classroom grade is among the course grade levels", () => {
    const s = scoreCandidate(
      course({ ownerTeacherAivoId: "t-1", gradeLevels: ["4", "5"] }),
      classroom({ teacherId: "t-1", gradeLevel: "5" }),
    );
    expect(s.evidence.map((e) => e.kind)).toEqual(["name_similarity", "teacher_match", "grade_match"]);
    expect(s.confidence).toBeCloseTo(0.75, 3);
  });

  it("adds roster_overlap scaled by overlap over the larger roster (max weight 0.35)", () => {
    const partial = scoreCandidate(
      course({ externalCourseName: "Nothing Shared", rosterLearnerIds: new Set(["l1", "l2", "l3", "l4"]) }),
      classroom({ name: "Completely Different", enrolledLearnerIds: new Set(["l1", "l2"]) }),
    );
    // overlap 2 / max(4, 2) = 0.5 → weight 0.175; no name overlap.
    expect(partial.evidence).toHaveLength(1);
    expect(partial.evidence[0]).toMatchObject({ kind: "roster_overlap", weight: 0.175 });
    expect(partial.evidence[0].detail).toContain("2 shared learner");
    expect(partial.confidence).toBeCloseTo(0.175, 3);
  });

  it("zero roster overlap produces no roster evidence", () => {
    const s = scoreCandidate(
      course({ rosterLearnerIds: new Set(["a"]) }),
      classroom({ enrolledLearnerIds: new Set(["b"]) }),
    );
    expect(s.evidence.map((e) => e.kind)).toEqual(["name_similarity"]);
  });

  it("caps confidence at 1 when all evidence stacks (0.4+0.25+0.1+0.35 = 1.1)", () => {
    const s = scoreCandidate(
      course({
        ownerTeacherAivoId: "t-1",
        gradeLevels: ["6"],
        rosterLearnerIds: new Set(["l1", "l2"]),
      }),
      classroom({ teacherId: "t-1", gradeLevel: "6", enrolledLearnerIds: new Set(["l1", "l2"]) }),
    );
    expect(s.evidence).toHaveLength(4);
    expect(s.confidence).toBe(1);
  });

  it("no evidence at all scores 0", () => {
    const s = scoreCandidate(
      course({ externalCourseName: "Chemistry" }),
      classroom({ name: "Woodworking" }),
    );
    expect(s.evidence).toHaveLength(0);
    expect(s.confidence).toBe(0);
  });
});

function suggestion(confidence: number): MatchSuggestion {
  return { classroomId: `c-${confidence}`, confidence, evidence: [] };
}

describe("chooseAssignmentForClassSubject (B05)", () => {
  const math = { subject: "math" };
  const reading = { subject: "reading" };

  it("a known class subject aligns ONLY against that subject's assignment", async () => {
    const { chooseAssignmentForClassSubject } = await import("../instructional/alignment.js");
    expect(chooseAssignmentForClassSubject([reading, math], "math")).toBe(math);
    // The audited defect: no subject match fell back to assignments[0]
    // (an unrelated subject). Unresolved must win instead.
    expect(chooseAssignmentForClassSubject([reading], "math")).toBeUndefined();
  });

  it("without a class subject, only a single assignment is unambiguous", async () => {
    const { chooseAssignmentForClassSubject } = await import("../instructional/alignment.js");
    expect(chooseAssignmentForClassSubject([math], undefined)).toBe(math);
    expect(chooseAssignmentForClassSubject([reading, math], undefined)).toBeUndefined();
    expect(chooseAssignmentForClassSubject([], undefined)).toBeUndefined();
  });
});

describe("suggestionStatus", () => {
  it("empty candidate list → PENDING", () => {
    expect(suggestionStatus([])).toBe("PENDING");
  });

  it("a clear winner at ≥0.9 → AUTO_MATCHED", () => {
    expect(suggestionStatus([suggestion(0.95)])).toBe("AUTO_MATCHED");
    expect(suggestionStatus([suggestion(0.9)])).toBe("AUTO_MATCHED");
    expect(suggestionStatus([suggestion(0.95), suggestion(0.5)])).toBe("AUTO_MATCHED");
  });

  it("two close top candidates (within 0.08, top ≥0.5) → CONFLICT, never auto", () => {
    expect(suggestionStatus([suggestion(0.95), suggestion(0.9)])).toBe("CONFLICT");
    expect(suggestionStatus([suggestion(0.6), suggestion(0.55)])).toBe("CONFLICT");
  });

  it("weak candidates → PENDING (below auto threshold, or too weak to conflict)", () => {
    expect(suggestionStatus([suggestion(0.7)])).toBe("PENDING");
    expect(suggestionStatus([suggestion(0.89)])).toBe("PENDING");
    // Close pair but top < 0.5: ambiguity among weak candidates stays PENDING.
    expect(suggestionStatus([suggestion(0.45), suggestion(0.44)])).toBe("PENDING");
  });

  it("a comfortably separated runner-up does not create a conflict", () => {
    expect(suggestionStatus([suggestion(0.9), suggestion(0.8)])).toBe("AUTO_MATCHED");
    expect(suggestionStatus([suggestion(0.7), suggestion(0.5)])).toBe("PENDING");
  });
});
