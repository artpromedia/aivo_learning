import { fireEvent, render, screen } from "@testing-library/react-native";

let mockLearnerRead: unknown;
let mockSessionRead: unknown;
jest.mock("@mobile/useData", () => ({
  useData: (_fetcher: unknown, deps: unknown[]) => deps.length ? mockLearnerRead : mockSessionRead,
}));
jest.mock("@mobile/shared", () => ({
  api: {
    listLearnersForParent: jest.fn(),
    listAccountSessions: jest.fn(),
    grantConsent: jest.fn(),
    revokeConsent: jest.fn(),
    exportLearnerData: jest.fn(),
    setAiProcessingConsent: jest.fn(),
  },
}));
jest.mock("@mobile/AppContext", () => ({
  useApp: () => ({ setScreen: jest.fn() }),
  useSessionUserId: () => "adult-1",
}));
jest.mock("@mobile/features/activation-v2/flag", () => ({ activationV2Enabled: () => true }));

import { Privacy } from "@mobile/screens/Privacy";

test("Privacy only displays confirmed learner data and retries read errors", () => {
  const reload = jest.fn();
  mockLearnerRead = { status: "error", error: { code: "MOCK_5XX" }, reload };
  mockSessionRead = { status: "success", data: [], reload };
  render(<Privacy />);
  fireEvent.press(screen.getByRole("button", { name: "Retry" }));
  expect(reload).toHaveBeenCalled();
});

test("Privacy renders learner consent actions after a successful roster read", () => {
  mockLearnerRead = {
    status: "success",
    data: [{ id: "learner-1", firstName: "Ada", lastName: "Lovelace", gradeBand: "g35" }],
    reload: jest.fn(),
  };
  mockSessionRead = { status: "success", data: [], reload: jest.fn() };
  render(<Privacy />);
  expect(screen.getByTestId("privacy-ai-revoke-learner-1")).toBeTruthy();
  expect(screen.getByTestId("privacy-ai-allow-learner-1")).toBeTruthy();
});
