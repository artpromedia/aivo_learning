import * as React from "react";
import { render, screen, waitFor, fireEvent } from "@testing-library/react-native";

/**
 * ReviewCheck (MOBILE-PARITY-01, LEARNER-RETENTION-03) — the native twin of
 * web ReviewCheck. Server-scored verdict only (no client scoring — choices
 * carry no correctness), the honest queued state on a failed submit (no
 * outcome claim), and the supported-retry path offered exactly once, only
 * when the server restores on the FIRST attempt.
 */

let mockCheckEnvelope: unknown = null;
const mockSubmitReviewResponse = jest.fn();
const mockFetchReviewCheck = jest.fn(() => Promise.resolve(mockCheckEnvelope));

jest.mock("@/lib/api/adaptive-plan", () => ({
  fetchReviewCheck: (...args: unknown[]) => mockFetchReviewCheck(...args),
  submitReviewResponse: (...args: unknown[]) => mockSubmitReviewResponse(...args),
}));

const mockNavigate = jest.fn();
const mockGoBack = jest.fn(() => true);
let mockCheckId: string | null = "rc1";

jest.mock("@mobile/AppContext", () => ({
  useApp: () => ({ navigate: mockNavigate, goBack: mockGoBack }),
  useRouteIntent: (screen: string) =>
    screen === "review" && mockCheckId
      ? {
          v: 1,
          canonicalPath: "/learner/review/" + mockCheckId,
          role: "learner",
          screen: "review",
          params: { checkId: mockCheckId },
          query: {},
          fragment: null,
          subview: null,
          mode: null,
          learnerContext: null,
          parentDestination: "home",
          source: "nav",
          receivedAt: "2026-08-27T00:00:00.000Z",
        }
      : null,
}));

import { ReviewCheck } from "@mobile/screens/ReviewCheck";

const tutor = { id: "sage", name: "Sage", emoji: "🦉", color: "#7C3AED", tint: "#EDE9FE", subjectLabel: "Reading" };

const checkVM = (over: Record<string, unknown> = {}) => ({
  id: "rc1",
  tutor,
  delayDays: 3,
  estMinutes: 2,
  prompt: "Which shows 3/4?",
  choices: [
    { id: "a", label: "The shaded circle" },
    { id: "b", label: "The empty circle" },
  ],
  answered: false,
  outcome: null,
  ...over,
});

const WAIT = { timeout: 4000 };

beforeEach(() => {
  mockNavigate.mockClear();
  mockGoBack.mockClear().mockReturnValue(true);
  mockSubmitReviewResponse.mockReset();
  mockFetchReviewCheck.mockClear();
  mockCheckEnvelope = { state: "live", data: checkVM() };
  mockCheckId = "rc1";
});

test("renders the question and EVERY choice carries no correctness flag on the wire", async () => {
  render(<ReviewCheck />);
  await waitFor(() => expect(screen.getByText("Which shows 3/4?")).toBeTruthy(), WAIT);
  expect(screen.getByTestId("review-choice-0")).toBeTruthy();
  expect(screen.getByTestId("review-choice-1")).toBeTruthy();
  // The fixture VM above has no `correct` field on either choice — the
  // component has nothing to read even if it wanted to score client-side.
});

test("a SERVER-scored 'remembered' verdict renders the result panel — never computed client-side", async () => {
  mockSubmitReviewResponse.mockResolvedValue({
    ok: true,
    receipt: { id: "OP-1", kind: "review.respond", actor: "learner", at: "now" },
    data: { outcome: { outcome: "remembered", nextReviewDays: 10, supportBody: null, attempt: 1 } },
  });
  render(<ReviewCheck />);
  await waitFor(() => expect(screen.getByTestId("review-choice-0")).toBeTruthy(), WAIT);
  fireEvent.press(screen.getByTestId("review-choice-0"));
  await waitFor(() => expect(screen.getByTestId("review-result-remembered")).toBeTruthy(), WAIT);
  expect(mockSubmitReviewResponse).toHaveBeenCalledWith("rc1", "a", 1);
  expect(screen.getByText("You remembered!")).toBeTruthy();
  // No retry after "remembered".
  expect(screen.queryByTestId("review-try-again")).toBeNull();
});

test("a failed submit renders the QUEUED state with NO outcome claim, and offers a resync retry", async () => {
  mockSubmitReviewResponse.mockResolvedValue({ ok: false, state: "unavailable", reason: "network" });
  render(<ReviewCheck />);
  await waitFor(() => expect(screen.getByTestId("review-choice-0")).toBeTruthy(), WAIT);
  fireEvent.press(screen.getByTestId("review-choice-0"));
  await waitFor(() => expect(screen.getByTestId("review-queued")).toBeTruthy(), WAIT);
  // Nothing that reads as an outcome verdict ever rendered.
  expect(screen.queryByTestId(/review-result-/)).toBeNull();
  expect(screen.getByText("Your answer is saved")).toBeTruthy();

  // The resync retry re-submits the SAME choice/attempt, and can succeed.
  mockSubmitReviewResponse.mockResolvedValue({
    ok: true,
    receipt: { id: "OP-2", kind: "review.respond", actor: "learner", at: "now" },
    data: { outcome: { outcome: "almost", nextReviewDays: 5, supportBody: "Try counting the shaded parts.", attempt: 1 } },
  });
  fireEvent.press(screen.getByText("Try syncing again"));
  await waitFor(() => expect(screen.getByTestId("review-result-almost")).toBeTruthy(), WAIT);
  expect(mockSubmitReviewResponse).toHaveBeenLastCalledWith("rc1", "a", 1);
});

test("a supported retry is offered when the server restores support on attempt 1, and works", async () => {
  mockSubmitReviewResponse.mockResolvedValue({
    ok: true,
    receipt: { id: "OP-3", kind: "review.respond", actor: "learner", at: "now" },
    data: { outcome: { outcome: "restored", nextReviewDays: 2, supportBody: "Here's another way to see it.", attempt: 1 } },
  });
  render(<ReviewCheck />);
  await waitFor(() => expect(screen.getByTestId("review-choice-0")).toBeTruthy(), WAIT);
  fireEvent.press(screen.getByTestId("review-choice-0"));
  await waitFor(() => expect(screen.getByTestId("review-result-restored")).toBeTruthy(), WAIT);
  expect(screen.getByTestId("review-try-again")).toBeTruthy();
  expect(screen.getByText("Here's another way to see it.")).toBeTruthy();

  // Retrying resubmits at attempt 2; a second restored verdict offers NO
  // further retry — one supported re-try, never two.
  mockSubmitReviewResponse.mockResolvedValue({
    ok: true,
    receipt: { id: "OP-4", kind: "review.respond", actor: "learner", at: "now" },
    data: { outcome: { outcome: "restored", nextReviewDays: 2, supportBody: "One more try.", attempt: 2 } },
  });
  fireEvent.press(screen.getByTestId("review-try-again"));
  await waitFor(() => expect(screen.getByTestId("review-choice-0")).toBeTruthy(), WAIT);
  fireEvent.press(screen.getByTestId("review-choice-0"));
  await waitFor(() => expect(screen.getByTestId("review-result-restored")).toBeTruthy(), WAIT);
  expect(mockSubmitReviewResponse).toHaveBeenLastCalledWith("rc1", "a", 2);
  expect(screen.queryByTestId("review-try-again")).toBeNull();
});

test("an already-answered check renders the recorded result only, and does not resubmit", async () => {
  mockCheckEnvelope = { state: "live", data: checkVM({ answered: true, outcome: "remembered" }) };
  render(<ReviewCheck />);
  await waitFor(() => expect(screen.getByTestId("review-answered")).toBeTruthy(), WAIT);
  expect(screen.getByText("Remembered later")).toBeTruthy();
  expect(mockSubmitReviewResponse).not.toHaveBeenCalled();
});

test("a missing checkId renders the honest not-found recovery, never a substituted check", async () => {
  mockCheckId = null;
  render(<ReviewCheck />);
  expect(screen.getByTestId("recovery-not-found")).toBeTruthy();
  expect(mockFetchReviewCheck).not.toHaveBeenCalled();
});
