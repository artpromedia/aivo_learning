import { fireEvent, render, screen } from "@testing-library/react-native";

let mockRequests: unknown;
const mockReload = jest.fn();
jest.mock("@mobile/AppContext", () => ({
  useApp: () => ({ activeLearnerId: "learner-1", role: "parent" }),
  useSessionUserId: () => "adult-1",
}));
jest.mock("@/hooks/useSupportRequests", () => ({
  useSupportRequests: () => mockRequests,
}));

import { ParentSupportRequests } from "@mobile/screens/ParentSupportRequests";

test("ParentSupportRequests renders shares and permission-denied state", () => {
  mockRequests = {
    entries: { "learner-1": { state: "ready", shares: [{
      id: "share-1",
      ackStatus: "pending",
      preview: { strengths: [{ key: "curiosity" }], preferences: [], usefulSupports: [], requests: [] },
    }] } },
    reload: mockReload,
    acknowledge: jest.fn(),
    ackState: () => "idle",
    loading: false,
    acknowledging: false,
  };
  render(<ParentSupportRequests />);
  expect(screen.getByText("curiosity")).toBeTruthy();

  mockRequests = {
    ...mockRequests,
    entries: { "learner-1": { state: "denied", shares: [] } },
  };
  render(<ParentSupportRequests />);
  expect(screen.getByText("You do not have permission to view this information.")).toBeTruthy();
});

test("ParentSupportRequests retries unavailable reads", () => {
  mockRequests = {
    entries: { "learner-1": { state: "unavailable", shares: [] } },
    reload: mockReload,
    acknowledge: jest.fn(),
    ackState: () => "idle",
    loading: false,
    acknowledging: false,
  };
  render(<ParentSupportRequests />);
  fireEvent.press(screen.getByRole("button", { name: "Retry" }));
  expect(mockReload).toHaveBeenCalled();
});
