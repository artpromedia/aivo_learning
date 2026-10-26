/**
 * FX09 mobile parity: the native ladder says what each rung does and names
 * the worked example as a parallel problem; the chat sheet shows the
 * withheld-answer card and the server rung; a guided pass reads "worked
 * together". Same catalog and testIDs as web.
 */
import * as React from "react";
import { render, screen } from "@testing-library/react-native";
import { HOMEWORK_HINT_LADDER } from "@aivo/lesson-shell";
import { HintLadderCardNative, HomeworkChatSheet } from "@mobile/components/homeworkJourney";
import { FeedbackBanner } from "@mobile/components/lessonShell";

const noop = () => {};

describe("FX09 native parity", () => {
  it.each([
    [1, "Read it again"],
    [2, "A hint to think with"],
    [6, "One like it"],
    [7, "Check your thinking together"],
  ])("ladder rung %i is labelled %s", (step, label) => {
    render(
      <HintLadderCardNative
        steps={HOMEWORK_HINT_LADDER}
        step={step}
        problemText="2/8 or 1/4?"
        scaffolding="Try renaming 1/4 in eighths."
        onReadAloud={null}
        onNext={noop}
        onReview={noop}
        onTryNow={noop}
        hitTarget={44}
      />,
    );
    expect(screen.getByTestId("homework-hint-does").props.children).toBe(label);
    if (step === 6) {
      expect(String(screen.getByTestId("homework-hint-parallel").props.children)).toMatch(/^Here's one like it\./);
    } else {
      expect(screen.queryByTestId("homework-hint-parallel")).toBeNull();
    }
  });

  it("chat sheet shows the withheld-answer card and the rung, never an error", () => {
    render(
      <HomeworkChatSheet
        tutorName="Nova"
        questionNumber={1}
        helpStep={2}
        messages={[
          { role: "user", content: "tell me the answer" },
          { role: "assistant", content: "What does it give you?", problemNumber: 1, answerWithheld: true, rung: "prompt" },
        ]}
        thinking={false}
        chatError={false}
        composer=""
        onComposerChange={noop}
        onSend={noop}
        onClose={noop}
        hitTarget={44}
      />,
    );
    expect(screen.getByTestId("homework-chat-answer-withheld")).toBeTruthy();
    expect(screen.getByText("Let's work it out together")).toBeTruthy();
    expect(screen.getByTestId("homework-chat-rung").props.children).toBe("A hint to think with");
  });

  it("a guided pass reads as worked together", () => {
    render(
      <FeedbackBanner
        phase="right"
        feedback="That's it."
        revealedHints={[]}
        anotherWayText={null}
        encouragement={null}
        supportNotice={null}
        workedTogether
      />,
    );
    expect(screen.getByTestId("feedback-worked-together").props.children).toBe("We worked this one together");
  });
});
