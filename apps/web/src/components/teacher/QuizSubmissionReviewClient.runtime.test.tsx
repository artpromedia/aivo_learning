/** @vitest-environment jsdom */
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import QuizSubmissionReviewClient from "./QuizSubmissionReviewClient";

const mockGet = vi.fn();
const mockReview = vi.fn();

vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: vi.fn() }),
}));

vi.mock("next-intl", () => ({
  useTranslations: (namespace: string) => (key: string) => `${namespace}.${key}`,
}));

vi.mock("@/lib/api", () => ({
  getTeacherQuizSubmission: (...args: unknown[]) => mockGet(...args),
  reviewTeacherQuizSubmission: (...args: unknown[]) => mockReview(...args),
}));

const detail = {
  quiz: { id: "quiz-1", title: "Quiz", status: "published" as const },
  learner: { id: "learner-1", name: "Learner" },
  submission: {
    id: "submission-1",
    learnerId: "learner-1",
    quizId: "quiz-1",
    status: "submitted",
    score: 0,
    maxScore: 2,
    pctCorrect: 0,
    submittedAt: "2026-10-01T00:00:00Z",
    gradedAt: null,
  },
  questions: [{ id: "question-1", quizId: "quiz-1", type: "short_answer" as const, prompt: "Question", points: 2 }],
  responses: [{ id: "response-1", questionId: "question-1", response: "Answer", isCorrect: null, pointsEarned: 1 }],
  version: "version-1",
  questionSource: "current_authored_questions" as const,
  canReview: true,
  reviewBlockedReason: null,
};

const error = (code: string, details?: Record<string, unknown>) => ({
  status: "error" as const,
  error: { code, message: "transport", details },
});

describe("QuizSubmissionReviewClient runtime recovery", () => {
  afterEach(() => cleanup());
  beforeEach(() => {
    mockGet.mockReset().mockResolvedValue({ status: "success", data: detail });
    mockReview.mockReset().mockResolvedValue({
      status: "success",
      data: { submission: { ...detail.submission, status: "graded", gradedAt: "2026-10-01T00:01:00Z" }, version: "version-2", deduped: false },
    });
  });

  it.each(["SVC_500", "SERVICE_UNREACHABLE"] as const)(
    "offers a retry for an initial %s read failure",
    async (code) => {
      mockGet
        .mockResolvedValueOnce(error(code))
        .mockResolvedValueOnce({ status: "success", data: detail });
      render(<QuizSubmissionReviewClient quizId="quiz-1" submissionId="submission-1" />);

      fireEvent.click(await screen.findByRole("button", { name: "common.actions.tryAgain" }));
      await screen.findByDisplayValue("1");
      expect(mockGet).toHaveBeenCalledTimes(2);
    },
  );

  it("shows teacher-specific access recovery and clears the submission on an initial 403", async () => {
    mockGet.mockResolvedValue(error("SVC_403"));
    render(<QuizSubmissionReviewClient quizId="quiz-1" submissionId="submission-1" />);

    expect(await screen.findByText("d1Routes.submission.accessDenied")).toBeTruthy();
    expect(screen.getByRole("link", { name: "d1Routes.submission.backToQueue" })).toBeTruthy();
    expect(screen.queryByDisplayValue("1")).toBeNull();
    expect(screen.queryByText("Quiz")).toBeNull();
  });

  it("keeps an initial 404 as not-found rather than a retryable transport error", async () => {
    mockGet.mockResolvedValue(error("SVC_404"));
    render(<QuizSubmissionReviewClient quizId="quiz-1" submissionId="submission-1" />);

    expect(await screen.findByText("common.states.notFoundTitle")).toBeTruthy();
    expect(screen.queryByDisplayValue("1")).toBeNull();
  });

  it.each([
    ["SVC_400", undefined, "common.validation.saveFailed"],
    ["SVC_409", { body: { error: "idempotency_key_conflict" } }, "d1Routes.submission.idempotencyConflict"],
    ["SVC_409", { body: { error: "submission_not_pending" } }, "d1Routes.submission.gradedElsewhere"],
    ["SVC_409", { body: { error: "question_set_changed" } }, "d1Routes.submission.questionSetChanged"],
    ["VERSION_CONFLICT", undefined, "d1Routes.submission.refreshRequired"],
    ["SVC_428", undefined, "d1Routes.submission.refreshRequired"],
    ["SERVICE_UNREACHABLE", undefined, "common.states.errorBody"],
  ] as const)("renders recovery for %s", async (code, details, message) => {
    mockReview.mockResolvedValue(error(code, details));
    render(<QuizSubmissionReviewClient quizId="quiz-1" submissionId="submission-1" />);
    await screen.findByDisplayValue("1");
    fireEvent.click(screen.getByRole("button", { name: "common.actions.save" }));
    await waitFor(() => expect(screen.getAllByText(message).length).toBeGreaterThan(0));
  });

  it("clears the record UI for access denial and not found", async () => {
    for (const [code, title] of [["SVC_403", "d1Routes.submission.accessDenied"], ["SVC_404", "common.states.notFoundTitle"]] as const) {
      mockGet.mockResolvedValue({ status: "success", data: detail });
      mockReview.mockResolvedValue(error(code));
      const view = render(<QuizSubmissionReviewClient quizId="quiz-1" submissionId="submission-1" />);
      await screen.findByDisplayValue("1");
      fireEvent.click(screen.getByRole("button", { name: "common.actions.save" }));
      await screen.findByText(title);
      expect(screen.queryByDisplayValue("1")).toBeNull();
      view.unmount();
    }
  });

  it("reuses key and version for an unchanged network retry, then rotates after editing", async () => {
    mockReview
      .mockResolvedValueOnce(error("SERVICE_UNREACHABLE"))
      .mockResolvedValueOnce(error("SERVICE_UNREACHABLE"))
      .mockResolvedValueOnce({ status: "success", data: { submission: { ...detail.submission, status: "graded" }, version: "version-2", deduped: false } });
    render(<QuizSubmissionReviewClient quizId="quiz-1" submissionId="submission-1" />);
    const input = await screen.findByDisplayValue("1");
    fireEvent.click(screen.getByRole("button", { name: "common.actions.save" }));
    await screen.findByText("common.states.errorBody");
    fireEvent.click(screen.getByRole("button", { name: "common.actions.save" }));
    await waitFor(() => expect(mockReview).toHaveBeenCalledTimes(2));
    const firstOptions = mockReview.mock.calls[0][3];
    const secondOptions = mockReview.mock.calls[1][3];
    expect(secondOptions).toEqual(firstOptions);
    fireEvent.change(input, { target: { value: "2" } });
    fireEvent.click(screen.getByRole("button", { name: "common.actions.save" }));
    await waitFor(() => expect(mockReview).toHaveBeenCalledTimes(3));
    expect(mockReview.mock.calls[2][3].idempotencyKey).not.toBe(firstOptions.idempotencyKey);
  });

  it("keeps the successful receipt read-only when the follow-up refresh fails", async () => {
    mockGet
      .mockResolvedValueOnce({ status: "success", data: detail })
      .mockResolvedValueOnce(error("SERVICE_UNREACHABLE"))
      .mockResolvedValueOnce({ status: "success", data: { ...detail, submission: { ...detail.submission, status: "graded" }, version: "version-2" } });
    render(<QuizSubmissionReviewClient quizId="quiz-1" submissionId="submission-1" />);
    await screen.findByDisplayValue("1");
    fireEvent.click(screen.getByRole("button", { name: "common.actions.save" }));

    await screen.findByText("d1Routes.submission.savedRefreshFailed");
    expect((screen.getByDisplayValue("1") as HTMLInputElement).disabled).toBe(true);
    expect(screen.queryByRole("button", { name: "common.actions.save" })).toBeNull();
    expect(screen.getByRole("button", { name: "common.actions.tryAgain" })).not.toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "common.actions.tryAgain" }));
    await waitFor(() => expect(mockGet).toHaveBeenCalledTimes(3));
    expect(mockReview).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole("button", { name: "common.actions.save" })).toBeNull();
  });

  it("does not show generic failure copy for successful graded reads", async () => {
    const gradedDetail = {
      ...detail,
      submission: { ...detail.submission, status: "graded", gradedAt: "2026-10-01T00:01:00Z" },
      canReview: false,
      reviewBlockedReason: "submission_not_pending",
      version: "version-2",
    };
    mockGet
      .mockResolvedValueOnce({ status: "success", data: detail })
      .mockResolvedValueOnce({ status: "success", data: gradedDetail })
      .mockResolvedValueOnce({ status: "success", data: gradedDetail })
      .mockResolvedValueOnce({ status: "success", data: gradedDetail });
    render(<QuizSubmissionReviewClient quizId="quiz-1" submissionId="submission-1" />);
    await screen.findByDisplayValue("1");
    fireEvent.click(screen.getByRole("button", { name: "common.actions.save" }));

    await screen.findByText("d1Routes.submission.alreadyGraded");
    expect(screen.queryByText("common.states.errorBody")).toBeNull();
    expect(screen.queryByText("d1Routes.submission.savedRefreshFailed")).toBeNull();
    expect(screen.queryByRole("button", { name: "common.actions.save" })).toBeNull();
  });
});
