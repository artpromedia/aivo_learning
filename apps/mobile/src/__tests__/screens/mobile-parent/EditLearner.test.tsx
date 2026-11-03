import { fireEvent, render, screen } from "@testing-library/react-native";

let mockLearnerResult: unknown;
const mockReload = jest.fn();
const mockGoBack = jest.fn();
const mockNavigate = jest.fn();
jest.mock("@mobile/useData", () => ({ useData: () => mockLearnerResult }));
jest.mock("@mobile/shared", () => ({
  api: { getLearner: jest.fn(), updateLearner: jest.fn() },
}));
jest.mock("@mobile/AppContext", () => ({
  useApp: () => ({
    detail: { id: "learner-1" },
    goBack: mockGoBack,
    canGoBack: false,
    navigate: mockNavigate,
    setDetail: jest.fn(),
  }),
  useRouteIntent: () => ({ params: { learnerId: "learner-1" } }),
}));
jest.mock("@mobile/components/NavChromeBits", () => ({ useUnsavedChanges: jest.fn() }));

import { EditLearner } from "@mobile/screens/EditLearner";

test("EditLearner renders the seeded form and retries load failures", () => {
  mockLearnerResult = {
    status: "success",
    data: { id: "learner-1", firstName: "Ada", gradeBand: "g35" },
    reload: mockReload,
  };
  const { rerender } = render(<EditLearner />);
  expect(screen.getByLabelText("First name")).toBeTruthy();

  mockLearnerResult = { status: "error", error: { code: "MOCK_5XX" }, reload: mockReload };
  rerender(<EditLearner />);
  fireEvent.press(screen.getByRole("button", { name: "Retry" }));
  expect(mockReload).toHaveBeenCalled();
});

test("EditLearner shows permission failures instead of an empty form", () => {
  mockLearnerResult = { status: "error", error: { code: "FORBIDDEN" }, reload: mockReload };
  render(<EditLearner />);
  expect(screen.getByText("You do not have permission to view this information.")).toBeTruthy();
});
