import { fireEvent, render, screen } from "@testing-library/react-native";

const mockSetScreen = jest.fn();
jest.mock("@mobile/AppContext", () => ({
  useApp: () => ({ detail: null, setScreen: mockSetScreen }),
  useLearnerApiId: () => "",
  useRouteIntent: () => ({ params: { learnerId: "outside-roster" } }),
}));
jest.mock("@mobile/components/LearnerPicker", () => ({
  useGuardianLearners: () => ({ list: [], loading: false }),
}));
jest.mock("@mobile/useData", () => ({
  useData: (_fetcher: unknown, _deps: unknown[], empty: unknown) => ({
    status: "success",
    data: empty === null ? null : undefined,
    reload: jest.fn(),
  }),
  present: (data: unknown) => Promise.resolve({ status: "success", data }),
}));
jest.mock("@mobile/lib/offline", () => ({
  learningProfileCache: { put: jest.fn(), remove: jest.fn(), get: jest.fn() },
  learningProfileAckOutbox: { enqueue: jest.fn() },
  flushLearningProfileAcks: jest.fn(),
  startOutboxAutoFlush: jest.fn(),
}));

import { LearningProfile } from "@mobile/screens/LearningProfile";

test("LearningProfile rejects an off-roster deep link without showing an empty profile", () => {
  render(<LearningProfile />);
  expect(screen.getByText("This link is for a learner you don't have access to")).toBeTruthy();
  fireEvent.press(screen.getByRole("button"));
  expect(mockSetScreen).toHaveBeenCalledWith("learners");
});
