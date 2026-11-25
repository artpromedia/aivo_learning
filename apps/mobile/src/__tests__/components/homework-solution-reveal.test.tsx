import React from "react";
import { fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import { api } from "@mobile/shared";
import type { HomeworkSolutionRevealBlock, HomeworkSolutionRevealReply } from "@/lib/contracts/types";
import { HomeworkSolutionRevealNative } from "@mobile/components/homework/HomeworkSolutionRevealNative";

jest.mock("@mobile/shared", () => ({ api: { revealHomeworkSolution: jest.fn() } }));
jest.mock("@mobile/i18n", () => ({
  useTranslations: () => (key: string, values?: Record<string, unknown>) => {
    const messages: Record<string, string> = {
      showFullSolution: "Show the full solution",
      confirmTitle: "Before you look",
      confirmBody: "You'll see the full solution for question {n}. It won't count toward your progress, and your grown-up can see that you looked.",
      showSolution: "Show solution",
      keepWorking: "Keep working",
      resumeCollapsed: "You looked at the solution for this question",
      collapse: "Hide solution",
      answer: "Answer",
      checkedAgainstAnswerKey: "Checked against an answer key",
      checkedByCalculator: "Checked by a calculator",
      crossChecked: "Two separate checks agreed",
      notChecked: "Not checked — compare it with your own work",
      exampleApproach: "One way to approach it — there's more than one good answer",
      staleRevision: "This question changed. Try the new version first.",
      inProgress: "Getting the solution ready…",
      retry: "Try again",
      unavailable: "We couldn't get the solution right now. Try again in a moment.",
      verificationRequired: "A checked solution isn't ready yet. Try again later.",
      readAloud: "Read aloud",
    };
    return (messages[key] ?? key).replace(/\{n\}/g, String(values?.n ?? ""));
  },
}));

const answer: NonNullable<HomeworkSolutionRevealReply["revealed"]> = {
  revealId: "reveal-1",
  sessionId: "session-1",
  itemNumber: "2",
  itemId: "question-2",
  questionRevision: 4,
  revealedAt: "2026-01-05T00:00:00.000Z",
  answerKind: "single_answer" as const,
  steps: [{ say: "First, combine the terms.", work: "2 + 3 = 5" }],
  finalAnswer: "5",
  stepsBasis: "worked",
  verification: "solver_verified",
  basis: "deterministic_solver",
  checked: true,
  statement: { code: "checked_by_solver", text: "Server text" },
  credit: { xp: 0, demonstration: "none" },
  visibleToAdults: true,
  solutionDigest: null,
};
const available: HomeworkSolutionRevealReply = {
  contract: "homework-solution-reveal/1",
  itemNumber: "2",
  itemId: "question-2",
  questionRevision: 4,
  state: "available",
  available: true,
};
const block = (item: HomeworkSolutionRevealReply): HomeworkSolutionRevealBlock => ({
  contract: "homework-solution-reveal/1",
  items: { [item.itemNumber]: item },
});

beforeEach(() => {
  jest.clearAllMocks();
  (api.revealHomeworkSolution as jest.Mock).mockResolvedValue({
    status: "success",
    data: {
      solutionReveal: { ...available, state: "revealed", available: false, replayed: false, revealed: answer },
    },
  });
});

test("confirms the exact disclosure, posts the keyed request and keeps read-aloud support", async () => {
  const onReadAloud = jest.fn();
  render(
    <HomeworkSolutionRevealNative
      sessionId="session-1"
      locale="en"
      itemNumber="2"
      questionRevision={4}
      questionId="question-2"
      initialBlock={block(available)}
      onDiscoveryGate={jest.fn()}
      onReadAloud={onReadAloud}
    />,
  );
  fireEvent.press(screen.getByText("Show the full solution"));
  expect(screen.getByText("You'll see the full solution for question 2. It won't count toward your progress, and your grown-up can see that you looked.")).toBeTruthy();
  fireEvent.press(screen.getByText("Show solution"));
  await waitFor(() => expect(api.revealHomeworkSolution).toHaveBeenCalledWith("session-1", {
    itemNumber: "2",
    questionRevision: 4,
    questionId: "question-2",
    locale: "en",
  }));
  expect(screen.getByText("You looked at the solution for this question")).toBeTruthy();
  expect(screen.queryByText("First, combine the terms.")).toBeNull();
  fireEvent.press(screen.getByText("You looked at the solution for this question"));
  expect(screen.getByText(/First, combine the terms/)).toBeTruthy();
  expect(screen.getByText("Answer: 5")).toBeTruthy();
  expect(screen.getByText("Checked by a calculator")).toBeTruthy();
  fireEvent.press(screen.getByLabelText("Read aloud"));
  expect(onReadAloud).toHaveBeenCalledWith(expect.stringContaining("First, combine the terms."));
  expect(screen.queryByText(/XP|progress/)).toBeNull();
});

test.each([
  ["checked_against_answer_key", "Checked against an answer key"],
  ["checked_by_solver", "Checked by a calculator"],
  ["cross_checked", "Two separate checks agreed"],
  ["not_checked", "Not checked — compare it with your own work"],
  ["example_approach", "One way to approach it — there's more than one good answer"],
  ["future_code", "Server-provided verification text"],
])("renders the verification label for %s", (code, label) => {
  const shown: HomeworkSolutionRevealReply = {
    ...available,
    state: "revealed",
    available: false,
    revealed: { ...answer, statement: { code: code as never, text: "Server-provided verification text" } },
  };
  render(
    <HomeworkSolutionRevealNative
      sessionId="session-1" locale="en" itemNumber="2" questionRevision={4}
      initialBlock={block(shown)} onDiscoveryGate={jest.fn()}
    />,
  );
  fireEvent.press(screen.getByText("You looked at the solution for this question"));
  expect(screen.getByText(label)).toBeTruthy();
});

test("keeps working closes confirmation without requesting the solution", () => {
  render(
    <HomeworkSolutionRevealNative
      sessionId="session-1" locale="en" itemNumber="2" questionRevision={4}
      initialBlock={block(available)} onDiscoveryGate={jest.fn()}
    />,
  );
  fireEvent.press(screen.getByText("Show the full solution"));
  fireEvent.press(screen.getByText("Keep working"));
  expect(api.revealHomeworkSolution).not.toHaveBeenCalled();
});

test("preserves a revealed item when a replayed reply omits the solution", () => {
  const shown: HomeworkSolutionRevealReply = { ...available, state: "revealed", available: false, revealed: answer };
  render(
    <HomeworkSolutionRevealNative
      sessionId="session-1" locale="en" itemNumber="2" questionRevision={4}
      initialBlock={block(shown)}
      reply={{ ...available, state: "keep_going", available: false }}
      onDiscoveryGate={jest.fn()}
    />,
  );
  expect(screen.getByText("You looked at the solution for this question")).toBeTruthy();
  fireEvent.press(screen.getByText("You looked at the solution for this question"));
  expect(screen.getByText(/First, combine the terms/)).toBeTruthy();
});

test.each(["solution_reveal_not_eligible", "session_already_completed", "assignment_cancelled"])(
  "hides the action after %s",
  async (code) => {
    (api.revealHomeworkSolution as jest.Mock).mockResolvedValue({ status: "error", error: { code } });
    render(
      <HomeworkSolutionRevealNative
        sessionId="session-1" locale="en" itemNumber="2" questionRevision={4}
        initialBlock={block(available)} onDiscoveryGate={jest.fn()}
      />,
    );
    fireEvent.press(screen.getByText("Show the full solution"));
    fireEvent.press(screen.getByText("Show solution"));
    await waitFor(() => expect(screen.queryByText("Show the full solution")).toBeNull());
  },
);

test("shows one retry while a reveal is in progress", async () => {
  (api.revealHomeworkSolution as jest.Mock)
    .mockResolvedValueOnce({ status: "error", error: { code: "solution_reveal_in_progress" } })
    .mockResolvedValueOnce({ status: "error", error: { code: "solution_reveal_in_progress" } });
  render(
    <HomeworkSolutionRevealNative
      sessionId="session-1" locale="en" itemNumber="2" questionRevision={4}
      initialBlock={block(available)} onDiscoveryGate={jest.fn()}
    />,
  );
  fireEvent.press(screen.getByText("Show the full solution"));
  fireEvent.press(screen.getByText("Show solution"));
  await waitFor(() => expect(screen.getByText("Getting the solution ready…")).toBeTruthy());
  fireEvent.press(screen.getByText("Try again"));
  await waitFor(() => expect(api.revealHomeworkSolution).toHaveBeenCalledTimes(2));
  expect(screen.getByText("Getting the solution ready…")).toBeTruthy();
  expect(screen.queryByText("Try again")).toBeNull();
  expect(screen.queryByText("Show the full solution")).toBeNull();
});

test.each([
  ["solution_reveal_unavailable", "We couldn't get the solution right now. Try again in a moment."],
  ["SVC_503", "We couldn't get the solution right now. Try again in a moment."],
  ["solution_reveal_verification_required", "A checked solution isn't ready yet. Try again later."],
])("shows recovery copy for %s", async (code, copy) => {
  (api.revealHomeworkSolution as jest.Mock).mockResolvedValue({ status: "error", error: { code } });
  render(
    <HomeworkSolutionRevealNative
      sessionId="session-1" locale="en" itemNumber="2" questionRevision={4}
      initialBlock={block(available)} onDiscoveryGate={jest.fn()}
    />,
  );
  fireEvent.press(screen.getByText("Show the full solution"));
  fireEvent.press(screen.getByText("Show solution"));
  await waitFor(() => expect(screen.getByText(copy)).toBeTruthy());
  expect(screen.queryByText("Show the full solution")).toBeNull();
});

test("shows the reviewed-safe blocked response and routes Discovery holds", async () => {
  (api.revealHomeworkSolution as jest.Mock).mockResolvedValue({
    status: "error", error: { code: "solution_reveal_blocked", details: { body: { error: "This solution needs review." } } },
  });
  const blocked = render(
    <HomeworkSolutionRevealNative
      sessionId="session-1" locale="en" itemNumber="2" questionRevision={4}
      initialBlock={block(available)} onDiscoveryGate={jest.fn()}
    />,
  );
  fireEvent.press(screen.getByText("Show the full solution"));
  fireEvent.press(screen.getByText("Show solution"));
  await waitFor(() => expect(screen.getByText("This solution needs review.")).toBeTruthy());
  expect(screen.queryByText("Show the full solution")).toBeNull();
  blocked.unmount();

  const onDiscoveryGate = jest.fn();
  (api.revealHomeworkSolution as jest.Mock).mockResolvedValue({
    status: "error", error: { code: "SVC_409", details: { httpStatus: 409, body: { error: "discovery_review_required" } } },
  });
  render(
    <HomeworkSolutionRevealNative
      sessionId="session-1" locale="en" itemNumber="2" questionRevision={4}
      initialBlock={block(available)} onDiscoveryGate={onDiscoveryGate}
    />,
  );
  fireEvent.press(screen.getByText("Show the full solution"));
  fireEvent.press(screen.getByText("Show solution"));
  await waitFor(() => expect(onDiscoveryGate).toHaveBeenCalledWith("hold", expect.any(Function)));
});

test("keeps keep-going hidden and never renders a different revision's solution", () => {
  const keepGoing: HomeworkSolutionRevealReply = { ...available, state: "keep_going", available: false };
  const hidden = render(
    <HomeworkSolutionRevealNative
      sessionId="session-1" locale="en" itemNumber="2" initialBlock={block(keepGoing)}
      onDiscoveryGate={jest.fn()}
    />,
  );
  expect(screen.queryByText("Show the full solution")).toBeNull();
  hidden.unmount();

  const shown: HomeworkSolutionRevealReply = { ...available, state: "revealed", available: false, revealed: answer };
  render(
    <HomeworkSolutionRevealNative
      sessionId="session-1" locale="en" itemNumber="2" questionRevision={5} initialBlock={block(shown)}
      onDiscoveryGate={jest.fn()}
    />,
  );
  expect(screen.getByText("This question changed. Try the new version first.")).toBeTruthy();
  expect(screen.queryByText("First, combine the terms.")).toBeNull();
});
