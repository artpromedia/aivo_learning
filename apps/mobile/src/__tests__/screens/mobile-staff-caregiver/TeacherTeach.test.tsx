import * as React from "react";
import { fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import { mockAppState, resetTestState } from "./test-utils";
import { TeacherTeach } from "@mobile/screens/TeacherTeach";

jest.mock("@mobile/AppContext", () => ({ useApp: () => require("./test-utils").mockAppState }));
jest.mock("@mobile/i18n", () => ({
  useTranslations: (namespace: string) => (key: string) => `${namespace}.${key}`,
  useLocale: () => "en",
}));
jest.mock("@mobile/routeParity", () => ({ navIntent: (value: unknown) => value }));
jest.mock("@mobile/lib/learning-experience/api", () => ({
  createClassGroup: jest.fn(),
  createClassSession: jest.fn(),
  deleteClassGroup: jest.fn(),
  getClassObjectives: jest.fn(),
  getClassPrepare: jest.fn(),
  getClassroomGroupsForClass: jest.fn(),
  getTeacherClasses: jest.fn(),
  updateClassGroup: jest.fn(),
}));

import {
  getClassObjectives,
  getClassPrepare,
  getClassroomGroupsForClass,
  getTeacherClasses,
} from "@mobile/lib/learning-experience/api";

describe("TeacherTeach", () => {
  beforeEach(() => {
    resetTestState();
    mockAppState.navigate.mockClear();
    (getTeacherClasses as jest.Mock).mockResolvedValue({ ok: true, data: { classes: [{ classId: "class-1", name: "Room 1" }] } });
    (getClassObjectives as jest.Mock).mockResolvedValue({ ok: true, data: { objectives: [{ objectiveId: "objective-1", label: "Fractions" }] } });
    (getClassroomGroupsForClass as jest.Mock).mockResolvedValue({ ok: true, data: { groups: [] } });
    (getClassPrepare as jest.Mock).mockResolvedValue({ ok: true, data: { learners: [], assignment: { objectiveRef: "ref-1" } } });
  });

  it("loads classes and objectives, and presents loading and unavailable reads", async () => {
    const view = render(<TeacherTeach />);
    expect(screen.getByTestId("teacher-teach-start").props.accessibilityState.disabled).toBe(true);
    fireEvent.press(await screen.findByTestId("teacher-teach-class-class-1"));
    fireEvent.press(await screen.findByTestId("teacher-teach-objective-objective-1"));
    expect(screen.getByTestId("teacher-teach-start").props.accessibilityState.disabled).toBe(false);
    expect(screen.getByText("learningExperience.classroom.groups")).toBeTruthy();

    view.unmount();
    (getTeacherClasses as jest.Mock).mockResolvedValue({ ok: true, data: { classes: [] } });
    const emptyView = render(<TeacherTeach />);
    expect(await screen.findByText("mobileStaffCaregiver.kit.none")).toBeTruthy();
    emptyView.unmount();

    (getTeacherClasses as jest.Mock).mockReturnValue(new Promise(() => {}));
    const loadingView = render(<TeacherTeach />);
    expect(screen.getByText(/loadingTitle/)).toBeTruthy();
    loadingView.unmount();

    (getTeacherClasses as jest.Mock).mockResolvedValue({ ok: false, kind: "network", error: "offline" });
    const errorView = render(<TeacherTeach />);
    await waitFor(() => expect(screen.getAllByText(/unavailable/).length).toBeGreaterThan(0));
    errorView.unmount();
  });
});
