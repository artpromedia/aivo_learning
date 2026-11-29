import { fireEvent, render, screen, within } from "@testing-library/react-native";

let mockResult: unknown;
const reload = jest.fn();
jest.mock("@mobile/useData", () => ({ useData: () => mockResult }));
jest.mock("@mobile/AppContext", () => ({
  useRouteIntent: () => ({ params: { learnerId: "learner-1" } }),
}));

import { ParentClasswork } from "@mobile/screens/ParentClasswork";

test("ParentClasswork renders classwork statuses and exposes retry after a read error", () => {
  mockResult = {
    status: "success",
    data: {
      updatedAt: "2026-01-01T12:00:00.000Z",
      entries: [{
        id: "classwork-1",
        title: "Fractions practice",
        courseName: "Math",
        sourceStatus: "TURNED_IN",
        practiceStatus: "COMPLETE",
      }],
    },
    reload,
  };
  render(<ParentClasswork />);
  expect(screen.getByTestId("parent-classwork-list")).toBeTruthy();
  expect(screen.getByText("Fractions practice")).toBeTruthy();

  mockResult = { status: "error", error: { code: "MOCK_5XX" }, reload };
  render(<ParentClasswork />);
  fireEvent.press(screen.getByRole("button", { name: "Retry" }));
  expect(reload).toHaveBeenCalled();
});

test("ParentClasswork only shows empty after a successful empty response", () => {
  mockResult = { status: "success", data: { entries: [] }, reload };
  render(<ParentClasswork />);
  expect(within(screen.getByTestId("parent-classwork-state")).getByText("No records")).toBeTruthy();
  expect(screen.queryByTestId("parent-classwork-list")).toBeNull();
});

test("ParentClasswork offers retry when the service returns no response", () => {
  reload.mockClear();
  mockResult = { status: "error", error: { code: "SERVICE_UNREACHABLE" }, reload };
  render(<ParentClasswork />);
  const result = within(screen.getByTestId("parent-classwork-state"));
  expect(result.getByText("Unavailable")).toBeTruthy();
  expect(result.queryByText("No records")).toBeNull();
  fireEvent.press(result.getByRole("button", { name: "Retry" }));
  expect(reload).toHaveBeenCalled();
});
