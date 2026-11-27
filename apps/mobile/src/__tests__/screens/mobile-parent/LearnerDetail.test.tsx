import * as React from "react";
import { fireEvent, render, screen } from "@testing-library/react-native";

const mockUseData = jest.fn();
const mockSetScreen = jest.fn();
const mockSetDetail = jest.fn();
const mockListHomework = jest.fn();
let mockRole: "parent" | "teacher" = "parent";
let mockDetail = { kind: "learner", id: "learner-1", title: "Maya R." };
jest.mock("@mobile/shared", () => ({
  ...jest.requireActual("@mobile/shared"),
  api: { ...jest.requireActual("@mobile/shared").api, listHomework: (...args: unknown[]) => mockListHomework(...args) },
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
import { LearnerDetail } from "@mobile/screens/LearnerDetail";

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

  const detailReads = () => {
    const reads = populatedReads();
    reads[0] = { ...reads[0], data: { id: selected.id, firstName: "Leah", lastName: "M.", status: "active" } };
    for (const read of reads) mockUseData.mockImplementationOnce(() => read);
  };
  detailReads();
  mockListHomework.mockResolvedValue({ status: "success", data: [{ id: "math-work", subject: "Selected learner homework", createdAt: "2026-10-10" }] });
  render(<LearnerDetail />);
  expect(screen.getByTestId("learner-detail-root").props.accessibilityValue.text).toBe(selected.id);
  detailReads();
  fireEvent.press(screen.getByTestId("learner-detail-tab-homework"));
  expect(await screen.findByText(/Selected learner homework/)).toBeTruthy();
  expect(mockListHomework).toHaveBeenCalledWith(selected.id);
  expect(mockListHomework).not.toHaveBeenCalledWith(other.id);
  expect(screen.getByRole("button", { name: "Review homework" })).toBeTruthy();
});
