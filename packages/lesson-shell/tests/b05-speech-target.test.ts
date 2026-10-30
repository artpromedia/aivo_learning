/**
 * B05 (frontend audit F09) — the speak-step `speechTarget` field:
 *
 *   - every Lingua speak step declares its target language (the modelled
 *     utterance is Spanish, not the UI locale);
 *   - the field SURVIVES composition (zod would silently strip an
 *     undeclared key — the original defect) and the client projection, so
 *     the client can call TTS with speechTarget.lang.
 */
import { describe, expect, it } from "vitest";
import { composeLesson } from "../src/compose.js";
import { projectLessonForClient } from "../src/answer-key.js";
import { deriveAdaptationProfile } from "../src/adaptation.js";
import { getTemplatesForTutor } from "../src/templates/index.js";

const adaptation = deriveAdaptationProfile({
  learnerTenantId: "t",
  tutorSlug: "lingua",
  brain: null as never,
  baseline: null,
  gradeLevel: "3",
});

describe("B05 speechTarget", () => {
  it("every Lingua speak step declares speechTarget.lang", () => {
    const templates = getTemplatesForTutor("lingua");
    const speakSteps = templates.flatMap((t) => t.lesson.steps.filter((s) => s.kind === "speak"));
    expect(speakSteps.length).toBeGreaterThan(0);
    for (const step of speakSteps) {
      expect(step.speechTarget?.lang, `step ${step.id} carries its target language`).toBeTruthy();
      expect(step.speechTarget!.lang).toMatch(/^[a-z]{2,3}(-[A-Za-z0-9]{2,8})*$/i);
    }
  });

  it("speechTarget survives composition and the client projection", () => {
    const withSpeak = getTemplatesForTutor("lingua").find((t) =>
      t.lesson.steps.some((s) => s.kind === "speak" && s.speechTarget),
    )!;
    const composed = composeLesson({
      template: withSpeak,
      adaptation,
      mode: "lesson",
      learnerRationale: "test",
    });
    const composedSpeak = composed.lesson.steps.filter((s) => s.kind === "speak");
    expect(composedSpeak.length).toBeGreaterThan(0);
    for (const step of composedSpeak) {
      expect(step.speechTarget?.lang, `composed step ${step.id} kept speechTarget`).toBe("es-ES");
    }
    const projected = projectLessonForClient(composed.lesson, {});
    const projectedSpeak = projected.steps.filter((s) => s.kind === "speak");
    for (const step of projectedSpeak) {
      expect(
        (step as { speechTarget?: { lang: string } }).speechTarget?.lang,
        `projected step ${step.id} kept speechTarget on the wire`,
      ).toBe("es-ES");
    }
  });
});
