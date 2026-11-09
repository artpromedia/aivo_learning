import * as React from "react";
import { fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import { resetTestState } from "./test-utils";
import { TeacherTeachLive } from "@mobile/screens/TeacherTeachLive";

jest.mock("@mobile/AppContext", () => ({
  useApp: () => ({ ...require("./test-utils").mockAppState, intent: { params: { sessionId: "session-1" } } }),
}));
jest.mock("@mobile/i18n", () => ({
  useTranslations: (namespace: string) => (key: string) => `${namespace}.${key}`,
  useLocale: () => "en",
}));
jest.mock("@mobile/lib/learning-experience/api", () => ({
  getClassroomGroupsForClass: jest.fn(),
  getClassroomLive: jest.fn(),
  sendClassroomCommand: jest.fn(),
}));

import {
  getClassroomGroupsForClass,
  getClassroomLive,
  sendClassroomCommand,
} from "@mobile/lib/learning-experience/api";

describe("TeacherTeachLive", () => {
  beforeEach(() => {
    resetTestState();
    (getClassroomGroupsForClass as jest.Mock).mockResolvedValue({ ok: true, data: { groups: [] } });
    (getClassroomLive as jest.Mock).mockResolvedValue({
      ok: true,
      data: {
        sessionId: "session-1",
        classroomId: "class-1",
        seq: 2,
        learners: [{
          learnerId: "learner-1",
          displayName: "Maya Chen",
          joinStatus: "joined",
          effectiveState: "active",
          signals: [],
        }],
      },
    });
    (sendClassroomCommand as jest.Mock).mockResolvedValue({
      ok: true,
      data: { command: { disposition: "applied" } },
    });
  });

  it("renders the live board, preserves sequenced commands, and handles read failures", async () => {
    const view = render(<TeacherTeachLive />);
    expect(await screen.findByText("Maya Chen")).toBeTruthy();
    fireEvent.press(screen.getByText("learningExperience.classroom.pauseAll"));
    await waitFor(() => expect(sendClassroomCommand).toHaveBeenCalledWith("session-1", {
      type: "pause_all",
      expectedSeq: 2,
    }));

    view.unmount();
    (getClassroomLive as jest.Mock).mockResolvedValue({
      ok: true,
      data: { sessionId: "session-1", classroomId: "class-1", seq: 3, learners: [] },
    });
    const emptyView = render(<TeacherTeachLive />);
    expect((await screen.findAllByText("mobileStaffCaregiver.kit.none")).length).toBeGreaterThan(0);
    emptyView.unmount();

    (getClassroomLive as jest.Mock).mockReturnValue(new Promise(() => {}));
    const loadingView = render(<TeacherTeachLive />);
    expect(screen.getByText(/loadingTitle/)).toBeTruthy();
    loadingView.unmount();

    (getClassroomLive as jest.Mock).mockResolvedValue({ ok: false, kind: "forbidden", error: "forbidden" });
    const failedView = render(<TeacherTeachLive />);
    await waitFor(() => expect(screen.getAllByText(/permission/).length).toBeGreaterThan(0));
    failedView.unmount();
  });
});
