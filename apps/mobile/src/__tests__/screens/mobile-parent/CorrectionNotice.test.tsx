import { fireEvent, render, screen } from "@testing-library/react-native";

let mockResult: unknown;
const mockReload = jest.fn();
jest.mock("@mobile/shared", () => ({
  api: { getCorrectionExplanation: jest.fn() },
  useResult: () => mockResult,
}));
jest.mock("@mobile/AppContext", () => ({
  useRouteIntent: () => ({ params: { learnerId: "learner-1", incidentId: "incident-1" } }),
}));

import { CorrectionNotice } from "@mobile/screens/CorrectionNotice";

test("CorrectionNotice renders the correction summary and retains its test ID", () => {
  mockResult = {
    status: "success",
    data: {
      summary: "A score was updated after review.",
      affected: true,
      skills: [{ outcome: "recomputed", before: 0.4, after: 0.8 }],
      humanReviewPending: false,
      asOf: "2026-01-01T12:00:00.000Z",
    },
    reload: mockReload,
  };
  render(<CorrectionNotice />);
  expect(screen.getByTestId("correction-notice-root")).toBeTruthy();
  expect(screen.getByText("A score was updated after review.")).toBeTruthy();
});

test("CorrectionNotice distinguishes permission from a retryable service error", () => {
  mockResult = { status: "error", error: { code: "SVC_403" }, reload: mockReload };
  const { rerender } = render(<CorrectionNotice />);
  expect(screen.getByText("You do not have permission to view this information.")).toBeTruthy();

  mockResult = { status: "error", error: { code: "MOCK_5XX" }, reload: mockReload };
  rerender(<CorrectionNotice />);
  fireEvent.press(screen.getByRole("button", { name: "Retry" }));
  expect(mockReload).toHaveBeenCalled();
});
