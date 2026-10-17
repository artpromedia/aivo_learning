import * as React from "react";
import { render, screen, waitFor } from "@testing-library/react-native";

const mockGetCorrectionExplanation = jest.fn();
const mockIntent = {
  screen: "correction-notice",
  params: { learnerId: "learner-1", incidentId: "incident-1" },
};

jest.mock("@/lib/api", () => ({
  getCorrectionExplanation: (...args: unknown[]) =>
    mockGetCorrectionExplanation(...args),
}));

jest.mock("@mobile/AppContext", () => ({
  useApp: () => ({ intent: mockIntent }),
  useRouteIntent: (screenId: string) =>
    mockIntent.screen === screenId ? mockIntent : null,
}));

import { CorrectionNotice } from "@mobile/screens/CorrectionNotice";

beforeEach(() => {
  mockGetCorrectionExplanation.mockReset();
});

test("renders localized outcome labels and only valid paired percentages", async () => {
  mockGetCorrectionExplanation.mockResolvedValue({
    status: "success",
    data: {
      incidentId: "incident-1",
      learnerId: "learner-1",
      affected: true,
      status: "closed",
      summary: "A scoring key was corrected.",
      skills: [
        { outcome: "recomputed", before: 0.4, after: 0.6 },
        {
          outcome: "review_required",
          before: { score: "private" },
          after: ["private"],
        },
        { outcome: "retracted", before: 1.1, after: 0.1 },
        { outcome: "future_outcome", before: null, after: null },
      ],
      humanReviewPending: true,
      asOf: "2026-09-10T10:04:00.000Z",
    },
  });

  render(<CorrectionNotice />);

  await waitFor(() =>
    expect(screen.getByText("Skill estimate updated")).toBeTruthy(),
  );
  expect(mockGetCorrectionExplanation).toHaveBeenCalledWith(
    "incident-1",
    "learner-1",
  );
  expect(screen.getByText("40%")).toBeTruthy();
  expect(screen.getByText("60%")).toBeTruthy();
  expect(screen.getByText("Being reviewed by a specialist")).toBeTruthy();
  expect(screen.getByText("Updated")).toBeTruthy();
  expect(screen.queryByText(/\{/)).toBeNull();
  expect(screen.getByText(/Saved work is kept/)).toBeTruthy();
  expect(screen.getAllByText("Before")).toHaveLength(1);
});

test("a 403 renders generic not-available copy without exposing the incident", async () => {
  mockGetCorrectionExplanation.mockResolvedValue({
    status: "error",
    error: { code: "SVC_403", message: "Forbidden" },
  });

  render(<CorrectionNotice />);

  await waitFor(() =>
    expect(screen.getByText("This update is not available.")).toBeTruthy(),
  );
  expect(screen.queryByText("incident-1")).toBeNull();
});

test("a 404 and service failures use their dedicated states", async () => {
  mockGetCorrectionExplanation.mockResolvedValue({
    status: "error",
    error: { code: "SVC_404", message: "Not found" },
  });
  const missing = render(<CorrectionNotice />);
  await waitFor(() =>
    expect(screen.getByText("This learning update could not be found.")).toBeTruthy(),
  );

  missing.unmount();
  mockGetCorrectionExplanation.mockResolvedValue({
    status: "error",
    error: { code: "SERVICE_UNREACHABLE", message: "Unavailable" },
  });
  render(<CorrectionNotice />);
  await waitFor(() =>
    expect(
      screen.getByText(/trouble loading this update/i),
    ).toBeTruthy(),
  );
});
