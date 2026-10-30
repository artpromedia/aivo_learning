import * as React from "react";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import { ALL_TUTOR_KEYS } from "@aivo/billing-entitlements";
import { AVAILABILITY_STATES } from "@/lib/api/effective-availability";

const mockNavigate = jest.fn();
const mockTransport = jest.fn();
let mockLearnerId = "availability-0";
let mockIntent: any = null;
let counter = 0;

jest.mock("@mobile/AppContext", () => ({
  useApp: () => ({ navigate: mockNavigate, stageTutor: "nova", scenario: "populated" }),
  useSessionUserId: () => mockLearnerId,
  useLearnerApiId: () => mockLearnerId,
  useRouteIntent: (name: string) => mockIntent?.screen === name ? mockIntent : null,
}));
jest.mock("@mobile/speak", () => ({ speak: jest.fn(), stopSpeaking: jest.fn() }));
jest.mock("@/lib/api/wire/timeout", () => ({ READ_TIMEOUT_MS: 15000, fetchWithDeadline: (...args: unknown[]) => mockTransport(...args) }));
jest.mock("@/lib/api/tutor-readiness", () => ({ getTutorReadiness: async () => [] }));
jest.mock("@/lib/api/adaptive-learning", () => ({ listAdaptiveDomains: async () => ({ status: "success", data: { domains: [] } }) }));
jest.mock("@/lib/api/lesson-shell", () => ({
  listLessonShellTutors: async () => ({ status: "success", data: { tutors: [], homework: { slug: "homework" } } }),
}));
jest.mock("@/lib/api", () => ({
  getLearner: async () => ({ status: "success", data: { id: mockLearnerId, firstName: "Jay", age: 9, gradeBand: "3-5", functioningLevel: 1 } }),
  listTutorsForLearner: async () => ({ status: "success", data: require("@aivo/billing-entitlements").ALL_TUTOR_KEYS.map((id: string) => ({ id, name: id, subject: "math", unlocked: true, tier: "core" })) }),
  listLessonRuns: async () => ({ status: "success", data: [] }),
  getLearnerLevels: async () => ({ status: "success", data: [] }),
  getLearnerUsage: async () => ({ status: "success", data: { usageLimited: false } }),
}));

import { Tutors } from "@mobile/screens/Tutors";
import { TutorPreview } from "@mobile/screens/TutorPreview";

function wire(url: string, states: string[] = ["available"], alternatives: unknown[] = []) {
  const query = new URL(url, "https://test.invalid").searchParams;
  return {
    contract: "aivo.tutor-availability.effective.v1", learnerId: query.get("learnerId"),
    scope: { gradeBand: "3-5", responseMethod: "typed", language: query.get("language"), tutorKey: query.get("tutorKey"), objectiveId: query.get("objectiveId"), objectiveVersion: query.get("objectiveVersion"), assignmentId: query.get("assignmentId") },
    authority: { revision: "r1", issuedAt: new Date(Date.now() - 1000).toISOString(), expiresAt: new Date(Date.now() + 60000).toISOString() },
    tutors: states.map((state, i) => ({ tutorKey: ALL_TUTOR_KEYS[i], subjectId: "math", state, reasonCode: "test", objective: null, reviewedCoverage: { status: "partial", reviewedObjectives: 2, totalObjectives: 9, reviewRevision: "review-1" }, alternatives })),
  };
}
function response(body: unknown, status = 200) {
  return { kind: "response", res: { ok: status === 200, status, json: async () => body } };
}
beforeEach(() => {
  mockLearnerId = `availability-${++counter}`;
  mockIntent = { screen: "tutors", query: { all: "1" } };
  mockNavigate.mockReset();
  mockTransport.mockReset();
  mockTransport.mockImplementation(async (url: string) => response(wire(url)));
});

test("hub renders every denial and all 14 tutors, with omissions unknown and separate reviewed coverage", async () => {
  mockTransport.mockImplementation(async (url: string) => response(wire(url, [...AVAILABILITY_STATES])));
  render(<Tutors />);
  await waitFor(() => expect(screen.getByTestId(`tutors-card-${ALL_TUTOR_KEYS[0]}-availability-available`)).toBeTruthy());
  for (let i = 0; i < ALL_TUTOR_KEYS.length; i++) {
    const state = AVAILABILITY_STATES[i] ?? "unknown";
    expect(screen.getByTestId(`tutors-card-${ALL_TUTOR_KEYS[i]}-availability-${state}`)).toBeTruthy();
  }
  expect(screen.getAllByText("Reviewed: 2 of 9 goals")).toHaveLength(8);
  expect(screen.getByText("Ask a grown-up to unlock")).toBeTruthy();
});

test("404 never renders available and start remains disabled", async () => {
  mockTransport.mockResolvedValue(response(null, 404));
  const hub = render(<Tutors />);
  await waitFor(() => expect(screen.getByTestId("tutors-card-nova-availability-unknown")).toBeTruthy());
  expect(screen.queryByTestId("tutors-card-nova-availability-available")).toBeNull();
  hub.unmount();
  render(<TutorPreview />);
  await waitFor(() => expect(screen.getByTestId("tutor-preview-start")).toBeTruthy());
  expect(screen.getByTestId("tutor-preview-start").props.accessibilityState.disabled).toBe(true);
  await act(async () => { fireEvent.press(screen.getByTestId("tutor-preview-start")); });
  expect(mockNavigate).not.toHaveBeenCalled();
});

test("start revalidation denial stays on entry and announces the reason", async () => {
  render(<TutorPreview />);
  await waitFor(() => expect(screen.getByTestId("tutor-preview-start").props.accessibilityState.disabled).toBe(false));
  mockTransport.mockImplementation(async (url: string) => response(wire(url, ["quota_exhausted"])));
  await act(async () => { fireEvent.press(screen.getByTestId("tutor-preview-start")); });
  expect(mockNavigate).not.toHaveBeenCalled();
  expect(screen.getAllByText("You've used today's lessons").length).toBeGreaterThan(0);
  expect(mockTransport.mock.calls.length).toBeGreaterThanOrEqual(2);
});

test("allowed fresh start navigates to stage", async () => {
  render(<TutorPreview />);
  await waitFor(() => expect(screen.getByTestId("tutor-preview-start").props.accessibilityState.disabled).toBe(false));
  await act(async () => { fireEvent.press(screen.getByTestId("tutor-preview-start")); });
  expect(mockTransport).toHaveBeenCalledTimes(2);
  expect(mockNavigate).toHaveBeenCalledWith("stage", expect.objectContaining({ stageTutor: "nova" }));
});

test("alternative carries the original assignment and an explicit alternative objective", async () => {
  mockIntent = { screen: "tutor-preview", params: { tutorId: "nova" }, query: { objectiveId: "original", objectiveVersion: "v1", assignmentId: "assigned /1" } };
  mockTransport.mockImplementation(async (url: string) => response(wire(url, ["content_not_qualified"], [{ tutorKey: "sage", objectiveId: "alternative", objectiveVersion: "v2" }])));
  render(<TutorPreview />);
  await waitFor(() => expect(screen.getByText("Your assigned goal stays the same")).toBeTruthy());
  await act(async () => { fireEvent.press(screen.getByText("Explore with sage")); });
  expect(mockNavigate).toHaveBeenCalledWith("tutor-preview", expect.objectContaining({ intent: expect.objectContaining({ params: { tutorId: "sage" }, query: { objectiveId: "alternative", objectiveVersion: "v2", assignmentId: "assigned /1" } }) }));
});

test("learner change rereads and ignores a late old learner response", async () => {
  let finish!: () => void;
  mockTransport.mockImplementationOnce((url: string) => new Promise(resolve => { finish = () => resolve(response(wire(url, ["locked_by_plan"]))); }));
  const view = render(<Tutors />);
  await waitFor(() => expect(mockTransport).toHaveBeenCalledTimes(1));
  mockLearnerId = `availability-${++counter}`;
  view.rerender(<Tutors />);
  await waitFor(() => expect(screen.getByTestId("tutors-card-nova-availability-available")).toBeTruthy());
  await act(async () => { finish(); });
  expect(screen.queryByTestId("tutors-card-nova-availability-locked_by_plan")).toBeNull();
  expect(mockTransport).toHaveBeenCalledTimes(2);
});
