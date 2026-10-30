/**
 * FX09 mobile parity: the native ladder says what each rung does and names
 * the worked example as a parallel problem; the chat sheet shows the
 * withheld-answer card and the server rung; a guided pass reads "worked
 * together". Same catalog and testIDs as web.
 */
import * as React from "react";
import { fireEvent, render, screen } from "@testing-library/react-native";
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

  it("shows recovery actions, retries the preserved question, and keeps working", () => {
    const onSend = jest.fn();
    const onClose = jest.fn();
    render(
      <HomeworkChatSheet
        tutorName="Nova"
        questionNumber={1}
        helpStep={2}
        messages={[]}
        thinking={false}
        chatError
        composer="Help me with this"
        onComposerChange={noop}
        onSend={onSend}
        onClose={onClose}
        hitTarget={44}
      />,
    );

    expect(screen.getByTestId("homework-chat-recovery")).toBeTruthy();
    expect(screen.getByText("Help can't answer right now. Your question is back in the box, and your work on this page is still here.").props.accessibilityLiveRegion).toBe("polite");
    expect(screen.getByTestId("homework-chat-retry").props.accessibilityRole).toBe("button");
    expect(screen.getByTestId("homework-chat-keep-working").props.accessibilityRole).toBe("button");
    fireEvent.press(screen.getByTestId("homework-chat-retry"));
    fireEvent.press(screen.getByTestId("homework-chat-keep-working"));
    expect(onSend).toHaveBeenCalledTimes(1);
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("disables retry when the composer is blank or the chat is thinking", () => {
    const { rerender } = render(
      <HomeworkChatSheet
        tutorName="Nova"
        questionNumber={1}
        helpStep={0}
        messages={[]}
        thinking={false}
        chatError
        composer="  "
        onComposerChange={noop}
        onSend={noop}
        onClose={noop}
        hitTarget={44}
      />,
    );
    expect(screen.getByTestId("homework-chat-retry").props.accessibilityState.disabled).toBe(true);

    rerender(
      <HomeworkChatSheet
        tutorName="Nova"
        questionNumber={1}
        helpStep={0}
        messages={[]}
        thinking
        chatError
        composer="question"
        onComposerChange={noop}
        onSend={noop}
        onClose={noop}
        hitTarget={44}
      />,
    );
    expect(screen.getByTestId("homework-chat-retry").props.accessibilityState.disabled).toBe(true);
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
