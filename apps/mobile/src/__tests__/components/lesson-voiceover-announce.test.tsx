import * as React from "react";
import { AccessibilityInfo, Platform } from "react-native";
import { render } from "@testing-library/react-native";
import type { TutorShellIdentity } from "@aivo/lesson-shell/client";

import { FeedbackBanner } from "@mobile/components/lessonShell";
import { PromptCard, SessionChip } from "@mobile/components/lessonShellW2";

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

describe("B11 (RT-28): VoiceOver announcements and step-change accessibility focus", () => {
  const originalOs = Platform.OS;

  beforeEach(() => {
    jest.clearAllMocks();
  });

  afterEach(() => {
    Platform.OS = originalOs;
    jest.restoreAllMocks();
  });

  it("calls AccessibilityInfo.announceForAccessibility once on iOS when feedback flips to right or wrong", () => {
    Platform.OS = "ios";
    const announceSpy = jest
      .spyOn(AccessibilityInfo, "announceForAccessibility")
      .mockImplementation(() => {});

    const { rerender } = render(
      <FeedbackBanner
        phase="idle"
        feedback={null}
        revealedHints={[]}
        anotherWayText={null}
        encouragement={null}
        supportNotice={null}
        tutorName="Nova"
      />,
    );
    expect(announceSpy).not.toHaveBeenCalled();

    rerender(
      <FeedbackBanner
        phase="right"
        feedback="You added both tens."
        revealedHints={[]}
        anotherWayText={null}
        encouragement={null}
        supportNotice={null}
        tutorName="Nova"
      />,
    );
    expect(announceSpy).toHaveBeenCalledTimes(1);
    expect(announceSpy.mock.calls[0][0]).toContain("You added both tens.");

    // Re-rendering with the same phase/feedback must not re-announce.
    rerender(
      <FeedbackBanner
        phase="right"
        feedback="You added both tens."
        revealedHints={[]}
        anotherWayText={null}
        encouragement={null}
        supportNotice={null}
        tutorName="Nova"
      />,
    );
    expect(announceSpy).toHaveBeenCalledTimes(1);

    // Flipping to wrong announces once with the new feedback.
    rerender(
      <FeedbackBanner
        phase="wrong"
        feedback="Try counting the ones again."
        revealedHints={[]}
        anotherWayText={null}
        encouragement={null}
        supportNotice={null}
        tutorName="Nova"
      />,
    );
    expect(announceSpy).toHaveBeenCalledTimes(2);
    expect(announceSpy.mock.calls[1][0]).toContain("Try counting the ones again.");
  });

  it("does not duplicate announcements on Android where live regions speak natively", () => {
    Platform.OS = "android";
    const announceSpy = jest
      .spyOn(AccessibilityInfo, "announceForAccessibility")
      .mockImplementation(() => {});

    render(
      <FeedbackBanner
        phase="right"
        feedback="Great work!"
        revealedHints={[]}
        anotherWayText={null}
        encouragement={null}
        supportNotice={null}
        tutorName="Nova"
      />,
    );
    expect(announceSpy).not.toHaveBeenCalled();
  });

  it("announces SessionChip state changes on iOS", () => {
    Platform.OS = "ios";
    const announceSpy = jest
      .spyOn(AccessibilityInfo, "announceForAccessibility")
      .mockImplementation(() => {});

    const { rerender } = render(<SessionChip state="saved" />);
    expect(announceSpy).toHaveBeenCalledTimes(1);

    rerender(<SessionChip state="offline" />);
    expect(announceSpy).toHaveBeenCalledTimes(2);
  });

  it("moves accessibility focus to the prompt heading when the step prompt changes", () => {
    Platform.OS = "ios";
    const focusSpy = jest
      .spyOn(AccessibilityInfo, "setAccessibilityFocus")
      .mockImplementation(() => {});
    const rn = require("react-native");
    const findNodeSpy = jest.spyOn(rn, "findNodeHandle").mockReturnValue(42);

    const { rerender } = render(
      <PromptCard tutor={TUTOR} stageKey="practice" text="What is 2 + 3?" />,
    );
    expect(focusSpy).not.toHaveBeenCalled();

    rerender(
      <PromptCard tutor={TUTOR} stageKey="practice" text="What is 4 + 5?" />,
    );
    expect(findNodeSpy).toHaveBeenCalled();
    expect(focusSpy).toHaveBeenCalledWith(42);
  });
});
