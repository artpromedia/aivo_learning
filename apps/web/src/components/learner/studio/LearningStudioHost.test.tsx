// @vitest-environment jsdom
import * as React from "react";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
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
import { LearningStudioHost } from "./LearningStudioHost";
import { StepActivity } from "../lesson-shell/StepActivity";

vi.mock("next-intl", () => ({
  useLocale: () => "en",
  useTranslations: () => (key: string) => key,
}));
vi.mock("../stage/webMediaPort", () => ({
  sharedWebStageAudio: { speak: vi.fn(), stop: vi.fn() },
  speakThroughStageOwner: vi.fn(),
  browserStageClock: { now: () => Date.now() },
  createWebMediaPort: () => ({}),
}));
vi.mock("../lesson-shell/ChoiceGrid", () => ({
  ChoiceGrid: ({ step, onPick }: { step: { choices?: Array<{ t?: string }> }; onPick: (i: number) => void }) => (
    <div data-testid="mock-choice-grid">
      {(step.choices ?? []).map((c, idx) => (
        <button key={idx} type="button" onClick={() => onPick(idx)}>
          {c.t ?? `Choice ${idx}`}
        </button>
      ))}
    </div>
  ),
}));
vi.mock("../stage/band", () => ({
  BandActivity: () => null,
  isWebBandActivityKind: () => false,
}));
vi.mock("../stage/band/science", () => ({
  ScienceActivity: () => null,
}));

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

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

describe("Web LearningStudioHost (LS1.1 & LS1.6 real RTL render tests)", () => {
  it("fails closed on missing or failing gateReceipts and renders zero steps", () => {
    const onRefused = vi.fn();
    const { gateReceipts: _omitted, ...unverified } = makeParityEnvelope();
    render(<LearningStudioHost envelope={unverified} onRefused={onRefused} />);

    expect(screen.getByTestId("studio-envelope-refused")).toBeTruthy();
    expect(screen.queryByTestId("studio-envelope-host")).toBeNull();
    expect(onRefused).toHaveBeenCalledWith("missing_gate_receipts", expect.any(String));
  });

  it("keeps Next Step disabled until submission, locks future step pills, and walks every tool workspace", () => {
    const onStepSubmit = vi.fn();
    const onComplete = vi.fn();
    const envelope = makeParityEnvelope();
    render(<LearningStudioHost envelope={envelope} onStepSubmit={onStepSubmit} onComplete={onComplete} />);

    // Future step pills are disabled and cannot be clicked to skip ahead.
    const futurePill = screen.getByTestId("studio-step-pill-s11") as HTMLButtonElement;
    expect(futurePill.disabled).toBe(true);
    fireEvent.click(futurePill);
    expect(screen.getByTestId("studio-step-s1")).toBeTruthy();

    // Next Step is disabled before submitting s1 (welcome).
    const nextBtn = () => screen.getByTestId("studio-next-step-button") as HTMLButtonElement;
    expect(nextBtn().disabled).toBe(true);
    fireEvent.click(screen.getByTestId("studio-submit-step-button"));
    expect(nextBtn().disabled).toBe(false);
    fireEvent.click(nextBtn());

    // s2: story
    expect(screen.getByTestId("studio-workspace-story")).toBeTruthy();
    expect(nextBtn().disabled).toBe(true);
    fireEvent.change(screen.getByTestId("studio-story-retell-input"), { target: { value: "Maya shared two thirds." } });
    fireEvent.click(screen.getByTestId("studio-submit-step-button"));
    fireEvent.click(nextBtn());

    // s3: mark
    expect(screen.getByTestId("studio-workspace-mark")).toBeTruthy();
    expect(nextBtn().disabled).toBe(true);
    fireEvent.click(screen.getByTestId("studio-choice-c1"));
    fireEvent.click(screen.getByTestId("studio-submit-step-button"));
    fireEvent.click(nextBtn());

    // s4: order
    expect(screen.getByTestId("studio-workspace-order")).toBeTruthy();
    expect(nextBtn().disabled).toBe(true);
    fireEvent.click(screen.getByTestId("studio-order-down-0"));
    fireEvent.click(screen.getByTestId("studio-submit-step-button"));
    fireEvent.click(nextBtn());

    // s5: model
    expect(screen.getByTestId("studio-workspace-model")).toBeTruthy();
    fireEvent.click(screen.getByTestId("studio-model-inc-Thirds"));
    fireEvent.click(screen.getByTestId("studio-submit-step-button"));
    fireEvent.click(nextBtn());

    // s6: board
    expect(screen.getByTestId("studio-workspace-board")).toBeTruthy();
    fireEvent.click(screen.getByTestId("studio-board-cell-r1c1"));
    fireEvent.click(screen.getByTestId("studio-submit-step-button"));
    fireEvent.click(nextBtn());

    // s7: compose
    expect(screen.getByTestId("studio-workspace-compose")).toBeTruthy();
    fireEvent.change(screen.getByTestId("studio-compose-input-0"), { target: { value: "Thirds are larger pieces." } });
    fireEvent.click(screen.getByTestId("studio-submit-step-button"));
    fireEvent.click(nextBtn());

    // s8: sketch
    expect(screen.getByTestId("studio-workspace-sketch")).toBeTruthy();
    fireEvent.click(screen.getByTestId("studio-sketch-token-2/3"));
    fireEvent.click(screen.getByTestId("studio-submit-step-button"));
    fireEvent.click(nextBtn());

    // s9: observe
    expect(screen.getByTestId("studio-workspace-observe")).toBeTruthy();
    fireEvent.click(screen.getByTestId("studio-observe-check-0"));
    fireEvent.click(screen.getByTestId("studio-submit-step-button"));
    fireEvent.click(nextBtn());

    // s10: instruments
    expect(screen.getByTestId("studio-workspace-instruments")).toBeTruthy();
    fireEvent.change(screen.getByTestId("studio-instrument-input"), { target: { value: "45 mL" } });
    fireEvent.click(screen.getByTestId("studio-submit-step-button"));
    fireEvent.click(nextBtn());

    // s11: game (last step)
    expect(screen.getByTestId("studio-workspace-game")).toBeTruthy();
    expect(nextBtn().disabled).toBe(true);
    fireEvent.click(screen.getByTestId("studio-choice-g1"));
    fireEvent.click(screen.getByTestId("studio-submit-step-button"));
    expect(nextBtn().disabled).toBe(false);
    fireEvent.click(nextBtn());

    expect(onStepSubmit).toHaveBeenCalledTimes(11);
    expect(onComplete).toHaveBeenCalledTimes(1);
  });

  it("allows skipping a step only when allowSkip is enabled and a reason is recorded", () => {
    const onSkipStep = vi.fn();
    render(<LearningStudioHost envelope={makeParityEnvelope()} allowSkip onSkipStep={onSkipStep} />);

    const nextBtn = screen.getByTestId("studio-next-step-button") as HTMLButtonElement;
    expect(nextBtn.disabled).toBe(true);

    fireEvent.click(screen.getByTestId("studio-skip-step-button"));
    const confirmBtn = screen.getByTestId("studio-confirm-skip-button") as HTMLButtonElement;
    expect(confirmBtn.disabled).toBe(true);

    fireEvent.change(screen.getByTestId("studio-skip-reason-input"), {
      target: { value: "Already reviewed with teacher" },
    });
    expect(confirmBtn.disabled).toBe(false);
    fireEvent.click(confirmBtn);

    expect(onSkipStep).toHaveBeenCalledWith("s1", "Already reviewed with teacher");
    expect(nextBtn.disabled).toBe(false);
  });
});

describe("Web StepActivity story & game renderers (LS1.3)", () => {
  const tutor = {
    slug: "sage",
    name: "Sage",
    subject: "Math",
    color: "#6D28D9",
    emoji: "🦉",
    tagline: "Let's explore",
  } as unknown as Parameters<typeof StepActivity>[0]["tutor"];

  it("renders a real StoryStepPanel for story steps (never UnknownActivityFallback)", () => {
    const lesson = projectLessonForClient(buildDeterministicStoryTemplate().lesson);
    const storyStep = lesson.steps.find((s) => s.kind === "story")!;
    const onAnswer = vi.fn(async () => null);

    render(
      <StepActivity
        step={storyStep}
        lesson={lesson}
        renderProfile={null}
        tutor={tutor}
        phase="idle"
        awaitingNext={false}
        onAnswer={onAnswer}
        onNext={vi.fn()}
        onExit={vi.fn()}
        onVoiceUnsupported={vi.fn()}
      />,
    );

    expect(screen.getByTestId("lesson-story-panel")).toBeTruthy();
    fireEvent.change(screen.getByTestId("story-retell-input"), {
      target: { value: "Maya cut her tray into thirds and Leo cut his into fourths." },
    });
    fireEvent.click(screen.getByTestId("story-retell-submit"));
    expect(onAnswer).toHaveBeenCalledWith(
      expect.objectContaining({ acknowledged: true, storyRetell: expect.stringContaining("Maya") }),
      "type",
    );
  });

  it("renders a real GameStepPanel for game steps (never UnknownActivityFallback)", () => {
    const lesson = projectLessonForClient(buildDeterministicGameTemplate().lesson);
    const gameStep = lesson.steps.find((s) => s.kind === "game")!;
    const onAnswer = vi.fn(async () => null);

    render(
      <StepActivity
        step={gameStep}
        lesson={lesson}
        renderProfile={null}
        tutor={tutor}
        phase="idle"
        awaitingNext={false}
        onAnswer={onAnswer}
        onNext={vi.fn()}
        onExit={vi.fn()}
        onVoiceUnsupported={vi.fn()}
      />,
    );

    expect(screen.getByTestId("lesson-game-panel")).toBeTruthy();
    fireEvent.click(screen.getByTestId("game-move-tile-0"));
    fireEvent.click(screen.getByTestId("game-submit-move"));
    expect(onAnswer).toHaveBeenCalledWith(
      expect.objectContaining({
        choiceIndex: 0,
        gameMove: expect.objectContaining({ attemptCount: 1 }),
      }),
      "tap",
    );
  });
});
