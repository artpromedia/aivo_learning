import * as React from "react";
import { fireEvent, render, screen, waitFor } from "@testing-library/react-native";

const mockUseData = jest.fn();
const mockSetScreen = jest.fn();
const mockSetDetail = jest.fn();
const mockListHomework = jest.fn();
const mockInviteParent = jest.fn();
const mockNavigate = jest.fn();
const mockListLearners = jest.fn();
const mockSetLearnerPin = jest.fn();
const mockRememberFamily = jest.fn(async () => {});
let mockRole: "parent" | "teacher" | "therapist" = "parent";
let mockDetail = { kind: "learner", id: "learner-1", title: "Maya R." };
jest.mock("@mobile/shared", () => ({
  ...jest.requireActual("@mobile/shared"),
  api: {
    ...jest.requireActual("@mobile/shared").api,
    listHomework: (...args: unknown[]) => mockListHomework(...args),
    inviteParent: (...args: unknown[]) => mockInviteParent(...args),
    listLearnersForParent: (...args: unknown[]) => mockListLearners(...args),
    setLearnerPin: (...args: unknown[]) => mockSetLearnerPin(...args),
  },
}));
jest.mock("@mobile/familyDevice", () => ({ rememberDeviceFamily: (...args: unknown[]) => mockRememberFamily(...(args as [])) }));

jest.mock("@mobile/useData", () => ({ useData: (...args: unknown[]) => mockUseData(...args) }));
jest.mock("@mobile/AppContext", () => ({
  useApp: () => ({
    detail: mockDetail,
    screen: "students",
    setDetail: mockSetDetail,
    role: mockRole,
    setScreen: mockSetScreen,
    navigate: mockNavigate,
    currentUser: { userId: "parent-1" },
  }),
  useLearnerApiId: () => "learner-1",
  useRouteIntent: () => null,
  useRouteCommand: () => null,
}));
jest.mock("@mobile/i18n", () => ({
  useLocale: () => ({ locale: "en", layoutDirection: "ltr" }),
  // One translator per namespace, like the real hook: a fresh function per
  // render would re-run effects that list `t` as a dependency forever.
  useTranslations: (namespace: string) => {
    const cache = (globalThis as { __ldT?: Map<string, (key: string) => string> }).__ldT ??= new Map();
    if (!cache.has(namespace)) {
      cache.set(namespace, (key: string) =>
        namespace === "mobileParent" && key === "common.unavailable" ? "Unavailable" : `${namespace}.${key}`);
    }
    return cache.get(namespace)!;
  },
}));
jest.mock("@mobile/components/OversightCard", () => ({ OversightCard: () => null }));
jest.mock("@mobile/components/MeasurementParticipationCard", () => ({ MeasurementParticipationCard: () => null }));
jest.mock("@mobile/components/LearnerSupportCasesCard", () => ({ LearnerSupportCasesCard: () => null }));

import { TeacherHome } from "@mobile/screens/TeacherHome";
import { LearnerDetail, TeacherPlacementConsent } from "@mobile/screens/LearnerDetail";

const reload = jest.fn();
const populatedReads = () => [
  { status: "success", data: { id: "learner-1", firstName: "Maya", lastName: "R.", status: "active" }, reload },
  { status: "success", data: {}, reload },
  { status: "success", data: {}, reload },
  { status: "success", data: {}, reload },
  { status: "success", data: null, reload },
  { status: "success", data: {}, reload },
  { status: "success", data: [], reload },
  { status: "success", data: [], reload },
  { status: "success", data: null, reload },
  { status: "success", data: null, reload },
  { status: "success", data: [], reload },
  { status: "success", data: null, reload },
];

beforeEach(() => {
  mockRole = "parent";
  mockDetail = { kind: "learner", id: "learner-1", title: "Maya R." };
  mockSetDetail.mockClear();
  mockListHomework.mockReset();
  mockInviteParent.mockReset();
  reload.mockClear();
  mockSetScreen.mockClear();
  const reads = populatedReads();
  let index = 0;
  mockUseData.mockImplementation(() => reads[index++]);
});

test("renders missing engagement KPIs as unavailable rather than zero", () => {
  render(<LearnerDetail />);

  expect(screen.getByTestId("learner-detail-root").props.accessibilityValue.text).toBe("learner-1");
  expect(screen.getAllByText("Unavailable")).toHaveLength(4);
  expect(screen.queryByText("0")).toBeNull();
});

test("opens teacher homework for the learner selected from the roster", async () => {
  mockRole = "teacher";
  const selected = { id: "selected-learner", name: "Leah M.", initials: "LM", focus: "Reading", avatarColor: "#123456" };
  const other = { ...selected, id: "other-learner", name: "Noah S.", initials: "NS" };
  mockUseData.mockImplementation((_load, _deps, initial) => ({ status: "success", data: initial, reload }));
  mockUseData.mockImplementationOnce(() => ({ status: "success", data: [other, selected], reload }));
  const roster = render(<TeacherHome />);
  fireEvent.press(screen.getByText(selected.name));
  expect(mockSetScreen).toHaveBeenCalledWith("learner-detail");
  expect(mockSetDetail).toHaveBeenCalledWith({ kind: "learner", id: selected.id, title: selected.name });
  mockDetail = mockSetDetail.mock.calls[0][0];
  roster.unmount();

  mockUseData.mockImplementation((_load, _deps, initial) => ({
    status: "success", reload,
    data: initial === undefined ? { id: selected.id, firstName: "Leah", lastName: "M.", status: "active" } : initial,
  }));
  mockListHomework.mockResolvedValue({ status: "success", data: [{ id: "math-work", subject: "Selected learner homework", createdAt: "2026-10-10" }] });
  render(<LearnerDetail />);
  expect(screen.getByTestId("learner-detail-root").props.accessibilityValue.text).toBe(selected.id);
  fireEvent.press(screen.getByTestId("learner-detail-tab-homework"));
  expect(await screen.findByText(/Selected learner homework/)).toBeTruthy();
  expect(mockListHomework).toHaveBeenCalledWith(selected.id);
  expect(mockListHomework).not.toHaveBeenCalledWith(other.id);
  expect(screen.getByRole("button", { name: "homeworkOversight.title" })).toBeTruthy();
});

test("requires a parent for district placement and invites within the selected learner scope", async () => {
  mockUseData.mockImplementation((_load, deps) => ({ status: "success", reload, data: deps.length === 0 ? [
    { learnerId: "learner-1", source: "both", parentEmail: null },
  ] : [
    { learnerId: "learner-1", type: "delivery_level_change", status: "PENDING", policyVersion: "delivery-policy/2" },
  ] }));
  mockInviteParent.mockResolvedValue({ status: "success", data: { sent: true, emailDelivery: "sent" } });
  render(<TeacherPlacementConsent learnerId="learner-1" name="Maya" />);

  expect(screen.getByText("difficultyReview.parentConsentNeeded")).toBeTruthy();
  expect(screen.queryByRole("button", { name: /approve|accept/i })).toBeNull();
  fireEvent.press(screen.getByRole("button", { name: "mobile.pages.learnerDetail.inviteParent" }));
  fireEvent.changeText(screen.getByLabelText("mobile.pages.learnerDetail.parentEmailLabel"), "parent@example.test");
  fireEvent.press(screen.getByRole("button", { name: "mobile.pages.learnerDetail.sendInvitation" }));

  expect(await screen.findByText("mobile.pages.learnerDetail.inviteSent")).toBeTruthy();
  expect(mockInviteParent).toHaveBeenCalledWith({ learnerId: "learner-1", parentEmail: "parent@example.test" });
});

test("E2E-02: the parent's homework tab says what the Homework Helper cannot do for this child, with a route to Privacy", async () => {
  mockNavigate.mockClear();
  mockUseData.mockImplementation((_load, deps, initial) => {
    // HomeworkHelperStatus reads the signed-in parent's homework list (deps: [parentId]).
    if (Array.isArray(deps) && deps[0] === "parent-1") {
      return {
        status: "success",
        reload,
        data: [{
          learnerId: "learner-1",
          photoReading: false,
          helperChat: { contract: "homework-help-availability/1", state: "unavailable", reason: "guardian_consent_required", nextStep: "ask_grown_up", servedBy: null },
        }],
      };
    }
    return {
      status: "success", reload,
      data: initial === undefined ? { id: "learner-1", firstName: "Maya", lastName: "R.", status: "active" } : initial,
    };
  });
  render(<LearnerDetail />);
  fireEvent.press(screen.getByTestId("learner-detail-tab-homework"));
  expect(await screen.findByTestId("learner-detail-helper-status")).toBeTruthy();
  expect(screen.getByTestId("learner-detail-helper-photo-off")).toBeTruthy();
  expect(screen.getByTestId("learner-detail-helper-chat-needs-permission")).toBeTruthy();
  fireEvent.press(screen.getByTestId("learner-detail-helper-open-privacy"));
  expect(mockNavigate).toHaveBeenCalledWith("privacy");
});

test("E2E-02: a teacher's homework tab does not show the parent's Homework Helper panel", async () => {
  mockRole = "teacher";
  mockUseData.mockImplementation((_load, _deps, initial) => ({
    status: "success", reload,
    data: initial === undefined ? { id: "learner-1", firstName: "Maya", lastName: "R.", status: "active" } : initial,
  }));
  mockListHomework.mockResolvedValue({ status: "success", data: [] });
  render(<LearnerDetail />);
  fireEvent.press(screen.getByTestId("learner-detail-tab-homework"));
  expect(screen.queryByTestId("learner-detail-helper-status")).toBeNull();
});

test.each([
  ["parent", true],
  ["therapist", true],
  ["teacher", false],
] as const)("RT-04: a %s sees (%s) the learner's recent Feelings check-ins on the overview", (role, shown) => {
  mockRole = role;
  mockUseData.mockImplementation((_load, _deps, initial) => ({
    status: "success", reload,
    data: initial === undefined ? { id: "learner-1", firstName: "Maya", lastName: "R.", status: "active" } : initial,
  }));
  render(<LearnerDetail />);
  if (shown) expect(screen.getByTestId("learner-detail-feelings")).toBeTruthy();
  else expect(screen.queryByTestId("learner-detail-feelings")).toBeNull();
});

test("RT-26: a parent can set or reset the learner's PIN from LearnerDetail with entry v2 off, and the picker memory refreshes", async () => {
  mockListLearners.mockResolvedValue({ status: "success", data: [{ id: "learner-1", firstName: "Maya" }] });
  mockSetLearnerPin.mockResolvedValue({ status: "success", data: { saved: true } });
  render(<LearnerDetail />);
  expect(screen.getByTestId("learner-detail-pin")).toBeTruthy();
  fireEvent.press(screen.getByText("mobile.accountEntry.resetLearnerPin"));
  await waitFor(() => expect(screen.getByTestId("auth-pin-key-1")).toBeTruthy());
  for (const d of ["2", "4", "6", "8"]) fireEvent.press(screen.getByTestId(`auth-pin-key-${d}`));
  fireEvent.press(screen.getByTestId("auth-pin-done"));
  await waitFor(() => expect(mockSetLearnerPin).toHaveBeenCalledWith("learner-1", "2468"));
  await waitFor(() => expect(mockRememberFamily).toHaveBeenCalledWith("parent-1"));
});
