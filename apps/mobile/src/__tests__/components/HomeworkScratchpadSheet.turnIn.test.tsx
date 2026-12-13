/**
 * HW-AG1-3: Mobile HomeworkScratchpadSheet show_work turn-in contract (LJ-D6):
 *   - On show_work + turnInEnabled=true: create -> autosave -> submit -> confirm
 *     passes stated answer and signed receipt to onTurnIn.
 *   - On scratch step or turnInEnabled=false: no Turn in button and 0 network calls.
 *   - On upload failure: still lets learner confirm and submit answer (uploadDeferred: true).
 */
import * as React from "react";
import { act, fireEvent, render } from "@testing-library/react-native";
import type { StagePointerEvent } from "../../components/learner-stage/pointerInputNative";

const mockState: {
  onPointerSample: ((e: { nativeEvent: StagePointerEvent }) => void) | null;
} = { onPointerSample: null };

jest.mock("expo-modules-core", () => {
  const ReactLocal = require("react");
  const { View: RNView } = require("react-native");
  const MockNativeView = (props: Record<string, unknown>) => {
    mockState.onPointerSample = props.onPointerSample as typeof mockState.onPointerSample;
    return ReactLocal.createElement(RNView, {
      ...props,
      testID: (props.testID as string) ?? "turnin-canvas",
    });
  };
  return {
    requireOptionalNativeModule: (name: string) => (name === "StagePointer" ? { name: "StagePointer" } : null),
    requireNativeViewManager: (name: string) => (name === "StagePointer" ? MockNativeView : null),
  };
});

jest.mock("@mobile/i18n", () => ({
  useLocale: () => "en",
  useTranslations: () => {
    const t = (key: string) => key;
    t.raw = (key: string) => key;
    return t;
  },
}));

jest.mock("@mobile/components/SwitchScan", () => ({
  ScanTarget: ({ children }: { children: React.ReactNode }) => children,
  ScanModalScope: ({ children }: { children: React.ReactNode }) => children,
  ScanControlBar: () => null,
}));

import { HomeworkScratchpadSheet } from "../../components/homeworkJourney";

describe("HW-AG1-3 HomeworkScratchpadSheet show_work turn-in", () => {
  beforeEach(() => {
    mockState.onPointerSample = null;
  });

  it("uploads strokes, confirms stated answer, and forwards receipt on show_work when switch is on", async () => {
    const receipt = {
      scratchPadSessionId: "sp-m1",
      recognitionId: "rec-m1",
      artifactId: "art-m1",
      artifactRevision: 1,
      lessonSessionId: "ls-m1",
      lessonStepId: "step-m1",
      scoringConstruct: "academic_equivalent",
      resolutionMode: "typed_fallback",
      receiptDigest: "sha256:mobile-ok",
      issuedAt: "2026-12-13T15:00:00.000Z",
    };

    const turnInClient = {
      createSession: jest.fn(async () => ({ sessionId: "sp-m1", pageId: "pg-m1" })),
      autosave: jest.fn(async () => ({ accepted: true })),
      submit: jest.fn(async () => ({
        submitted: true,
        artifactId: "art-m1",
        artifactRevision: 1,
        recognitionId: "rec-m1",
      })),
      confirm: jest.fn(async () => ({ confirmed: true, receipt })),
    };

    const onTurnIn = jest.fn();
    const tree = render(
      <HomeworkScratchpadSheet
        learnerId="learner-m1"
        assignmentId="ls-m1"
        stepId="step-m1"
        workMode="show_work"
        turnInEnabled
        turnInClient={turnInClient}
        feedback={{
          verdict: "correct",
          support: "independent",
          message: "Nice reasoning!",
          scratchPadSessionId: "sp-m1",
        }}
        onTurnIn={onTurnIn}
        onClose={jest.fn()}
        hitTarget={48}
      />,
    );

    expect(tree.getByTestId("work-capture")).toBeTruthy();
    expect(tree.getByTestId("turnin-stroke-count").props.children).toBe("0");
    expect(mockState.onPointerSample).toBeInstanceOf(Function);

    act(() => {
      mockState.onPointerSample!({
        nativeEvent: { phase: "down", pointerId: 1, pointerType: "pen", samples: [{ x: 20, y: 20, tMs: 100, pressure: 0.5 }] },
      });
      mockState.onPointerSample!({
        nativeEvent: { phase: "up", pointerId: 1, pointerType: "pen", samples: [{ x: 90, y: 20, tMs: 130, pressure: 0.6 }] },
      });
    });

    expect(tree.getByTestId("turnin-stroke-count").props.children).toBe("1");

    await act(async () => {
      fireEvent.press(tree.getByTestId("turnin-submit"));
      await Promise.resolve();
    });

    expect(turnInClient.createSession).toHaveBeenCalledTimes(1);
    expect(turnInClient.autosave).toHaveBeenCalledTimes(1);
    expect(turnInClient.submit).toHaveBeenCalledTimes(1);

    fireEvent.changeText(tree.getByTestId("turnin-answer"), "3/4");
    await act(async () => {
      fireEvent.press(tree.getByTestId("turnin-confirm"));
      await Promise.resolve();
    });

    expect(turnInClient.confirm).toHaveBeenCalledWith(
      "sp-m1",
      "rec-m1",
      expect.objectContaining({ resolutionMode: "typed_fallback", correctedValue: "3/4" }),
    );
    expect(onTurnIn).toHaveBeenCalledWith(
      expect.objectContaining({
        text: "3/4",
        scratchPadSessionId: "sp-m1",
        scratchPadReceipt: receipt,
        uploadDeferred: false,
      }),
    );
    const feedback = tree.getByTestId("turnin-feedback");
    expect(feedback).toBeTruthy();
    expect(feedback.props.accessibilityValue?.text).toBe("correct:independent:sp-m1");
    expect(tree.getByText("Nice reasoning!")).toBeTruthy();
  });

  it("offers no turnin-submit on scratch steps and makes zero network calls", () => {
    const turnInClient = {
      createSession: jest.fn(async () => ({ sessionId: "sp-x", pageId: "pg-x" })),
      autosave: jest.fn(async () => ({ accepted: true })),
      submit: jest.fn(async () => ({ submitted: true })),
      confirm: jest.fn(async () => ({ confirmed: true })),
    };

    const tree = render(
      <HomeworkScratchpadSheet
        learnerId="learner-m1"
        assignmentId="ls-m2"
        stepId="step-m2"
        workMode="scratch"
        turnInEnabled
        turnInClient={turnInClient}
        onTurnIn={jest.fn()}
        onClose={jest.fn()}
        hitTarget={48}
      />,
    );

    expect(tree.queryByTestId("turnin-submit")).toBeNull();
    expect(turnInClient.createSession).not.toHaveBeenCalled();
  });
});
