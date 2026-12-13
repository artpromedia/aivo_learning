import * as React from "react";
import fs from "node:fs";
import path from "node:path";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import { StyleSheet } from "react-native";
import {
  STUDIO_TASK_CONTRACT,
  type ClientStep,
  type StudioTaskV1,
} from "@aivo/lesson-shell/client";
import { FIXTURE_STUDIO_TASK_SORT_INTO_GROUPS } from "@aivo/ui-state-contracts";

let mockProfile = {
  scanning: true,
  audioFirst: false,
  scanDelayMs: 60_000,
  aacInputMethod: "switch_1" as "direct" | "switch_1" | "switch_2" | "eye_gaze" | "head_pointer",
  dwellMs: 600,
};

jest.mock("@mobile/learnerProfile", () => ({
  useLearnerProfile: () => mockProfile,
}));

jest.mock("@mobile/speak", () => ({
  speak: jest.fn(),
  stopSpeaking: jest.fn(),
}));

import { SwitchScanProvider } from "@mobile/components/SwitchScan";
import { StepActivity, type StepActivityProps } from "@mobile/components/lessonShell";
import { tutor } from "./band-native-test-utils";

const REPO_ROOT = path.resolve(__dirname, "../../../../..");

function makeStep(overrides: Partial<ClientStep>): ClientStep {
  return {
    id: "step-ag2-8",
    kind: "reflect",
    prompt: "Complete the activity.",
    objectiveRole: "target",
    ...overrides,
  } as ClientStep;
}

function baseProps(step: ClientStep, overrides: Partial<StepActivityProps> = {}): StepActivityProps {
  const saveDraft = jest.fn(async () => ({ kind: "saved" as const, revision: 2 }));
  return {
    step,
    lesson: { id: "lesson-1", steps: [step] } as unknown as StepActivityProps["lesson"],
    renderProfile: null,
    tutor,
    phase: "practice",
    awaitingNext: false,
    onAnswer: jest.fn(async () => null),
    onNext: jest.fn(),
    onExit: jest.fn(),
    onVoiceUnsupported: jest.fn(),
    generatedTask: { planVersion: 7, revision: 1, saveDraft },
    ...overrides,
  } as StepActivityProps;
}

describe("AG2-8: mobile generated_actions capability, scanned/dwell equivalents, and alternate fallback", () => {
  afterEach(() => {
    jest.useRealTimers();
    mockProfile = {
      scanning: true,
      audioFirst: false,
      scanDelayMs: 60_000,
      aacInputMethod: "switch_1",
      dwellMs: 600,
    };
  });

  it("declares generated_actions on mobile prepare in TutorStage.tsx", () => {
    const tutorStageSource = fs.readFileSync(
      path.join(REPO_ROOT, "apps/mobile/src/screens/TutorStage.tsx"),
      "utf8",
    );
    expect(tutorStageSource).toContain("generated_actions");
  });

  it("ordering equivalent: reachable via switch scanning (Next/Select)", async () => {
    const onAnswer = jest.fn(async () => ({ status: "accepted" }));
    const step = makeStep({
      id: "step-order-scan",
      kind: "order",
      prompt: "Put the steps in order.",
      items: [{ t: "Mix" }, { t: "Bake" }],
      activity: {
        accessibleEquivalent: {
          form: "choose_per_item",
          modes: ["switch", "look", "tap"],
          preferredMode: "switch",
          prompt: "Choose the steps in order.",
        },
        starter: {
          contractVersion: "learner-work/v1",
          parts: [{ kind: "placement", id: "order-1", operations: [] }],
        },
        responseBinding: {
          surfaceId: "step-order-scan:work",
          carrier: "order",
          partKinds: ["placement"],
          modes: ["switch", "look", "tap"],
          preferredMode: "switch",
          keyboardOperable: true,
          scoring: "keyed",
          skip: false,
        },
      },
    } as Partial<ClientStep>);

    render(
      <SwitchScanProvider>
        <StepActivity {...baseProps(step, { responseMethod: "switch", onAnswer })} />
      </SwitchScanProvider>,
    );

    const selectBtn = () => screen.getByTestId("switch-scan-select");
    const nextBtn = () => screen.getByTestId("switch-scan-next");
    const currentLabel = () => screen.getByTestId("switch-scan-current").props.accessibilityLabel as string;

    const scanAndActivate = (matcher: RegExp) => {
      for (let i = 0; i < 16; i += 1) {
        if (matcher.test(currentLabel() || "")) {
          fireEvent.press(selectBtn());
          return;
        }
        fireEvent.press(nextBtn());
      }
      throw new Error(`Switch scan never reached target matching ${matcher} (last="${currentLabel()}")`);
    };

    scanAndActivate(/Mix/);
    scanAndActivate(/Bake/);
    scanAndActivate(/Send/i);

    await waitFor(() => expect(onAnswer).toHaveBeenCalledTimes(1));
    expect(onAnswer.mock.calls[0][0]).toEqual({ order: [0, 1] });
  });

  it("grouped placement equivalent: meets >=64pt targets and is reachable via eye-gaze dwell", async () => {
    jest.useFakeTimers();
    mockProfile = {
      scanning: false,
      audioFirst: false,
      scanDelayMs: 60_000,
      aacInputMethod: "eye_gaze",
      dwellMs: 600,
    };
    const onAnswer = jest.fn(async () => ({ status: "accepted" }));
    const task: StudioTaskV1 = {
      ...FIXTURE_STUDIO_TASK_SORT_INTO_GROUPS,
      options: FIXTURE_STUDIO_TASK_SORT_INTO_GROUPS.options.slice(0, 2),
    };
    const step = makeStep({
      id: "step-grouped-dwell",
      prompt: task.prompt,
      studioTask: task,
      activity: {
        accessibleEquivalent: {
          form: "choose_per_item",
          modes: ["look", "switch", "tap"],
          preferredMode: "look",
          prompt: null,
        },
        starter: { contractVersion: "learner-work/v1", parts: [] },
        responseBinding: {
          surfaceId: "step-grouped-dwell:work",
          carrier: "reflect",
          partKinds: ["typed_step"],
          modes: ["look", "switch", "tap"],
          preferredMode: "look",
          keyboardOperable: true,
          scoring: "keyed",
          skip: false,
        },
      },
    } as Partial<ClientStep>);

    render(
      <SwitchScanProvider>
        <StepActivity {...baseProps(step, { responseMethod: "look", onAnswer })} />
      </SwitchScanProvider>,
    );

    const firstGroupId = task.board!.groups![0].id;
    for (const piece of task.options) {
      const btn = screen.getByTestId(`grouped-board-${piece.id}-${firstGroupId}`);
      expect(StyleSheet.flatten(btn.props.style).minHeight).toBeGreaterThanOrEqual(64);
      act(() => {
        btn.props.onPointerEnter?.();
        jest.advanceTimersByTime(600);
      });
    }

    const sendBtn = screen.getByTestId("studio-send");
    act(() => {
      sendBtn.props.onPointerEnter?.();
      jest.advanceTimersByTime(600);
    });

    await waitFor(() => expect(onAnswer).toHaveBeenCalledTimes(1));
    expect(onAnswer.mock.calls[0][1]).toBe("look");
  });

  it("symbol response equivalent: AAC / switch learner composes symbols via ScanTarget and submits", async () => {
    const onAnswer = jest.fn(async () => ({ status: "accepted" }));
    const task: StudioTaskV1 = {
      contract: STUDIO_TASK_CONTRACT,
      taskId: "generated-compose-aac",
      version: 1,
      subject: "ela",
      gradeLabel: "K",
      title: "Tell your idea",
      goal: "Share one idea with symbols.",
      stimulus: ["The caterpillar grew."],
      action: "compose",
      prompt: "Build your sentence with symbols.",
      options: [{ id: "field-1", label: "My idea" }],
      feedbackCue: "Nice work.",
      evidence: "review",
    };
    const step = makeStep({
      id: "step-symbol-aac",
      prompt: task.prompt,
      studioTask: task,
      activity: {
        accessibleEquivalent: {
          form: "same_controls",
          modes: ["aac", "switch"],
          preferredMode: "aac",
          prompt: null,
        },
        starter: { contractVersion: "learner-work/v1", parts: [] },
        responseBinding: {
          surfaceId: "step-symbol-aac:work",
          carrier: "reflect",
          partKinds: ["typed_step"],
          modes: ["aac", "switch"],
          preferredMode: "aac",
          keyboardOperable: true,
          scoring: "keyed",
          skip: false,
        },
      },
    } as Partial<ClientStep>);

    render(
      <SwitchScanProvider>
        <StepActivity {...baseProps(step, { responseMethod: "aac", onAnswer })} />
      </SwitchScanProvider>,
    );

    expect(screen.getAllByTestId("studio-aac-board").length).toBeGreaterThanOrEqual(1);
    const selectBtn = () => screen.getByTestId("switch-scan-select");
    const nextBtn = () => screen.getByTestId("switch-scan-next");
    const currentLabel = () => screen.getByTestId("switch-scan-current").props.accessibilityLabel as string;

    // Activate the first communication symbol via switch scan (skipping mode chips if present)
    let pickedSymbol = false;
    for (let i = 0; i < 40; i += 1) {
      const lbl = currentLabel() || "";
      if (lbl && !/^(Symbols|Switch|Tap|Type|Pen|Remove last symbol|Send|Exit|Skip|Get a hint)$/i.test(lbl)) {
        fireEvent.press(selectBtn());
        pickedSymbol = true;
        break;
      }
      fireEvent.press(nextBtn());
    }
    expect(pickedSymbol).toBe(true);

    let sent = false;
    for (let i = 0; i < 40; i += 1) {
      if (/^Send$/i.test(currentLabel() || "")) {
        fireEvent.press(selectBtn());
        sent = true;
        break;
      }
      fireEvent.press(nextBtn());
    }
    expect(sent).toBe(true);

    await waitFor(() => expect(onAnswer).toHaveBeenCalledTimes(1));
    expect(onAnswer.mock.calls[0][1]).toBe("aac");
  });

  it("server alternate fallback: when a task is unsupported for switch/eye-gaze/AAC, learner always has a switch-reachable fallback control", () => {
    const onExit = jest.fn();
    const unsupportedTask: StudioTaskV1 = {
      contract: STUDIO_TASK_CONTRACT,
      taskId: "unsupported-model",
      version: 1,
      subject: "math",
      gradeLabel: "3",
      title: "Model",
      goal: "Model",
      stimulus: ["Count"],
      action: "model",
      prompt: "Adjust the model.",
      options: [{ id: "count", label: "Count" }],
      model: { count: { min: 1, max: 5, step: 1 } },
      feedbackCue: "Keep trying.",
      evidence: "review",
    };
    const step = makeStep({
      id: "step-alt-fallback",
      prompt: unsupportedTask.prompt,
      studioTask: unsupportedTask,
      activity: {
        accessibleEquivalent: {
          form: "same_controls",
          modes: ["switch", "look", "aac"],
          preferredMode: "switch",
          prompt: null,
        },
        starter: { contractVersion: "learner-work/v1", parts: [] },
        responseBinding: {
          surfaceId: "step-alt-fallback:work",
          carrier: "reflect",
          partKinds: ["typed_step"],
          modes: ["switch", "look", "aac"],
          preferredMode: "switch",
          keyboardOperable: true,
          scoring: "unscored",
          skip: true,
        },
      },
    } as Partial<ClientStep>);

    render(
      <SwitchScanProvider>
        <StepActivity {...baseProps(step, { responseMethod: "switch", onExit })} />
      </SwitchScanProvider>,
    );

    expect(screen.getByTestId("studio-exit")).toBeTruthy();
    const selectBtn = () => screen.getByTestId("switch-scan-select");
    const nextBtn = () => screen.getByTestId("switch-scan-next");
    const currentLabel = () => screen.getByTestId("switch-scan-current").props.accessibilityLabel as string;
    for (let i = 0; i < 8; i += 1) {
      if (/Exit/i.test(currentLabel() || "")) {
        fireEvent.press(selectBtn());
        break;
      }
      fireEvent.press(nextBtn());
    }
    expect(onExit).toHaveBeenCalledTimes(1);
  });
});
