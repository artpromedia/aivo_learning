import * as React from "react";
import { render, screen, waitFor } from "@testing-library/react-native";
import { resetTestState } from "./test-utils";
import { TeacherTeachReview } from "@mobile/screens/TeacherTeachReview";

jest.mock("@mobile/AppContext", () => ({
  useApp: () => ({ ...require("./test-utils").mockAppState, intent: { params: { sessionId: "session-1" } } }),
}));
jest.mock("@mobile/i18n", () => ({
  useTranslations: (namespace: string) => (key: string) => `${namespace}.${key}`,
  useLocale: () => "en",
}));
jest.mock("@mobile/lib/learning-experience/api", () => ({
  approveClassroomNextTeaching: jest.fn(),
  getClassroomReview: jest.fn(),
}));

import { getClassroomReview } from "@mobile/lib/learning-experience/api";

describe("TeacherTeachReview", () => {
  beforeEach(() => {
    resetTestState();
    (getClassroomReview as jest.Mock).mockResolvedValue({
      ok: true,
      data: {
        nextTeaching: [{ kind: "small_group_reteach", title: "Reteach fractions", reason: "Review the examples." }],
        misconceptions: [{ label: "Equivalent fractions" }],
        needsCheckIn: [{ learnerId: "learner-1", displayName: "Maya Chen" }],
        workToReview: [{ helpRequestId: "help-1" }],
      },
    });
  });

  it("renders each review section and distinguishes loading and permission states", async () => {
    const view = render(<TeacherTeachReview />);
    expect(await screen.findByText("learningExperience.recommendationKinds.small_group_reteach")).toBeTruthy();
    expect(screen.getByText("Equivalent fractions")).toBeTruthy();
    expect(screen.getByText("Maya Chen")).toBeTruthy();
    expect(screen.getByText("learningExperience.classroom.workItem")).toBeTruthy();

    view.unmount();
    (getClassroomReview as jest.Mock).mockResolvedValue({
      ok: true,
      data: { nextTeaching: [], misconceptions: [], needsCheckIn: [], workToReview: [] },
    });
    const emptyView = render(<TeacherTeachReview />);
    expect((await screen.findAllByText("mobileStaffCaregiver.kit.none")).length).toBeGreaterThan(0);
    emptyView.unmount();

    (getClassroomReview as jest.Mock).mockReturnValue(new Promise(() => {}));
    const loadingView = render(<TeacherTeachReview />);
    expect(screen.getByText(/loadingTitle/)).toBeTruthy();
    loadingView.unmount();

    (getClassroomReview as jest.Mock).mockResolvedValue({ ok: false, kind: "forbidden", error: "forbidden" });
    const errorView = render(<TeacherTeachReview />);
    await waitFor(() => expect(screen.getAllByText(/permission/).length).toBeGreaterThan(0));
    errorView.unmount();
  });
});
