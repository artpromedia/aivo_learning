import { describe, expect, it } from "vitest";
import {
  ALL_SCRATCH_PAD_MODES,
  ALL_SCRATCH_PAD_TEMPLATES,
  ALL_TUTOR_KEYS,
  SCRATCH_PAD_MODES,
  SCRATCH_PAD_TEMPLATES,
  TUTOR_COVERAGE_MATRIX,
  getModeDefinition,
  gradeBandToAgeTier,
  modeAvailableForAgeTier,
  modesForSubject,
  modesForTutor,
  useCasesForTutor,
  validateModeRegistry,
  validateTemplateRegistry,
} from "../index.js";
import { validateActivityRequest } from "../activity-request.js";

describe("mode registry", () => {
  it("defines all 19 required modes", () => {
    expect(ALL_SCRATCH_PAD_MODES).toHaveLength(19);
    for (const mode of [
      "free_draw",
      "number_writing",
      "letter_writing",
      "word_writing",
      "sentence_writing",
      "paragraph_writing",
      "essay_planning",
      "math_scratch",
      "math_grid",
      "geometry",
      "graphing",
      "science_diagram",
      "labeling",
      "timeline",
      "map_annotation",
      "music_notation",
      "coding_pseudocode",
      "life_skills_sequence",
      "reflection_journal",
    ]) {
      expect(SCRATCH_PAD_MODES[mode as keyof typeof SCRATCH_PAD_MODES]).toBeDefined();
    }
  });

  it("passes structural validation (alternatives, templates, tutor coverage)", () => {
    expect(validateModeRegistry()).toEqual([]);
  });

  it("gives every mode at least one non-canvas accessibility alternative", () => {
    for (const def of Object.values(SCRATCH_PAD_MODES)) {
      expect(def.accessibilityAlternatives.length).toBeGreaterThan(0);
    }
  });

  it("covers every one of the 14 tutors with at least 3 modes", () => {
    expect(ALL_TUTOR_KEYS).toHaveLength(14);
    for (const tutor of ALL_TUTOR_KEYS) {
      expect(modesForTutor(tutor).length, `tutor ${tutor}`).toBeGreaterThanOrEqual(3);
    }
  });

  it("is not math-only: every subject has modes", () => {
    for (const subject of [
      "math",
      "ela",
      "science",
      "social_studies",
      "coding",
      "speech",
      "sel",
      "geography",
      "music",
      "pe_health",
      "world_languages",
      "stem",
      "life_skills",
      "creative_arts",
    ] as const) {
      expect(modesForSubject(subject).length, `subject ${subject}`).toBeGreaterThan(0);
    }
  });

  it("gates handwriting practice modes by age tier", () => {
    const numberWriting = getModeDefinition("number_writing");
    expect(modeAvailableForAgeTier(numberWriting, "K_2")).toBe(true);
    expect(modeAvailableForAgeTier(numberWriting, "9_12")).toBe(false);
    const essay = getModeDefinition("essay_planning");
    expect(modeAvailableForAgeTier(essay, "K_2")).toBe(false);
    expect(modeAvailableForAgeTier(essay, "9_12")).toBe(true);
  });

  it("maps grade bands to age tiers", () => {
    expect(gradeBandToAgeTier("K")).toBe("K_2");
    expect(gradeBandToAgeTier("4")).toBe("3_5");
    expect(gradeBandToAgeTier("7")).toBe("6_8");
    expect(gradeBandToAgeTier("11")).toBe("9_12");
    expect(gradeBandToAgeTier(undefined)).toBe("3_5");
  });
});

describe("template registry", () => {
  it("defines all 20 required templates", () => {
    expect(ALL_SCRATCH_PAD_TEMPLATES).toHaveLength(20);
  });

  it("passes structural validation", () => {
    expect(validateTemplateRegistry()).toEqual([]);
  });

  it("every mode default template exists in the template registry", () => {
    for (const def of Object.values(SCRATCH_PAD_MODES)) {
      expect(
        SCRATCH_PAD_TEMPLATES[def.canvasTemplate],
        `${def.mode} -> ${def.canvasTemplate}`,
      ).toBeDefined();
      for (const t of def.allowedTemplates) {
        expect(SCRATCH_PAD_TEMPLATES[t], `${def.mode} allows ${t}`).toBeDefined();
      }
    }
  });
});

describe("tutor coverage matrix", () => {
  it("gives every tutor at least three use cases", () => {
    for (const tutor of ALL_TUTOR_KEYS) {
      expect(useCasesForTutor(tutor).length, `tutor ${tutor}`).toBeGreaterThanOrEqual(3);
    }
  });

  it("every use case validates against the registries as an activity request", () => {
    for (const useCase of TUTOR_COVERAGE_MATRIX) {
      const result = validateActivityRequest({
        tutorKey: useCase.tutorKey,
        subjectId: useCase.subjectId,
        learnerId: "learner-1",
        lessonId: "lesson-1",
        mode: useCase.mode,
        template: useCase.template,
        prompt: useCase.learningObjective,
        expectedEvidence: useCase.expectedEvidence,
        recognitionPolicy: SCRATCH_PAD_MODES[useCase.mode].defaultRecognitionPolicy,
        supportLevel: "moderate",
      });
      expect(result.issues, useCase.id).toEqual([]);
    }
  });

  it("has unique use case ids", () => {
    const ids = TUTOR_COVERAGE_MATRIX.map((u) => u.id);
    expect(new Set(ids).size).toBe(ids.length);
  });
});
