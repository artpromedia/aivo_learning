import * as React from "react";
import { fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import { mockAppState, mockUseData, resetTestState } from "./test-utils";
import { api } from "@mobile/shared";
import { CaregiverTasks } from "@mobile/screens/CaregiverTasks";

jest.mock("@mobile/useData", () => ({
  useData: (...args: unknown[]) => require("./test-utils").mockUseData(...args),
}));
jest.mock("@mobile/AppContext", () => ({
  useApp: () => require("./test-utils").mockAppState,
  useRouteIntent: () => ({ params: { requestId: "task-1", learnerId: "child" } }),
}));
jest.mock("@mobile/i18n", () => ({
  useTranslations: () => (key: string) => key,
  useLocale: () => ({ locale: "en", layoutDirection: "ltr" }),
}));
jest.mock("@mobile/shared", () => ({
  ...jest.requireActual("@mobile/shared"),
  api: { createObservation: jest.fn(), completeTaskRequest: jest.fn() },
}));

const request = { id: "task-1", learnerId: "child", status: "REQUESTED", kind: "observation_requested", note: "Private prompt" };
const feed = {
  coverage: [{ kind: "observation_requested", verdict: "available" }],
  tasks: [{ id: "card", learnerId: "child", subjectId: "task-1", kind: "observation_requested" }],
};
function show(rows: unknown[]) {
  mockUseData.mockImplementation((_loader, _deps, initialData) => ({
    status: "success", data: Array.isArray(initialData) ? rows : feed, reload: jest.fn(),
  }));
  render(<CaregiverTasks />);
}
beforeEach(() => {
  resetTestState();
  mockAppState.role = "caregiver";
  jest.mocked(api.createObservation).mockReset();
  jest.mocked(api.completeTaskRequest).mockReset().mockResolvedValue({ status: "success", data: { completed: true, deduped: true } });
});

it("a stale feed cannot expose a withdrawn or unrelated request", () => {
  show([{ ...request, status: "WITHDRAWN" }]);
  expect(screen.getByTestId("caregiver-tasks-request-missing")).toBeTruthy();
  expect(screen.queryByText(/Private prompt/)).toBeNull();
  expect(screen.queryByText("sendObservation")).toBeNull();
});

it("recovers a reserved observation after losing the first response, even on a new device", async () => {
  show([{ ...request, completionEvidenceId: "observation-1", completionEvidenceKind: "observation" }]);
  fireEvent.press(screen.getByText("retryCompletion"));
  await waitFor(() => expect(screen.getByText("respondedTitle")).toBeTruthy());
  expect(api.createObservation).not.toHaveBeenCalled();
  expect(api.completeTaskRequest).toHaveBeenCalledWith("task-1", { kind: "observation", id: "observation-1" });
});

it("uses the exact request as the key for every attempt", async () => {
  jest.mocked(api.createObservation).mockResolvedValue({ status: "error" });
  show([request]);
  fireEvent.changeText(screen.getByLabelText("observationLead"), "Read on Tuesday");
  fireEvent.press(screen.getByText("sendObservation"));
  await waitFor(() => expect(screen.getByText("saveFailed")).toBeTruthy());
  expect(api.createObservation).toHaveBeenCalledWith({ learnerId: "child", taskRequestId: "task-1", notes: "Read on Tuesday" });
  expect(api.completeTaskRequest).not.toHaveBeenCalled();
});
