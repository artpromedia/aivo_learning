import * as React from "react";
import { render, screen } from "@testing-library/react-native";
import {
  DEFAULT_LESSON_ENVELOPE_RENDER_PROFILE,
  LESSON_ENVELOPE_CONTRACT,
  type LessonEnvelope,
} from "@aivo/lesson-studio/client";
import { LocaleProvider } from "@mobile/i18n";
import { LearningStudioHost } from "@mobile/components/studio/LearningStudioHost";

function makeEnvelope(theme: LessonEnvelope["theme"]): LessonEnvelope {
  return {
    contract: LESSON_ENVELOPE_CONTRACT,
    envelopeId: `env-i18n-${theme}`,
    pipeline: "lesson_studio",
    theme,
    objective: {
      skillCode: "MATH.4.NF.A.2",
      title: "Fractions",
      targetGrade: "4",
    },
    deliveryLevel: "4",
    bridgeSkills: [],
    steps: [
      {
        id: "s1",
        stage: "learn",
        kind: "welcome",
        prompt: "Hola",
        media: [
          {
            id: "m1",
            kind: "audio",
            src: "https://cdn.aivolearning.com/audio.mp3",
            transcript: "Escucha",
          },
        ],
      },
      { id: "s2", stage: "practice", kind: "welcome", prompt: "Siguiente" },
    ],
    media: [],
    accommodationsApplied: [],
    renderProfile: DEFAULT_LESSON_ENVELOPE_RENDER_PROFILE,
    learnerContextDigest: "sha256:i18n-fixture",
    gateReceipts: {
      runnerVersion: "test/1",
      evaluatedAt: "2026-12-01T00:00:00.000Z",
      allPassed: true,
      checks: [{ gateId: "safety", status: "passed", note: "ok" }],
      reviewVerdict: {
        verdictId: "v-i18n-1",
        reviewerModelId: "reviewer-v1",
        reviewerModelFamily: "reviewer-family",
        generatorModelFamily: "generator-family",
        passed: true,
      },
    },
  };
}

describe("RT-49: LearningStudioHost uses localized catalog strings", () => {
  it("renders Spanish theme badge, progress label, and media title instead of hardcoded English", () => {
    render(
      <LocaleProvider initialLocale="es">
        <LearningStudioHost envelope={makeEnvelope("standard")} />
      </LocaleProvider>,
    );

    expect(screen.getByTestId("studio-theme-badge")).toHaveTextContent("Estudio de aprendizaje");
    expect(screen.getByTestId("studio-step-progress")).toHaveTextContent("Paso 1 de 2");
    expect(screen.queryByText("Learning Studio")).toBeNull();
    expect(screen.queryByText("Step 1 of 2")).toBeNull();
    expect(screen.queryByText("Lesson audio")).toBeNull();
  });

  it("renders localized kindergarten and homework theme badges and progress", () => {
    const first = render(
      <LocaleProvider initialLocale="es">
        <LearningStudioHost envelope={makeEnvelope("kindergarten")} />
      </LocaleProvider>,
    );
    expect(screen.getByTestId("studio-theme-badge")).not.toHaveTextContent("Kindergarten Studio");
    expect(screen.getByTestId("studio-step-progress")).not.toHaveTextContent("Star 1 of 2");
    first.unmount();

    render(
      <LocaleProvider initialLocale="es">
        <LearningStudioHost envelope={makeEnvelope("homework")} />
      </LocaleProvider>,
    );
    expect(screen.getByTestId("studio-theme-badge")).not.toHaveTextContent("Homework Studio");
    expect(screen.getByTestId("studio-step-progress")).not.toHaveTextContent("Problem Step 1 of 2");
  });
});
