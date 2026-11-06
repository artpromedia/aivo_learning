import { fireEvent, render, screen, waitFor } from "@testing-library/react-native";

let mockLearnerResult: unknown;
const mockReload = jest.fn();
const mockGoBack = jest.fn();
const mockNavigate = jest.fn();
const mockUpdate = jest.fn();
jest.mock("@mobile/useData", () => ({ useData: () => mockLearnerResult }));
jest.mock("@mobile/shared", () => ({
  api: { getLearner: jest.fn(), updateLearner: (...a: unknown[]) => mockUpdate(...a), getParentOnboardingContext: jest.fn(), suggestLearnerGrade: jest.fn() },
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

test("EditLearner prefills the exact grade and saves it without a date of birth when none is entered", async () => {
  mockUpdate.mockResolvedValue({ status: "success", data: { success: true } });
  mockLearnerResult = {
    status: "success",
    data: { id: "learner-1", firstName: "Ada", gradeBand: "g35", gradeLevel: "Grade 4", needsDateOfBirth: true },
    reload: mockReload,
  };
  render(<EditLearner />);
  expect(
    screen.getByText("Add the date of birth so we can suggest the right grade and apply age-based protections."),
  ).toBeTruthy();
  expect(screen.getByTestId("onboarding-grade-4").props.accessibilityState).toMatchObject({ checked: true });
  fireEvent.press(screen.getByRole("button", { name: "Save changes" }));
  await waitFor(() => expect(mockUpdate).toHaveBeenCalledWith("learner-1", { name: "Ada", gradeLevel: "Grade 4" }));
});
