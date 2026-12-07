import * as React from "react";
import { KeyboardAvoidingView, Modal, Platform } from "react-native";
import { render } from "@testing-library/react-native";
import type { TutorShellIdentity } from "@aivo/lesson-shell/client";

import { LessonChat } from "@mobile/components/LessonChat";

const TUTOR: TutorShellIdentity = {
  slug: "nova",
  name: "Nova",
  emoji: "🌟",
  subject: "Math",
  promise: "Step by step",
  color: "#4338CA",
  tint: "#EEF2FF",
  border: "#C7D2FE",
};

describe("B14 (RT-37): LessonChat keyboard avoidance on phone sheet", () => {
  const originalOs = Platform.OS;

  afterEach(() => {
    Platform.OS = originalOs;
  });

  it("wraps the phone sheet chat input inside KeyboardAvoidingView with padding behavior on iOS", () => {
    Platform.OS = "ios";
    const ui = render(
      <LessonChat
        variant="sheet"
        tutor={TUTOR}
        learnerId="learner-1"
        tutorSlug="nova"
        mode="lesson"
        sessionId="sess-1"
        stepId="step-1"
        stepPrompt="Add 2 + 2"
        onClose={jest.fn()}
        onLog={jest.fn()}
        onDiscoveryFailure={() => false}
      />,
    );

    const kav = ui.UNSAFE_getByType(KeyboardAvoidingView);
    expect(kav.props.behavior).toBe("padding");
    expect(ui.getByTestId("lesson-chat-keyboard-avoid")).toBeTruthy();

    // Respects reduceMotion from safe_unknown default profile (motionBudget 0 -> none).
    const modal = ui.UNSAFE_getByType(Modal);
    expect(modal.props.animationType).toBe("none");
  });
});
