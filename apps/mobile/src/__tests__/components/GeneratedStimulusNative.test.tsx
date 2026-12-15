/**
 * D11-R11 G1: Generated `find-the-evidence` (passage) and `read-the-results`
 * (bars chart) steps must show their passage or chart on mobile, and native
 * `StudioWorkSurface` must render `studio.stimulus` unless the host renders a
 * richer `StepVisualView`.
 */
import * as React from "react";
import { render } from "@testing-library/react-native";
import {
  STUDIO_TASK_CONTRACT,
  type ClientStep,
  type StudioTaskV1,
} from "@aivo/lesson-shell/client";
import { StudioWorkSurface } from "@aivo/studio-slices/native";
import { emptyWork, type WorkspaceStudio } from "@aivo/studio-slices/core";
import { SwitchScanProvider } from "../../components/SwitchScan";
import { StepActivity, type StepActivityProps } from "../../components/lessonShell";
import { tutor } from "./band-native-test-utils";

jest.mock("@mobile/i18n", () => ({
  useTranslations: () => (key: string, values?: Record<string, unknown>) =>
    values?.label ? `${values.label}` : key,
}));

jest.mock("@mobile/learnerProfile", () => ({
  useLearnerProfile: () => ({ scanning: false, audioFirst: false, scanDelayMs: 60_000 }),
}));

function generatedStep(overrides: Partial<ClientStep> & { studioTask: StudioTaskV1 }): ClientStep {
  return {
    id: overrides.id ?? "step-g1",
    stage: "practice",
    kind: "mcq",
    prompt: overrides.studioTask.prompt,
    objectiveRole: "target",
    activity: {
      accessibleEquivalent: { form: "same_controls", modes: ["tap"], preferredMode: null, prompt: null },
      starter: { contractVersion: "learner-work/v1", parts: [] },
      responseBinding: {
        surfaceId: `${overrides.id ?? "step-g1"}:work`,
        carrier: "mcq",
        partKinds: ["selection"],
        modes: ["tap"],
        preferredMode: "tap",
        scoring: "keyed",
        skip: false,
      },
      template: { id: "find-the-evidence", version: 1 },
    },
    ...overrides,
  } as ClientStep;
}

function mountStep(step: ClientStep) {
  const props: StepActivityProps = {
    step,
    lesson: {
      id: "lesson-g1",
      title: "Evidence & Results",
      subject: "Science",
      tutor: "spark",
      goal: "Read the evidence",
      steps: [step],
    } as never,
    tutor,
    phase: "working",
    awaitingNext: false,
    onAnswer: jest.fn(async () => null),
    onExit: jest.fn(),
    generatedTask: {
      planVersion: 1,
      revision: 0,
      saveDraft: jest.fn(async () => ({ kind: "saved" as const, revision: 1 })),
    },
  };
  return render(
    <SwitchScanProvider>
      <StepActivity {...props} />
    </SwitchScanProvider>,
  );
}

describe("D11-R11 G1: mobile generated find-the-evidence and read-the-results stimulus", () => {
  it("renders the passage for a generated find-the-evidence step", () => {
    const sentences = [
      "The marsh reed absorbs rainwater along the riverbank.",
      "Its roots hold wet soil in place during heavy storms.",
      "Biologists measured less erosion where reeds grew thickest.",
    ];
    const step = generatedStep({
      id: "step-find-evidence",
      visual: { type: "passage", sentences },
      studioTask: {
        contract: STUDIO_TASK_CONTRACT,
        taskId: "find-the-evidence-1",
        version: 1,
        subject: "reading",
        gradeLabel: "6-8",
        title: "Find the evidence",
        goal: "Cite the sentence supporting the claim",
        stimulus: sentences,
        action: "mark",
        prompt: "Which sentence best supports the claim that reeds prevent erosion?",
        options: [
          { id: "option:0", label: "Sentence 1" },
          { id: "option:1", label: "Sentence 2" },
          { id: "option:2", label: "Sentence 3" },
        ],
        feedbackCue: "Check the passage.",
        evidence: "review",
      },
    });

    const tree = mountStep(step);
    expect(tree.getByTestId("generated-step-stimulus")).toBeTruthy();
    expect(tree.getByText(/The marsh reed absorbs rainwater/)).toBeTruthy();
    expect(tree.getByText(/Biologists measured less erosion/)).toBeTruthy();
  });

  it("renders the bars chart for a generated read-the-results step", () => {
    const bars = [
      { label: "Sunny soil (4 cm)", fill: 4, den: 6, color: "#6331C8" },
      { label: "Shaded soil (2 cm)", fill: 2, den: 6, color: "#076748" },
    ];
    const step = generatedStep({
      id: "step-read-results",
      visual: { type: "bars", bars },
      studioTask: {
        contract: STUDIO_TASK_CONTRACT,
        taskId: "read-the-results-1",
        version: 1,
        subject: "science",
        gradeLabel: "6-8",
        title: "Read the results",
        goal: "Compare measured plant height",
        stimulus: bars.map((b) => b.label),
        action: "mark",
        prompt: "Which condition produced taller sprouts?",
        options: [
          { id: "option:0", label: "Sunny soil" },
          { id: "option:1", label: "Shaded soil" },
        ],
        feedbackCue: "Compare the two bars.",
        evidence: "review",
      },
    });

    const tree = mountStep(step);
    expect(tree.getByTestId("generated-step-stimulus")).toBeTruthy();
    expect(tree.getByText("Sunny soil (4 cm)")).toBeTruthy();
    expect(tree.getByText("Shaded soil (2 cm)")).toBeTruthy();
  });

  it("renders studio.stimulus directly in native StudioWorkSurface when no host visual is supplied", () => {
    const studio: WorkspaceStudio = {
      id: "stimulus-only-1",
      version: "1",
      subject: "science",
      slug: "mark",
      skill: "read-results",
      title: "Read the table",
      goal: "Interpret trial results",
      stimulus: ["Trial A: 12 seconds", "Trial B: 8 seconds"],
      tool: "mark",
      label: "Which trial finished faster?",
      options: [
        { id: "a", label: "Trial A" },
        { id: "b", label: "Trial B" },
      ],
      hint: "",
      feedback: "",
      transfer: "",
      access: "",
    };

    const tree = render(
      <StudioWorkSurface studio={studio} work={emptyWork()} onChange={jest.fn()} />,
    );
    expect(tree.getByTestId("studio-stimulus")).toBeTruthy();
    expect(tree.getByText("Trial A: 12 seconds")).toBeTruthy();
    expect(tree.getByText("Trial B: 8 seconds")).toBeTruthy();
  });
});
