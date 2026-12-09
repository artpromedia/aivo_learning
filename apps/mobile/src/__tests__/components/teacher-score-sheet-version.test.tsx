import * as React from "react";
import { fireEvent, render, waitFor } from "@testing-library/react-native";
import { TeacherAssignments } from "@mobile/screens/TeacherAssignments";

const mockSave = jest.fn();
const mockReload = jest.fn();
jest.mock("@mobile/AppContext", () => ({
  useApp: () => ({
    role: "teacher", scenario: "populated", currentUser: { userId: "staff-1", role: "teacher", tenantId: "tenant-1" },
    registerNavGuard: () => () => {}, setNavConfirm: jest.fn(),
  }),
  useRouteIntent: () => null,
  useSessionTenantId: () => "tenant-1",
}));
jest.mock("@mobile/components/adaptiveAssignments", () => ({ AdaptiveAssignmentsSection: () => null }));
jest.mock("@mobile/shared", () => {
  const actual = jest.requireActual("@mobile/shared");
  const ok = (data: unknown) => Promise.resolve({ status: "success", data });
  const assignment = { id: "asg", title: "Unit 1", maxPoints: 20, scoredCount: 1 };
  return { ...actual, api: { ...actual.api,
    listGradeCategories: () => ok([]),
    listGradeAssignments: () => ok([assignment]),
    getPointsGradebook: () => ok({ categories: [], learners: [] }),
    getGradePolicy: () => ok({ weightMode: "relative", source: "default" }),
    getAssignmentScores: () => {
      mockReload();
      return ok({
        assignment: { ...assignment, scoreVersion: "sheet-v1" },
        scores: [{ learnerId: "sam", name: "Sam", pointsEarned: 15, notes: "Review fractions" }],
      });
    },
    saveAssignmentScores: (...args: unknown[]) => mockSave(...args),
  } };
});

test("score entry sends the opened sheet version, clears feedback explicitly and keeps drafts on a partial receipt", async () => {
  mockSave.mockResolvedValueOnce({ status: "success", data: { saved: 0 } });
  const ui = render(<TeacherAssignments />);
  fireEvent.press(await ui.findByText(/Enter scores/i));
  fireEvent.changeText(await ui.findByDisplayValue("15"), "18");
  fireEvent.changeText(ui.getByDisplayValue("Review fractions"), "");
  fireEvent.press(ui.getByText("Save scores"));
  await waitFor(() => expect(mockSave).toHaveBeenCalledWith(
    "asg", [{ learnerId: "sam", pointsEarned: 18, notes: null }], { ifMatch: "sheet-v1" },
  ));
  expect(mockReload).toHaveBeenCalledTimes(1);
  expect(ui.getByDisplayValue("18")).toBeTruthy();
});
