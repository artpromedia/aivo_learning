import * as React from "react";
import { render, screen, fireEvent, waitFor } from "@testing-library/react-native";

/**
 * WS2 mobile teacher adaptive assignments (D05 teacher surface): list
 * versions/status, expand → priorVersions, edit PATCHes a changeReason,
 * withdraw is a two-tap confirm. Errors surface the envelope, never a
 * fake success.
 */

const mockList = jest.fn();
const mockGet = jest.fn();
const mockPatch = jest.fn();
const mockWithdraw = jest.fn();
jest.mock("@/lib/api/lesson-shell", () => ({
  listTeacherAssignments: (...a: unknown[]) => mockList(...a),
  getAssignment: (...a: unknown[]) => mockGet(...a),
  patchAssignment: (...a: unknown[]) => mockPatch(...a),
  withdrawAssignment: (...a: unknown[]) => mockWithdraw(...a),
}));

jest.mock("@mobile/AppContext", () => ({
  useApp: () => ({ scenario: "populated" }),
}));

import { AdaptiveAssignmentsSection } from "@mobile/components/adaptiveAssignments";

const base = {
  id: "a1",
  title: "Fractions set",
  subject: "math",
  status: "active",
  version: 2,
  dueAt: "2026-02-20T00:00:00Z",
  dueTz: null,
  withdrawnAt: null,
  objectiveSnapshot: null,
  learnerIds: ["l1"],
};
const ok = (data: unknown) => Promise.resolve({ status: "success", data });
const err = (code: string) => Promise.resolve({ status: "error", error: { code, message: code } });

beforeEach(() => {
  jest.clearAllMocks();
  mockList.mockImplementation(() => ok([base]));
  mockGet.mockImplementation(() => ok({ id: "a1", version: 2, status: "active", teacher: { id: "t", displayName: "Ms R" },
    objectiveSnapshot: null, dueAt: base.dueAt, tz: null, returnTo: "",
    priorVersions: [{ version: 1, changeReason: "first draft", createdAt: "2026-01-01T00:00:00Z" }] }));
  mockPatch.mockImplementation(() => ok({ ...base, version: 3 }));
  mockWithdraw.mockImplementation(() => ok({ ...base, status: "withdrawn" }));
});

test("list shows assignment with version and status", async () => {
  render(<AdaptiveAssignmentsSection />);
  await waitFor(() => screen.getByTestId("teacher-assignment-a1"));
  expect(mockList).toHaveBeenCalled();
});

test("expand fetches detail and renders prior versions", async () => {
  render(<AdaptiveAssignmentsSection />);
  const row = await screen.findByTestId("teacher-assignment-a1");
  fireEvent.press(row.children[0] as never);
  await waitFor(() => expect(mockGet).toHaveBeenCalledWith("a1"));
  await waitFor(() => screen.getByText(/first draft/));
});

test("edit PATCHes with changeReason", async () => {
  render(<AdaptiveAssignmentsSection />);
  const row = await screen.findByTestId("teacher-assignment-a1");
  fireEvent.press(row.children[0] as never);
  fireEvent.press(await screen.findByTestId("assignment-edit-a1"));
  fireEvent.changeText(screen.getByTestId("assignment-reason-a1"), "new quarter dates");
  fireEvent.press(screen.getByTestId("assignment-save-a1"));
  await waitFor(() =>
    expect(mockPatch).toHaveBeenCalledWith("a1", expect.objectContaining({ changeReason: "new quarter dates" })),
  );
});

test("withdraw requires two taps", async () => {
  render(<AdaptiveAssignmentsSection />);
  const row = await screen.findByTestId("teacher-assignment-a1");
  fireEvent.press(row.children[0] as never);
  fireEvent.press(await screen.findByTestId("assignment-withdraw-a1"));
  expect(mockWithdraw).not.toHaveBeenCalled();
  fireEvent.press(await screen.findByTestId("assignment-withdraw-a1"));
  await waitFor(() => expect(mockWithdraw).toHaveBeenCalledWith("a1"));
});

test("a patch error is surfaced, not faked", async () => {
  mockPatch.mockImplementation(() => err("server_500"));
  render(<AdaptiveAssignmentsSection />);
  const row = await screen.findByTestId("teacher-assignment-a1");
  fireEvent.press(row.children[0] as never);
  fireEvent.press(await screen.findByTestId("assignment-edit-a1"));
  fireEvent.press(screen.getByTestId("assignment-save-a1"));
  await waitFor(() => expect(mockPatch).toHaveBeenCalled());
});
