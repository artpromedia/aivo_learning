import { describe, expect, it } from "vitest";

import {
  GRADE_BANDS,
  GRADE_LEVELS,
  SUBJECT_IDS,
  TUTOR_KEYS,
  TUTOR_SUBJECTS,
  gradeBandForLevel,
  tutorForSubject,
} from "./vocabulary.js";

describe("canonical tutor/subject vocabulary", () => {
  it("has exactly 14 tutors and 16 subjects", () => {
    expect(TUTOR_KEYS).toHaveLength(14);
    expect(SUBJECT_IDS).toHaveLength(16);
    expect(new Set(TUTOR_KEYS).size).toBe(14);
    expect(new Set(SUBJECT_IDS).size).toBe(16);
  });

  it("homework is not a tutor (orchestration mode, not a fifteenth tutor)", () => {
    expect(TUTOR_KEYS).not.toContain("homework");
  });

  it("matches the charter's tutor→subject table exactly", () => {
    expect(TUTOR_SUBJECTS).toEqual({
      nova: ["math"],
      sage: ["reading", "writing"],
      spark: ["science"],
      chrono: ["social-studies"],
      pixel: ["coding"],
      echo: ["speech"],
      harmony: ["social"],
      atlas: ["geography"],
      cadence: ["music"],
      vigor: ["physical-education"],
      lingua: ["world-languages"],
      forge: ["engineering"],
      compass: ["executive-function", "life"],
      muse: ["art"],
    });
  });

  it("covers every subject exactly once across all tutors", () => {
    const covered = Object.values(TUTOR_SUBJECTS).flat();
    expect(covered.slice().sort()).toEqual([...SUBJECT_IDS].sort());
    expect(covered).toHaveLength(SUBJECT_IDS.length);
  });

  it("tutorForSubject resolves every subject", () => {
    for (const subject of SUBJECT_IDS) {
      const tutor = tutorForSubject(subject);
      expect(TUTOR_SUBJECTS[tutor]).toContain(subject);
    }
  });

  it("maps every grade level into a band", () => {
    for (const level of GRADE_LEVELS) {
      expect(GRADE_BANDS).toContain(gradeBandForLevel(level));
    }
  });
});
