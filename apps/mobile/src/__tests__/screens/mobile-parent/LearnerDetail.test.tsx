import * as React from "react";
import { fireEvent, render, screen } from "@testing-library/react-native";

const mockUseData = jest.fn();
const mockSetScreen = jest.fn();
const mockSetDetail = jest.fn();
const mockListHomework = jest.fn();
const mockInviteParent = jest.fn();
let mockRole: "parent" | "teacher" = "parent";
let mockDetail = { kind: "learner", id: "learner-1", title: "Maya R." };
jest.mock("@mobile/shared", () => ({
  ...jest.requireActual("@mobile/shared"),
  api: {
    ...jest.requireActual("@mobile/shared").api,
    listHomework: (...args: unknown[]) => mockListHomework(...args),
    inviteParent: (...args: unknown[]) => mockInviteParent(...args),
  },
}));

jest.mock("@mobile/useData", () => ({ useData: (...args: unknown[]) => mockUseData(...args) }));
jest.mock("@mobile/AppContext", () => ({
  useApp: () => ({
    detail: mockDetail,
    screen: "students",
    setDetail: mockSetDetail,
    role: mockRole,
    setScreen: mockSetScreen,
    navigate: jest.fn(),
  }),
  useLearnerApiId: () => "learner-1",
  useRouteIntent: () => null,
  useRouteCommand: () => null,
}));
jest.mock("@mobile/i18n", () => ({
  useLocale: () => ({ locale: "en", layoutDirection: "ltr" }),
  useTranslations: (namespace: string) => (key: string) =>
    namespace === "mobileParent" && key === "common.unavailable"
      ? "Unavailable"
      : `${namespace}.${key}`,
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
