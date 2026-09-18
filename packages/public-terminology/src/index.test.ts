import { describe, expect, it } from "vitest";
import {
  CANONICAL_TERMS,
  CORE_MESSAGE,
  CORE_TUTORS,
  DEPRECATED_PUBLIC_TERMS,
  DUAL_SUBJECT_TUTORS,
  EXPANSION_TUTORS,
  READINESS_GATED_TERMS,
  SCOPE_SENTENCE,
  SUBJECT_COUNT,
  terminologyProblems,
  TUTOR_COUNT,
  tutorSubjectLabel,
} from "./index.js";

describe("public terminology canon", () => {
  it("14 tutors cover 16 subjects: 12x1 + 2x2", () => {
    expect(TUTOR_COUNT).toBe(14);
    expect(SUBJECT_COUNT).toBe(16);
    expect(DUAL_SUBJECT_TUTORS).toEqual(["sage", "compass"]);
    expect(terminologyProblems()).toEqual([]);
  });

  it("dual-subject labels are the design's", () => {
    expect(tutorSubjectLabel("sage")).toBe("Reading & Writing");
    expect(tutorSubjectLabel("compass")).toBe("Executive Function & Life Skills");
    expect(tutorSubjectLabel("chrono")).toBe("Social Studies");
    expect(tutorSubjectLabel("forge")).toBe("Engineering");
    expect(tutorSubjectLabel("vigor")).toBe("Physical Education");
  });

  it("core and expansion groups are 7 + 7 with nova and sage in core", () => {
    expect(CORE_TUTORS).toHaveLength(7);
    expect(EXPANSION_TUTORS).toHaveLength(7);
    expect(CORE_TUTORS).toContain("nova");
    expect(CORE_TUTORS).toContain("sage");
  });

  it("scope sentence and core message carry the canonical counts and names", () => {
    expect(SCOPE_SENTENCE).toContain("14 specialized tutors");
    expect(SCOPE_SENTENCE).toContain("16 subjects");
    expect(CORE_MESSAGE).toContain(CANONICAL_TERMS.engine);
  });

  it("Brain Clone, digital twin, and the old engine name are deprecated public terms", () => {
    expect(DEPRECATED_PUBLIC_TERMS).toContain("Brain Clone");
    expect(DEPRECATED_PUBLIC_TERMS).toContain("digital twin");
    // Renamed by owner direction (legal-alignment review, 2026-09-18).
    expect(DEPRECATED_PUBLIC_TERMS).toContain("AIVO Adaptive Intelligence Engine");
    expect(CANONICAL_TERMS.engine).toBe("Aivo Adaptive Learning Engine");
  });

  it("AIVO EduCore is readiness-gated, never a default public term", () => {
    expect(READINESS_GATED_TERMS).toContain("AIVO EduCore");
  });
});
