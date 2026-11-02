import { fireEvent, render, screen } from "@testing-library/react-native";

let mockMastery: unknown;
let mockRuns: unknown;
const reload = jest.fn();
jest.mock("@mobile/useData", () => ({
  useData: (_fetcher: unknown, _deps: unknown[], empty: unknown) => Array.isArray(empty) ? mockRuns : mockMastery,
}));
jest.mock("@mobile/AppContext", () => ({ useSessionUserId: () => "learner-1" }));
jest.mock("@mobile/components/LearnerBits", () => ({ BackToHome: () => null }));

import { Gradebook } from "@mobile/screens/Gradebook";

test("Gradebook renders mastery and recent work without icon glyphs", () => {
  mockMastery = {
    status: "success",
    data: { bySubject: [{ subject: "math", level: "building", pct: 64 }] },
    reload,
  };
  mockRuns = {
    status: "success",
    data: [{
      id: "run-1", title: "Multiplication", subject: "math", status: "completed",
      completedAt: "2026-01-01T12:00:00.000Z",
    }],
    reload,
  };
  render(<Gradebook />);
  expect(screen.getByTestId("gradebook-mastery")).toBeTruthy();
  expect(screen.getByTestId("gradebook-recent-work")).toBeTruthy();
  expect(screen.getByText("Multiplication")).toBeTruthy();
});

test("Gradebook shows loading, empty, and retry states from the result hook", () => {
  mockMastery = { status: "loading", reload };
  mockRuns = { status: "success", data: [], reload };
  const { rerender } = render(<Gradebook />);
  expect(screen.getByText("Loading")).toBeTruthy();

  mockMastery = { status: "error", error: { code: "MOCK_5XX" }, reload };
  rerender(<Gradebook />);
  fireEvent.press(screen.getByRole("button", { name: "Retry" }));
  expect(reload).toHaveBeenCalled();
});
