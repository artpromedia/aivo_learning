import { fireEvent, render, screen } from "@testing-library/react-native";
import type { SessionSummary } from "@aivo/lesson-shell";
import { CompleteCard } from "@mobile/components/lessonShell";

const summary: SessionSummary = {
  learnerId: "learner-1",
  learner: "Ada",
  tutorSlug: "nova",
  tutorName: "Nova",
  subject: "Math",
  lesson: "Equivalent fractions",
  skillCode: "4.NF.2",
  completed: true,
  date: "2026-09-20",
  mins: 12,
  hintsUsed: 1,
  breaks: 0,
  stars: 3,
  masteryFrom: 40,
  masteryTo: 55,
  confidence: {},
  flagsUsed: [],
  supportsActive: [],
  nextUp: "Comparing fractions",
  homeworkTie: null,
};

describe("CompleteCard progress honesty", () => {
  it("shows no mastery estimate and only shows the split for scored work", () => {
    render(
      <CompleteCard
        summary={{ ...summary, scored: false, independent: { solo: 3, supported: 1 } }}
        onDone={jest.fn()}
      />,
    );

    expect(screen.queryByText(/%/)).toBeNull();
    expect(screen.queryByText("Skill mastery")).toBeNull();
    expect(screen.queryByRole("progressbar")).toBeNull();
    expect(screen.queryByText("✓ Checked by Aivo")).toBeNull();
    expect(screen.queryByTestId("complete-independent")).toBeNull();
    expect(screen.getByTestId("complete-unscored")).toBeTruthy();
    expect(screen.getByText("◌ Not scored")).toBeTruthy();
    expect(screen.getByText("This activity isn't scored, so it doesn't change what you practice next.")).toBeTruthy();
    expect(screen.getByText("We'll check back later to see if it stuck.")).toBeTruthy();
  });

  it("renders the server-checked split only for scored sessions", () => {
    render(
      <CompleteCard
        summary={{ ...summary, scored: true, independent: { solo: 8, supported: 2 } }}
        onDone={jest.fn()}
      />,
    );

    expect(screen.getByText("✓ Checked by Aivo")).toBeTruthy();
    expect(screen.getByText("8 of 10 answered on your own")).toBeTruthy();
    expect(screen.queryByText(/%/)).toBeNull();
    expect(screen.queryByRole("progressbar")).toBeNull();
  });

  it("omits the review-later line for a session not marked completed", () => {
    render(<CompleteCard summary={{ ...summary, completed: false }} onDone={jest.fn()} />);
    expect(screen.queryByText("We'll check back later to see if it stuck.")).toBeNull();
  });

  it("offers the session review only when a durable session id is available", () => {
    const onReview = jest.fn();
    const withoutId = render(<CompleteCard summary={summary} onDone={jest.fn()} />);
    expect(screen.queryByTestId("lesson-complete-next")).toBeNull();
    withoutId.unmount();

    render(<CompleteCard summary={summary} sessionId="s-42" onReview={onReview} onDone={jest.fn()} />);
    fireEvent.press(screen.getByTestId("lesson-complete-next"));
    expect(onReview).toHaveBeenCalledTimes(1);
  });
});
