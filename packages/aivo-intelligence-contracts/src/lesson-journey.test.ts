import { describe, expect, it } from "vitest";

import {
  TEACHER_MATERIAL_MAX_EXCERPT_CHARS,
  TEACHER_MATERIAL_MAX_EXCERPTS,
  TEACHER_MATERIAL_MAX_TOTAL_CHARS,
  capMisconceptionCodes,
  capTeacherMaterial,
  curriculumHonestyAllowsAlignedClaim,
  masteryBandOf,
  normalizeMasteryTrend,
  objectiveLearningOf,
  sanitizeTeacherMaterialText,
  teacherMaterialAnchorLabel,
  teacherMaterialContentHash,
  teacherMaterialKeyPart,
  teacherMaterialWire,
  type TeacherMaterialExcerpt,
} from "./lesson-journey.js";
import {
  curriculumSourceHonestySchema,
  instructionalTargetResponseSchema,
  learnerHistoryForGenerationSchema,
  teacherMaterialResponseSchema,
} from "./schema.js";

const excerpt = (text: string, over: Partial<TeacherMaterialExcerpt> = {}): TeacherMaterialExcerpt => ({
  kind: "worked_example",
  text,
  anchor: { documentId: "doc-1", page: 4, section: "Worked example 2" },
  unitId: "unit-1",
  objectiveId: "obj-1",
  contentHash: "0".repeat(64),
  ...over,
});

describe("teacher material caps", () => {
  it("sanitizes control characters and blank-line runs", () => {
    expect(sanitizeTeacherMaterialText("a\u0000b\r\n\n\n\nc \t\n")).toBe("ab\n\nc");
  });

  it("truncates each excerpt and recomputes its hash over the sent text", () => {
    const [capped] = capTeacherMaterial([excerpt("x".repeat(TEACHER_MATERIAL_MAX_EXCERPT_CHARS + 50))]);
    expect(capped.text.length).toBe(TEACHER_MATERIAL_MAX_EXCERPT_CHARS);
    expect(capped.contentHash).toBe(teacherMaterialContentHash(capped.text));
  });

  it("keeps at most the excerpt count and the total character cap, in order", () => {
    const many = Array.from({ length: 10 }, (_, i) => excerpt(`${i}`.repeat(900)));
    const capped = capTeacherMaterial(many);
    expect(capped.length).toBeLessThanOrEqual(TEACHER_MATERIAL_MAX_EXCERPTS);
    expect(capped.reduce((n, e) => n + e.text.length, 0)).toBeLessThanOrEqual(TEACHER_MATERIAL_MAX_TOTAL_CHARS);
    expect(capped.map((e) => e.text[0])).toEqual(["0", "1", "2", "3"]);
  });

  it("drops empty excerpts and unknown kinds", () => {
    expect(capTeacherMaterial([excerpt("  \n "), excerpt("ok", { kind: "essay" as never })])).toEqual([]);
  });

  it("renders the snake_case wire with a readable anchor and no ids", () => {
    const [wire] = teacherMaterialWire([excerpt("Count the jumps on the number line.")]);
    expect(wire).toEqual({ kind: "worked_example", text: "Count the jumps on the number line.", anchor_label: "p. 4, Worked example 2" });
    expect(teacherMaterialAnchorLabel({ documentId: "doc-1", page: null, section: null })).toBe("");
  });

  it("binds the cache key to kind and content, and is null without material", () => {
    expect(teacherMaterialKeyPart([])).toBeNull();
    expect(teacherMaterialKeyPart(null)).toBeNull();
    const a = teacherMaterialKeyPart([excerpt("one")]);
    const b = teacherMaterialKeyPart([excerpt("two")]);
    const c = teacherMaterialKeyPart([excerpt("one", { anchor: { documentId: "doc-9", page: 1, section: null } })]);
    expect(a).toMatch(/^sha256:[0-9a-f]{64}$/);
    expect(a).not.toBe(b);
    expect(a).toBe(c);
  });

  it("validates a response at the boundary", () => {
    const ok = teacherMaterialResponseSchema.safeParse({
      unitId: "unit-1",
      objectiveId: null,
      excerpts: capTeacherMaterial([excerpt("Example")]),
      sourceVersionId: "ver-1",
      degradedReason: null,
    });
    expect(ok.success).toBe(true);
    const extraKey = teacherMaterialResponseSchema.safeParse({
      unitId: "unit-1",
      objectiveId: null,
      excerpts: [],
      sourceVersionId: null,
      degradedReason: "no_anchors",
      learnerName: "x",
    });
    expect(extraKey.success).toBe(false);
  });
});

describe("learner history", () => {
  it("bands mastery coarsely", () => {
    expect(masteryBandOf(null)).toBeNull();
    expect(masteryBandOf(0.2)).toBe("low");
    expect(masteryBandOf(0.55)).toBe("mid");
    expect(masteryBandOf(0.9)).toBe("high");
  });

  it("normalizes unknown trends to stable", () => {
    expect(normalizeMasteryTrend("DECLINING")).toBe("declining");
    expect(normalizeMasteryTrend("rising")).toBe("rising");
    expect(normalizeMasteryTrend("volatile")).toBe("stable");
    expect(normalizeMasteryTrend("sideways")).toBe("stable");
    expect(normalizeMasteryTrend(undefined)).toBe("stable");
  });

  it("keeps at most two valid, distinct misconception codes and never free text", () => {
    expect(capMisconceptionCodes(["misc.math.frac.add-denominators", "My answer was 7", "misc.math.frac.add-denominators", "utterance_mismatch", "third_code"]))
      .toEqual(["misc.math.frac.add-denominators", "utterance_mismatch"]);
    expect(learnerHistoryForGenerationSchema.safeParse({ masteryBand: "low", masteryTrend: "stable", recentMisconceptions: ["Free text"] }).success).toBe(false);
  });
});

describe("curriculum honesty", () => {
  it("allows an aligned claim only for a real, aligned source", () => {
    const aligned = { state: "aligned" as const, fallbackUsed: false, standardsStandIn: null, unverifiedStandards: [] };
    expect(curriculumHonestyAllowsAlignedClaim(aligned)).toBe(true);
    expect(curriculumHonestyAllowsAlignedClaim({ ...aligned, state: "label_only", fallbackUsed: true })).toBe(false);
    expect(curriculumHonestyAllowsAlignedClaim({ ...aligned, standardsStandIn: { framework: "ccss", reason: "proxy_pack" } })).toBe(false);
    expect(curriculumHonestyAllowsAlignedClaim(null)).toBe(false);
    expect(curriculumSourceHonestySchema.safeParse(aligned).success).toBe(true);
  });
});

describe("objective coverage learning", () => {
  it("needs two graded attempts and 70% independent correct to be secure", () => {
    expect(objectiveLearningOf(1, 1).learningStatus).toBe("insufficient_evidence");
    expect(objectiveLearningOf(4, 2).learningStatus).toBe("developing");
    expect(objectiveLearningOf(10, 7).learningStatus).toBe("secure");
    expect(objectiveLearningOf(3, 9)).toEqual({ gradedAttempts: 3, independentCorrect: 3, learningStatus: "secure" });
  });
});

describe("instructional target response", () => {
  it("rejects unknown keys and malformed pacing weeks", () => {
    const base = {
      learnerId: "l-1",
      subject: "math",
      source: "teacher_uploaded_plan",
      steers: true,
      objectiveId: "obj-1",
      objectiveText: "Place fractions on a number line",
      unitId: "unit-1",
      unitTitle: "Fractions on a number line",
      skillIds: ["math.frac.numberline"],
      binding: "bound",
      classClaimAllowed: true,
      pacingWeekStart: "2026-12-07",
      degradedReason: null,
    };
    expect(instructionalTargetResponseSchema.safeParse(base).success).toBe(true);
    expect(instructionalTargetResponseSchema.safeParse({ ...base, pacingWeekStart: "next week" }).success).toBe(false);
    expect(instructionalTargetResponseSchema.safeParse({ ...base, gradeBand: "3" }).success).toBe(false);
  });
});
