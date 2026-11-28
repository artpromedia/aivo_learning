import { describe, expect, it } from "vitest";
import {
  WORK_MODES,
  WORK_TURN_IN_CONTRACT,
  composeLesson,
  deriveAdaptationProfile,
  getAllTemplates,
  inferDefaultWorkModeForStep,
  validateWorkTurnIn,
} from "../src/index.js";
import * as clientSurface from "../src/client.js";

describe("LJ WS7 workMode and work-turn-in/1 contract", () => {
  it("exports work-mode contract on both root and client-safe surfaces", () => {
    expect(clientSurface.WORK_TURN_IN_CONTRACT).toBe("work-turn-in/1");
    expect(clientSurface.WORK_MODES).toEqual(["none", "scratch", "show_work", "answer_by_ink"]);
    expect(typeof clientSurface.validateWorkTurnIn).toBe("function");
    expect(typeof clientSurface.inferDefaultWorkModeForStep).toBe("function");
  });

  it("attaches an explicit valid workMode to every served step across all templates", () => {
    const templates = getAllTemplates();
    expect(templates.length).toBeGreaterThan(20);

    let showWorkCount = 0;
    let answerByInkCount = 0;
    for (const template of templates) {
      const tutorSlug = template.tutorSlug === "homework" ? "nova" : template.tutorSlug;
      const adaptation = deriveAdaptationProfile({ learnerId: "l1", tutorSlug });
      const mode = template.tutorSlug === "homework" || template.id.startsWith("homework") ? "homework" : "lesson";
      const composed = composeLesson({ template, adaptation, mode });
      for (const step of composed.lesson.steps) {
        expect(WORK_MODES).toContain(step.workMode);
        if (step.workMode === "show_work") showWorkCount += 1;
        if (step.workMode === "answer_by_ink") answerByInkCount += 1;
      }
    }
    expect(showWorkCount).toBeGreaterThan(0);
    expect(answerByInkCount).toBeGreaterThan(0);
  });

  it("infers subject-appropriate workMode and expectedAnswerForm defaults", () => {
    expect(
      inferDefaultWorkModeForStep("nova", {
        stage: "practice",
        kind: "mcq",
        prompt: "Compare the fraction 3/4 and 2/3.",
      }),
    ).toEqual({ workMode: "show_work", expectedAnswerForm: "fraction" });

    expect(
      inferDefaultWorkModeForStep("spark", {
        stage: "guided",
        kind: "guided",
        prompt: "Label the evaporation arrow on the water cycle diagram.",
      }),
    ).toEqual({ workMode: "show_work", expectedAnswerForm: "diagram_labels" });

    expect(
      inferDefaultWorkModeForStep("nova", {
        stage: "practice",
        kind: "ink",
        gradeBand: "K-2",
        prompt: "Trace the number 4.",
      }),
    ).toEqual({ workMode: "answer_by_ink", expectedAnswerForm: "trace" });

    expect(
      inferDefaultWorkModeForStep("nova", {
        stage: "ready",
        kind: "welcome",
        prompt: "Welcome!",
      }),
    ).toEqual({ workMode: "none" });
  });

  it("validates work-turn-in/1 payloads and rejects non-turn-in modes or empty confirmations", () => {
    const valid = validateWorkTurnIn(
      {
        contract: WORK_TURN_IN_CONTRACT,
        workMode: "show_work",
        strokesRef: { kind: "ink", artifactId: "art_123", artifactRevision: 2 },
        confirmedAnswer: { text: "3/4", inputMode: "typed" },
        recognition: { text: "3/4", confidence: 0.92, qualificationId: "hw-ink-eval-v1-abc" },
        supported: false,
      },
      "show_work",
    );
    expect(valid.valid).toBe(true);
    expect(valid.parsed?.confirmedAnswer.text).toBe("3/4");

    const rejectedScratch = validateWorkTurnIn(
      {
        contract: WORK_TURN_IN_CONTRACT,
        workMode: "show_work",
        strokesRef: { kind: "ink", artifactId: "art_123", artifactRevision: 1 },
        confirmedAnswer: { text: "42", inputMode: "number_pad" },
        supported: false,
      },
      "scratch",
    );
    expect(rejectedScratch.valid).toBe(false);
    expect(rejectedScratch.issues[0]?.code).toBe("unsupported_work_mode");

    const rejectedEmpty = validateWorkTurnIn(
      {
        contract: WORK_TURN_IN_CONTRACT,
        workMode: "answer_by_ink",
        strokesRef: { kind: "ink", artifactId: "art_123", artifactRevision: 1 },
        confirmedAnswer: { text: "   ", inputMode: "typed" },
        supported: false,
      },
      "answer_by_ink",
    );
    expect(rejectedEmpty.valid).toBe(false);
  });
});
