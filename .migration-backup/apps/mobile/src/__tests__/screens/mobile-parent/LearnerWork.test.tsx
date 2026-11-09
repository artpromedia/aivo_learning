import { fireEvent, render, screen } from "@testing-library/react-native";

let mockResult: unknown;
jest.mock("@mobile/AppContext", () => ({ useApp: () => ({}) }));
jest.mock("@mobile/useData", () => ({
  useData: () => mockResult,
  present: (data: unknown) => Promise.resolve({ status: "success", data }),
}));
jest.mock("@mobile/shared", () => ({ api: { getScratchPadHistory: jest.fn() } }));
jest.mock("@mobile/i18n", () => {
  const actual = jest.requireActual("@mobile/i18n");
  return {
    ...actual,
    useTranslations: (namespace: string) => namespace === "scratchPadReview"
      ? (key: string) => key.split(".").at(-1)
      : actual.useTranslations(namespace),
  };
});
jest.mock("@mobile/components/LearnerPicker", () => ({
  LearnerSwitcher: () => null,
  useGuardianLearners: () => ({
    list: [],
    active: { id: "learner-1" },
    setActiveLearnerId: jest.fn(),
  }),
}));

import { LearnerWork } from "@mobile/screens/LearnerWork";

const reload = jest.fn();

test("LearnerWork renders populated work and preserves its accessible row label", () => {
  mockResult = {
    status: "success",
    data: {
      history: [{
        session: { id: "work-1", mode: "read-aloud", status: "done", prompt: "Read the short story" },
        latestFeedback: null,
        recognitionSummary: null,
      }],
    },
    reload,
  };
  render(<LearnerWork />);
  expect(screen.getByTestId("learner-work-list")).toBeTruthy();
  expect(screen.getByText(/Read the short story/)).toBeTruthy();
});

test("LearnerWork distinguishes loading, confirmed empty, and retryable error", () => {
  mockResult = { status: "loading", reload };
  const { rerender } = render(<LearnerWork />);
  expect(screen.getByText("Loading")).toBeTruthy();

  mockResult = { status: "success", data: { history: [] }, reload };
  rerender(<LearnerWork />);
  expect(screen.getByText("No records")).toBeTruthy();

  mockResult = { status: "error", error: { code: "MOCK_5XX" }, reload };
  rerender(<LearnerWork />);
  fireEvent.press(screen.getByRole("button", { name: "Retry" }));
  expect(reload).toHaveBeenCalled();
});
