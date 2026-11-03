import React from "react";
import { fireEvent, render } from "@testing-library/react-native";
import { StepActivity, FeedbackBanner } from "../components/lessonShell";

const tutor = { slug: "nova", name: "Nova", color: "#7C3AED", tint: "#EDE9FE", border: "#DDD6FE" } as const;

const countStep = {
  id: "count-step",
  kind: "pads",
  prompt: "How many?",
  scene: { prompt: "How many?", answer: { kind: "count", min: 0, max: 20 } },
} as const;

const numericStatuses = [
  ["invalid", "I couldn't read that number. Can you write it again?"],
  ["ambiguous", "That number could mean more than one thing. Can you write it another way?"],
  ["unsupported", "Try writing it as a plain number."],
] as const;

describe("response interpretation guidance", () => {
  it.each(numericStatuses)("keeps %s numeric input without a retry verdict", (status, guidance) => {
    const onAnswer = jest.fn();
    const props = {
      step: countStep,
      tutor,
      phase: "wrong",
      awaitingNext: false,
      reveal: null,
      onAnswer,
      responseInterpretation: {
        version: "numeric-interpretation/v1",
        status,
        reason: "raw_parser_reason_must_not_render",
      },
    } as React.ComponentProps<typeof StepActivity>;
    const feedback = (
      <FeedbackBanner
        phase="wrong"
        feedback="Incorrect answer"
        revealedHints={["hint"]}
        anotherWayText="Let's revisit this"
        encouragement="Try again"
        responseInterpretation={props.responseInterpretation}
      />
    );
    const view = render(
      <>
        <StepActivity {...props} />
        {feedback}
      </>,
    );
    const input = view.getByLabelText(/answer/i);
    fireEvent.changeText(input, "3,5");
    view.rerender(
      <>
        <StepActivity {...props} />
        {feedback}
      </>,
    );

    expect(input.props.value).toBe("3,5");
    expect(view.getByText(guidance)).toBeTruthy();
    expect(view.queryByText(/try again|incorrect|let's revisit|raw_parser_reason_must_not_render/i)).toBeNull();
    expect(onAnswer).not.toHaveBeenCalled();
  });

  it("shows participation encouragement for unscored speech without verdict copy", () => {
    const view = render(
      <FeedbackBanner
        phase="wrong"
        feedback="Incorrect answer"
        revealedHints={["hint"]}
        anotherWayText="Let's revisit this"
        encouragement="Try again"
        responseInterpretation={{
          version: "speech-interpretation/v1",
          status: "unscored",
          reason: "qualified_scorer_required",
        }}
      />,
    );

    expect(view.getByTestId("response-interpretation-guidance")).toBeTruthy();
    expect(view.queryByText("Incorrect answer")).toBeNull();
    expect(view.queryByText("Let's revisit this")).toBeNull();
    expect(view.queryByText("qualified_scorer_required")).toBeNull();
  });

  it("keeps the typed and said-aloud options available on a native speak step", () => {
    const onAnswer = jest.fn();
    const view = render(
      <StepActivity
        {...({
          step: { id: "speak-step", kind: "speak", micSeed: "The cat sat.", micLabel: "Say it." },
          tutor,
          phase: "idle",
          awaitingNext: false,
          onAnswer,
          onVoiceUnsupported: jest.fn(),
        } as React.ComponentProps<typeof StepActivity>)}
      />,
    );

    expect(view.getByPlaceholderText("Type it instead")).toBeTruthy();
    expect(view.getByTestId("lesson-speak-attest")).toBeTruthy();
    expect(onAnswer).not.toHaveBeenCalled();
  });

  it("keeps native typed text in the mounted SpeakCard after submission", () => {
    const onAnswer = jest.fn();
    const view = render(
      <StepActivity
        {...({
          step: { id: "speak-step", kind: "speak", micSeed: "The cat sat.", micLabel: "Say it." },
          tutor,
          phase: "idle",
          awaitingNext: false,
          onAnswer,
          onVoiceUnsupported: jest.fn(),
          responseInterpretation: {
            version: "numeric-interpretation/v1",
            status: "invalid",
            reason: "raw_parser_reason_must_not_render",
          },
        } as React.ComponentProps<typeof StepActivity>)}
      />,
    );
    const input = view.getByPlaceholderText("Type it instead");
    fireEvent.changeText(input, "1/0");
    fireEvent.press(view.getByText("Send"));

    expect(onAnswer.mock.calls[0]?.[0]).toEqual({ text: "1/0" });
    expect(onAnswer.mock.calls[0]?.[1]).toBe("type");
    expect(view.getByPlaceholderText("Type it instead").props.value).toBe("1/0");
  });
});
