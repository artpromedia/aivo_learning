/**
 * pickWhyLessonSentence — the "Why this lesson?" chip's sentence policy:
 *   - class-plan sentence ONLY when persisted provenance names a unit AND
 *     the source is teacher/school/district
 *   - standards sentence ONLY for jurisdictional source with a grade
 *   - everything else (no provenance, resolver gap, fallback source,
 *     unsafe unit strings) → the honest generic fallback
 * Learner-surface hygiene: unit titles that look like file names or email
 * addresses never reach the learner.
 */
import { describe, it, expect } from "vitest";
import { pickWhyLessonSentence } from "./WhyLessonChip";

describe("pickWhyLessonSentence", () => {
  it("class plan: teacher/school/district source with a named unit", () => {
    for (const source of ["teacher_uploaded_plan", "school_curriculum", "district_curriculum"]) {
      expect(
        pickWhyLessonSentence({
          curriculumSource: source,
          curriculumProvenance: { unit: "Fractions on a number line" },
        }, "target"),
      ).toEqual({ kind: "classTarget", unit: "Fractions on a number line" });
    }
  });

  it("standards: jurisdictional source with a grade", () => {
    expect(
      pickWhyLessonSentence({
        curriculumSource: "jurisdictional_curriculum",
        curriculumProvenance: { gradeLevel: "3", jurisdiction: "US-CA" },
      }),
    ).toEqual({ kind: "standards", grade: "3" });
  });

  it("fallback: no provenance at all", () => {
    expect(pickWhyLessonSentence({})).toEqual({ kind: "fallback" });
    expect(pickWhyLessonSentence({ curriculumSource: null, curriculumProvenance: null })).toEqual({
      kind: "fallback",
    });
  });

  it("fallback: class-plan source but NO named unit (never fabricates one)", () => {
    expect(
      pickWhyLessonSentence({ curriculumSource: "teacher_uploaded_plan", curriculumProvenance: {} }),
    ).toEqual({ kind: "fallback" });
  });

  it("fallback: grade-level fallback source never claims a plan or standards", () => {
    expect(
      pickWhyLessonSentence({
        curriculumSource: "grade_level_fallback",
        curriculumProvenance: { degradationReason: "resolver_unavailable" },
      }),
    ).toEqual({ kind: "fallback" });
  });

  it("learner hygiene: file names and emails never surface as the unit", () => {
    for (const unit of ["week3_plan.docx", "scope-sequence.pdf", "ms.rivera@school.org"]) {
      expect(
        pickWhyLessonSentence({
          curriculumSource: "teacher_uploaded_plan",
          curriculumProvenance: { unit },
        }),
      ).toEqual({ kind: "fallback" });
    }
  });
});
