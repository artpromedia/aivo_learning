import * as React from "react";
import { fireEvent, render } from "@testing-library/react-native";
import {
  DEFAULT_LESSON_ENVELOPE_RENDER_PROFILE,
  LESSON_ENVELOPE_CONTRACT,
  type LessonEnvelope,
} from "@aivo/lesson-studio/client";
import {
  buildDeterministicGameTemplate,
  buildDeterministicStoryTemplate,
  projectLessonForClient,
} from "@aivo/lesson-shell";
import { LearningStudioHost } from "../../components/studio/LearningStudioHost";
import { StepActivity, type StepActivityProps } from "../../components/lessonShell";
import { tutor } from "./band-native-test-utils";

function makeParityEnvelope(overrides: Partial<LessonEnvelope> = {}): LessonEnvelope {
  return {
    contract: LESSON_ENVELOPE_CONTRACT,
    envelopeId: "env-ls1-parity-001",
    pipeline: "lesson_studio",
    theme: "standard",
    objective: {
      skillCode: "MATH.4.NF.A.2",
      title: "Compare Fractions in Soccer Context",
      targetGrade: "7",
    },
    deliveryLevel: "4",
    bridgeSkills: [],
    steps: [
      { id: "s1", stage: "ready", kind: "welcome", prompt: "Welcome to halftime fractions." },
      {
        id: "s2",
        stage: "learn",
        kind: "story",
        prompt: "Read Chapter 1.",
        metadata: {
          tool: "story",
          storyBeat: {
            episodeTitle: "Chapter 1: Halftime Oranges",
            narrator: "Sage",
            paragraphs: ["Maya shared 2/3 of her tray and Leo shared 2/4."],
          },
        },
      },
      {
        id: "s3",
        stage: "guided",
        kind: "mark",
        prompt: "Which share is larger?",
        choices: [
          { id: "c1", label: "2/3" },
          { id: "c2", label: "2/4" },
          { id: "c3", label: "Equal" },
        ],
        metadata: { tool: "mark" },
      },
      {
        id: "s4",
        stage: "practice",
        kind: "order",
        prompt: "Order from smallest to largest.",
        metadata: { tool: "order", tiles: ["3/4", "1/2", "1/4"] },
      },
      {
        id: "s5",
        stage: "practice",
        kind: "model",
        prompt: "Build 3 thirds using the counter.",
        metadata: { tool: "model", counters: ["Thirds"] },
      },
      {
        id: "s6",
        stage: "practice",
        kind: "board",
        prompt: "Place a marker on the 6x4 board.",
        metadata: { tool: "board", pieces: ["Cone"] },
      },
      {
        id: "s7",
        stage: "practice",
        kind: "compose",
        prompt: "Explain why 2/3 is larger than 2/4.",
        metadata: { tool: "compose", fields: ["Explanation"] },
      },
      {
        id: "s8",
        stage: "practice",
        kind: "sketch",
        prompt: "Sketch the two fruit trays.",
        metadata: { tool: "sketch", tokens: ["2/3", "2/4"] },
      },
      {
        id: "s9",
        stage: "practice",
        kind: "observe",
        prompt: "Demonstrate folding a strip into thirds.",
        metadata: { tool: "observe", actions: ["Folded into 3 equal parts"] },
      },
      {
        id: "s10",
        stage: "practice",
        kind: "instruments",
        prompt: "Record the liquid level.",
        metadata: { tool: "instruments", instrumentRef: "Graduated Cylinder" },
      },
      {
        id: "s11",
        stage: "show",
        kind: "game",
        prompt: "Clear the Fraction Relay round.",
        choices: [
          { id: "g1", label: "2/4 = 1/2" },
          { id: "g2", label: "2/3 = 1/2" },
        ],
        metadata: {
          tool: "game",
          gameRound: {
            roundNumber: 1,
            totalRounds: 2,
            mechanic: "match_pair",
            goalLabel: "Match equivalent fraction",
            rules: ["Pick the equivalent pair; no countdown timer."],
          },
        },
      },
    ],
    media: [],
    accommodationsApplied: [{ token: "READ_ALOUD", verified: true, propertyChecked: "readAloudAuto" }],
    renderProfile: {
      ...DEFAULT_LESSON_ENVELOPE_RENDER_PROFILE,
      readAloudAuto: true,
      extraWaitTime: true,
    },
    learnerContextDigest: "sha256:ls1-parity-fixture",
    gateReceipts: {
      runnerVersion: "ws5-test/1",
      evaluatedAt: "2026-11-27T00:00:00.000Z",
      allPassed: true,
      checks: [{ gateId: "safety", status: "passed", note: "ok" }],
      reviewVerdict: {
        verdictId: "v-ls1-1",
        reviewerModelId: "reviewer-v1",
        reviewerModelFamily: "anthropic",
        generatorModelFamily: "qwen",
        passed: true,
      },
    },
    ...overrides,
  };
}

describe("Mobile LearningStudioHost (LS1.1 & LS1.6 real RNTL parity tests)", () => {
  it("fails closed when gateReceipts are missing and never renders steps", () => {
    const onRefused = jest.fn();
    const { gateReceipts: _omitted, ...unverified } = makeParityEnvelope();
    const { getByTestId, queryByTestId } = render(
      <LearningStudioHost envelope={unverified} onRefused={onRefused} />,
    );

    expect(getByTestId("studio-envelope-refused")).toBeTruthy();
    expect(queryByTestId("studio-envelope-host")).toBeNull();
    expect(onRefused).toHaveBeenCalledWith("missing_gate_receipts", expect.any(String));
  });

  it("enforces disabled Next Step until submit, locked future step pills, and walks every tool 1:1 with web", () => {
    const onStepSubmit = jest.fn();
    const onComplete = jest.fn();
    const { getByTestId } = render(
      <LearningStudioHost
        envelope={makeParityEnvelope()}
        onStepSubmit={onStepSubmit}
        onComplete={onComplete}
      />,
    );

    // Future uncompleted pill is locked and pressing it does not jump ahead.
    const futurePill = getByTestId("studio-step-pill-s11");
    expect(futurePill.props.accessibilityState?.disabled).toBe(true);
    fireEvent.press(futurePill);
    expect(getByTestId("studio-step-s1")).toBeTruthy();

    // Next Step is disabled before submitting s1.
    expect(getByTestId("studio-next-step-button").props.accessibilityState?.disabled).toBe(true);
    fireEvent.press(getByTestId("studio-submit-step-button"));
    expect(getByTestId("studio-next-step-button").props.accessibilityState?.disabled).toBe(false);
    fireEvent.press(getByTestId("studio-next-step-button"));

    // s2: story
    expect(getByTestId("studio-workspace-story")).toBeTruthy();
    fireEvent.changeText(getByTestId("studio-story-retell-input"), "Maya shared two thirds.");
    fireEvent.press(getByTestId("studio-submit-step-button"));
    fireEvent.press(getByTestId("studio-next-step-button"));

    // s3: mark
    expect(getByTestId("studio-workspace-mark")).toBeTruthy();
    fireEvent.press(getByTestId("studio-choice-c1"));
    fireEvent.press(getByTestId("studio-submit-step-button"));
    fireEvent.press(getByTestId("studio-next-step-button"));

    // s4: order
    expect(getByTestId("studio-workspace-order")).toBeTruthy();
    fireEvent.press(getByTestId("studio-order-down-0"));
    fireEvent.press(getByTestId("studio-submit-step-button"));
    fireEvent.press(getByTestId("studio-next-step-button"));

    // s5: model
    expect(getByTestId("studio-workspace-model")).toBeTruthy();
    fireEvent.press(getByTestId("studio-model-inc-Thirds"));
    fireEvent.press(getByTestId("studio-submit-step-button"));
    fireEvent.press(getByTestId("studio-next-step-button"));

    // s6: board
    expect(getByTestId("studio-workspace-board")).toBeTruthy();
    fireEvent.press(getByTestId("studio-board-cell-r1c1"));
    fireEvent.press(getByTestId("studio-submit-step-button"));
    fireEvent.press(getByTestId("studio-next-step-button"));

    // s7: compose
    expect(getByTestId("studio-workspace-compose")).toBeTruthy();
    fireEvent.changeText(getByTestId("studio-compose-input-0"), "Thirds are larger pieces.");
    fireEvent.press(getByTestId("studio-submit-step-button"));
    fireEvent.press(getByTestId("studio-next-step-button"));

    // s8: sketch
    expect(getByTestId("studio-workspace-sketch")).toBeTruthy();
    fireEvent.press(getByTestId("studio-sketch-token-2/3"));
    fireEvent.press(getByTestId("studio-submit-step-button"));
    fireEvent.press(getByTestId("studio-next-step-button"));

    // s9: observe
    expect(getByTestId("studio-workspace-observe")).toBeTruthy();
    fireEvent.press(getByTestId("studio-observe-check-0"));
    fireEvent.press(getByTestId("studio-submit-step-button"));
    fireEvent.press(getByTestId("studio-next-step-button"));

    // s10: instruments
    expect(getByTestId("studio-workspace-instruments")).toBeTruthy();
    fireEvent.changeText(getByTestId("studio-instrument-input"), "45 mL");
    fireEvent.press(getByTestId("studio-submit-step-button"));
    fireEvent.press(getByTestId("studio-next-step-button"));

    // s11: game
    expect(getByTestId("studio-workspace-game")).toBeTruthy();
    fireEvent.press(getByTestId("studio-choice-g1"));
    fireEvent.press(getByTestId("studio-submit-step-button"));
    fireEvent.press(getByTestId("studio-next-step-button"));

    expect(onStepSubmit).toHaveBeenCalledTimes(11);
    expect(onComplete).toHaveBeenCalledTimes(1);
  });

  it("allows skip only when allowSkip is enabled and a reason is recorded", () => {
    const onSkipStep = jest.fn();
    const { getByTestId } = render(
      <LearningStudioHost envelope={makeParityEnvelope()} allowSkip onSkipStep={onSkipStep} />,
    );

    expect(getByTestId("studio-next-step-button").props.accessibilityState?.disabled).toBe(true);
    fireEvent.press(getByTestId("studio-skip-step-button"));
    fireEvent.changeText(getByTestId("studio-skip-reason-input"), "Reviewed with teacher");
    fireEvent.press(getByTestId("studio-confirm-skip-button"));

    expect(onSkipStep).toHaveBeenCalledWith("s1", "Reviewed with teacher");
    expect(getByTestId("studio-next-step-button").props.accessibilityState?.disabled).toBe(false);
  });
});

describe("Mobile StepActivity story & game renderers (LS1.3)", () => {
  it("renders StoryStepPanelNative for story steps instead of UnknownActivityCard", () => {
    const lesson = projectLessonForClient(buildDeterministicStoryTemplate().lesson);
    const storyStep = lesson.steps.find((s) => s.kind === "story")!;
    const onAnswer = jest.fn(async () => null);
    const props = {
      step: storyStep,
      lesson,
      renderProfile: null,
      tutor,
      phase: "practice",
      awaitingNext: false,
      onAnswer,
      onNext: jest.fn(),
      onExit: jest.fn(),
      onVoiceUnsupported: jest.fn(),
      onStuck: jest.fn(),
      online: true,
    } as unknown as StepActivityProps;

    const { getByTestId } = render(<StepActivity {...props} />);
    expect(getByTestId("lesson-story-panel")).toBeTruthy();
    fireEvent.changeText(getByTestId("story-retell-input"), "Maya shared two thirds.");
    fireEvent.press(getByTestId("story-retell-submit"));
    expect(onAnswer).toHaveBeenCalledTimes(1);
    expect(onAnswer.mock.calls[0]?.[0]).toEqual(
      expect.objectContaining({ acknowledged: true, storyRetell: "Maya shared two thirds." }),
    );
    expect(onAnswer.mock.calls[0]?.[1]).toBe("type");
  });

  it("renders GameStepPanelNative for game steps instead of UnknownActivityCard", () => {
    const lesson = projectLessonForClient(buildDeterministicGameTemplate().lesson);
    const gameStep = lesson.steps.find((s) => s.kind === "game")!;
    const onAnswer = jest.fn(async () => null);
    const props = {
      step: gameStep,
      lesson,
      renderProfile: null,
      tutor,
      phase: "practice",
      awaitingNext: false,
      onAnswer,
      onNext: jest.fn(),
      onExit: jest.fn(),
      onVoiceUnsupported: jest.fn(),
      onStuck: jest.fn(),
      online: true,
    } as unknown as StepActivityProps;

    const { getByTestId } = render(<StepActivity {...props} />);
    expect(getByTestId("lesson-game-panel")).toBeTruthy();
    fireEvent.press(getByTestId("game-move-option-0"));
    fireEvent.press(getByTestId("game-move-submit"));
    expect(onAnswer).toHaveBeenCalledTimes(1);
    expect(onAnswer.mock.calls[0]?.[0]).toEqual(
      expect.objectContaining({
        choiceIndex: 0,
        gameMove: expect.objectContaining({ attemptCount: 1 }),
      }),
    );
    expect(onAnswer.mock.calls[0]?.[1]).toBe("tap");
  });
});
