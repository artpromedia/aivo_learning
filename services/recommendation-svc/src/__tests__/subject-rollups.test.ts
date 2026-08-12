/**
 * GL-A6-4 remainder — the checkpoint SubjectRollup carries its FULL
 * documented shape, and every non-derivable value is null, never invented.
 */
import { describe, expect, it } from "vitest";
import { buildSubjectRollups, type CurriculumStandardTargets } from "../services/subject-rollups.js";
import type { MonitorClassification, SkillWindow } from "../services/monitor-rules.js";

const NOW = new Date("2026-08-11T12:00:00Z");

function window(over: Partial<SkillWindow> & { skillId: string; subjectKey: string }): SkillWindow {
  return {
    p: 0.6,
    nObs: 5,
    independentObs: 4,
    supportedObs: 1,
    accessBarrierCount: 0,
    recentP: [0.5, 0.6],
    trend: "stable",
    distinctSessions: 3,
    uncertainty: null,
    lastEvidenceAt: null,
    ...over,
  };
}

function targets(versionId: string, map: Record<string, string[]>): CurriculumStandardTargets {
  return {
    curriculumVersionId: versionId,
    standardSkills: new Map(Object.entries(map).map(([k, v]) => [k, new Set(v)])),
  };
}

describe("buildSubjectRollups — counters and honesty", () => {
  it("emits ONLY observed subjects — nothing fabricated for unobserved ones", () => {
    const rollups = buildSubjectRollups({
      windows: [window({ skillId: "m1", subjectKey: "math" })],
      classifications: new Map<string, MonitorClassification>(),
      targetsBySubject: new Map(),
      now: NOW,
    });
    expect(Object.keys(rollups)).toEqual(["math"]);
  });

  it("counts mastery channels and gaps from classifications, observations from windows", () => {
    const rollups = buildSubjectRollups({
      windows: [
        window({ skillId: "m1", subjectKey: "math", nObs: 7 }),
        window({ skillId: "m2", subjectKey: "math", nObs: 3 }),
        window({ skillId: "m3", subjectKey: "math", nObs: 2 }),
      ],
      classifications: new Map<string, MonitorClassification>([
        ["m1", "mastered_independent"],
        ["m2", "mastered_with_support"],
        ["m3", "prerequisite_gap"],
      ]),
      targetsBySubject: new Map(),
      now: NOW,
    });
    expect(rollups.math.independentMastered).toBe(1);
    expect(rollups.math.supportedMastered).toBe(1);
    expect(rollups.math.prerequisiteGaps).toBe(1);
    expect(rollups.math.observations).toBe(12);
  });

  it("meanUncertainty averages only reported widths and is null when none exist", () => {
    const withU = buildSubjectRollups({
      windows: [
        window({ skillId: "a", subjectKey: "math", uncertainty: 0.2 }),
        window({ skillId: "b", subjectKey: "math", uncertainty: 0.4 }),
        window({ skillId: "c", subjectKey: "math", uncertainty: null }),
      ],
      classifications: new Map(),
      targetsBySubject: new Map(),
      now: NOW,
    });
    expect(withU.math.meanUncertainty).toBeCloseTo(0.3, 10);
    const withoutU = buildSubjectRollups({
      windows: [window({ skillId: "a", subjectKey: "math" })],
      classifications: new Map(),
      targetsBySubject: new Map(),
      now: NOW,
    });
    expect(withoutU.math.meanUncertainty).toBeNull();
  });

  it("evidenceAgeDays is the age of the NEWEST evidence, null without timestamps", () => {
    const rollups = buildSubjectRollups({
      windows: [
        window({
          skillId: "a",
          subjectKey: "math",
          lastEvidenceAt: new Date("2026-08-01T12:00:00Z"),
        }),
        window({
          skillId: "b",
          subjectKey: "math",
          lastEvidenceAt: new Date("2026-08-09T12:00:00Z"),
        }),
      ],
      classifications: new Map(),
      targetsBySubject: new Map(),
      now: NOW,
    });
    expect(rollups.math.evidenceAgeDays).toBeCloseTo(2, 5);
    const noTs = buildSubjectRollups({
      windows: [window({ skillId: "a", subjectKey: "math" })],
      classifications: new Map(),
      targetsBySubject: new Map(),
      now: NOW,
    });
    expect(noTs.math.evidenceAgeDays).toBeNull();
  });
});

describe("buildSubjectRollups — standards-weighted fields", () => {
  it("stays null (with a null version pin) when no curriculum frame is assigned", () => {
    const rollups = buildSubjectRollups({
      windows: [window({ skillId: "m1", subjectKey: "math" })],
      classifications: new Map<string, MonitorClassification>([["m1", "mastered_independent"]]),
      targetsBySubject: new Map(),
      now: NOW,
    });
    expect(rollups.math.weightedMastery).toBeNull();
    expect(rollups.math.standardCoverage).toBeNull();
    expect(rollups.math.curriculumVersionId).toBeNull();
  });

  it("computes coverage and conservative mastery against the pinned version", () => {
    // Frame: 4 standards. std1 (skills m1,m2) fully mastered; std2 (m3)
    // observed but not mastered; std3 (m4) unobserved; std4 (m5) unobserved.
    const rollups = buildSubjectRollups({
      windows: [
        window({ skillId: "m1", subjectKey: "math" }),
        window({ skillId: "m2", subjectKey: "math" }),
        window({ skillId: "m3", subjectKey: "math" }),
      ],
      classifications: new Map<string, MonitorClassification>([
        ["m1", "mastered_independent"],
        ["m2", "mastered_independent"],
        ["m3", "progressing"],
      ]),
      targetsBySubject: new Map([
        [
          "math",
          targets("cv-123", {
            std1: ["m1", "m2"],
            std2: ["m3"],
            std3: ["m4"],
            std4: ["m5"],
          }),
        ],
      ]),
      now: NOW,
    });
    expect(rollups.math.curriculumVersionId).toBe("cv-123");
    expect(rollups.math.standardCoverage).toBeCloseTo(0.5, 10); // 2 of 4 covered
    expect(rollups.math.weightedMastery).toBeCloseTo(0.5, 10); // 1 of 2 covered mastered
  });

  it("a support-dependent skill keeps its standard un-mastered (fail-closed)", () => {
    const rollups = buildSubjectRollups({
      windows: [
        window({ skillId: "m1", subjectKey: "math" }),
        window({ skillId: "m2", subjectKey: "math" }),
      ],
      classifications: new Map<string, MonitorClassification>([
        ["m1", "mastered_independent"],
        ["m2", "mastered_with_support"],
      ]),
      targetsBySubject: new Map([["math", targets("cv-9", { std1: ["m1", "m2"] })]]),
      now: NOW,
    });
    expect(rollups.math.standardCoverage).toBe(1);
    expect(rollups.math.weightedMastery).toBe(0);
  });

  it("weightedMastery is null (not 0) when the frame exists but nothing is covered", () => {
    const rollups = buildSubjectRollups({
      windows: [window({ skillId: "mX", subjectKey: "math" })],
      classifications: new Map(),
      targetsBySubject: new Map([["math", targets("cv-1", { std1: ["other-skill"] })]]),
      now: NOW,
    });
    expect(rollups.math.standardCoverage).toBe(0);
    expect(rollups.math.weightedMastery).toBeNull();
    expect(rollups.math.curriculumVersionId).toBe("cv-1");
  });
});
