import { describe, expect, it } from "vitest";
import {
  ALL_16_SUBJECT_CHECK_ROUTING,
  CANONICAL_16_SUBJECTS,
  composeLesson,
  deriveAdaptationProfile,
  getAllTemplates,
  HOMEWORK_TEMPLATE,
  projectLessonForClient,
  STUDIO_TOOL_KINDS,
  validateRenderableLesson,
  type Lesson,
} from "../src/index.js";

describe("LJ WS6: unified renderable lesson contract, 16-subject check routing, and Studio tools", () => {
  it("publishes all 4 missing non-core Studio tool kinds (SUB-06) and all 16 subject routes", () => {
    for (const requiredTool of ["speech", "listening", "movement", "performance"] as const) {
      expect(STUDIO_TOOL_KINDS).toContain(requiredTool);
    }
    expect(CANONICAL_16_SUBJECTS.length).toBe(16);
    for (const subj of CANONICAL_16_SUBJECTS) {
      expect(ALL_16_SUBJECT_CHECK_ROUTING[subj]).toBeDefined();
      expect(ALL_16_SUBJECT_CHECK_ROUTING[subj].studioTools.length).toBeGreaterThan(0);
    }
  });

  it("every served template passes validateRenderableLesson with zero missing scoring contracts (SUB-04)", () => {
    for (const template of [...getAllTemplates(), HOMEWORK_TEMPLATE]) {
      const tutorSlug = template.tutorSlug === "homework" ? "nova" : template.tutorSlug;
      const adaptation = deriveAdaptationProfile({ learnerId: "l1", tutorSlug });
      const mode = template.tutorSlug === "homework" || template.id.startsWith("homework") ? "homework" : "lesson";
      const composed = composeLesson({ template, adaptation, mode });
      const check = validateRenderableLesson(composed.lesson);
      expect(check.ok, `${template.id}: ${JSON.stringify(check.errors)}`).toBe(true);
    }
  });

  it("rejects any scored step that lacks subjectCheck, rubricReview, closed-form key, or unscoredReason", () => {
    const defective: Lesson = {
      title: "Unchecked open write",
      objective: "Test scoring contract rejection",
      why: "No silent accepted fallback.",
      already: [],
      byEnd: "Done",
      skillCode: "W.7.1",
      steps: [
        { id: "s1", stage: "ready", kind: "welcome", prompt: "Hi", hints: [] },
        { id: "s2", stage: "learn", kind: "teach", prompt: "Model", hints: [] },
        { id: "s3", stage: "practice", kind: "ink", prompt: "Write a paragraph", hints: [] },
        { id: "s4", stage: "reflect", kind: "reflect", prompt: "Done", hints: [] },
      ],
      nextUp: "Next",
      homeworkTie: null,
    };
    const res = validateRenderableLesson(defective);
    expect(res.ok).toBe(false);
    expect(res.errors[0]?.code).toBe("missing_subject_check_or_unscored_reason");
  });

  it("strips server-held rubricReview when projecting a lesson to the client wire", () => {
    const lessonWithRubric: Lesson = {
      title: "Rubric lesson",
      objective: "Draft a claim",
      why: "Rubrics stay server-held.",
      already: [],
      byEnd: "Done",
      skillCode: "W.7.1a",
      steps: [
        { id: "s1", stage: "ready", kind: "welcome", prompt: "Hi", hints: [] },
        { id: "s2", stage: "learn", kind: "teach", prompt: "Model", hints: [] },
        {
          id: "s3",
          stage: "practice",
          kind: "ink",
          prompt: "Draft a debatable claim.",
          hints: [],
          rubricReview: {
            subject: "writing",
            rubricCriteria: ["States a debatable stance"],
            requiresModelReview: true,
            modelReviewMode: "model_review",
          },
        },
        { id: "s4", stage: "reflect", kind: "reflect", prompt: "Done", hints: [] },
      ],
      nextUp: "Next",
      homeworkTie: null,
    };
    expect(validateRenderableLesson(lessonWithRubric).ok).toBe(true);
    const client = projectLessonForClient(lessonWithRubric, { reducedChoices: false });
    expect("rubricReview" in (client.steps[2] as Record<string, unknown>)).toBe(false);
  });
});
