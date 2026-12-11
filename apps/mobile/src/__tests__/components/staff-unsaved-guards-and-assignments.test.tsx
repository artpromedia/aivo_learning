import * as React from "react";
import { fireEvent, render, waitFor } from "@testing-library/react-native";

const guards = new Map<string, () => string | null>();
const mockRegisterNavGuard = jest.fn((id: string, fn: () => string | null) => {
  guards.set(id, fn);
  return () => {
    guards.delete(id);
  };
});

let mockRole: "therapist" | "caregiver" | "teacher" = "therapist";

jest.mock("@mobile/AppContext", () => ({
  useApp: () => ({
    role: mockRole,
    scenario: "populated",
    activeLearnerId: "learner-1",
    currentUser: { userId: "staff-1", role: mockRole, tenantId: "tenant-1" },
    setScreen: jest.fn(),
    navigate: jest.fn(),
    registerNavGuard: mockRegisterNavGuard,
    setNavConfirm: jest.fn(),
  }),
  useRouteIntent: () => null,
  useSessionTenantId: () => "tenant-1",
}));

jest.mock("@mobile/components/ProviderServiceLog", () => ({
  ProviderServiceLog: () => null,
}));

jest.mock("@mobile/components/adaptiveAssignments", () => ({
  AdaptiveAssignmentsSection: () => null,
}));

jest.mock("@mobile/lib/roleTaskPagination", () => ({
  getCompleteRoleTaskFeed: jest.fn(async () => ({
    status: "success",
    data: {
      role: "caregiver",
      tasks: [
        {
          id: "task-obs-1",
          kind: "observation_requested",
          title: "Share reading observation",
          summary: "Note how reading went at home",
          learnerId: "learner-1",
          learnerName: "Sam",
          subjectId: "req-1",
          status: "open",
        },
      ],
      coverage: [
        { kind: "observation_requested", verdict: "available" },
        { kind: "shared_assignment_today", verdict: "available" },
        { kind: "upcoming_session", verdict: "available" },
      ],
    },
  })),
}));

jest.mock("@mobile/shared", () => {
  const actual = jest.requireActual("@mobile/shared");
  const ok = (data: unknown) => Promise.resolve({ status: "success", data });
  const sampleSession = {
    id: "sess-1",
    learnerId: "learner-1",
    learnerName: "Sam R",
    title: "Speech check",
    kind: "therapy",
    discipline: "Speech",
    startsAt: "2026-12-05T15:00:00Z",
    hasNote: false,
  };
  return {
    ...actual,
    api: {
      ...actual.api,
      // A feed card alone cannot authorize an observation draft.
      listTaskRequests: (direction: string) => ok(direction === "received" ? [{
        id: "req-1", learnerId: "learner-1", kind: "observation_requested", status: "REQUESTED",
      }] : []),
      listCaseload: () => ok([{ id: "learner-1", name: "Sam R", gradeBand: "3-5" }]),
      listTherapySessions: () => ok([sampleSession]),
      listSessions: () => ok([sampleSession]),
      listSessionNotes: () => ok([]),
      listGradeCategories: () => ok([{ id: "cat-1", name: "Homework", weight: 1 }]),
      listGradeAssignments: () => ok([{ id: "asg-1", title: "Unit 1 quiz", categoryId: "cat-1", maxPoints: 20, scoredCount: 1 }]),
      getPointsGradebook: () => ok({ categories: [], learners: [] }),
      getGradePolicy: () => ok({ weightMode: "relative", source: "default" }),
      getAssignmentScores: () =>
        ok({
          assignment: { id: "asg-1", title: "Unit 1 quiz", maxPoints: 20 },
          scores: [{ learnerId: "learner-1", name: "Sam R", pointsEarned: 18, notes: "" }],
        }),
      previewCurriculum: () => ok(null),
    },
  };
});

import { TherapistNotes } from "@mobile/screens/TherapistNotes";
import { TherapistSessions } from "@mobile/screens/TherapistSessions";
import { CaregiverTasks } from "@mobile/screens/CaregiverTasks";
import { ProvisionLearner } from "@mobile/screens/ProvisionLearner";
import { TeacherAssignments } from "@mobile/screens/TeacherAssignments";

describe("B18 (RT-41, RT-42): Staff unsaved-changes guards and TeacherAssignments gradebook labels", () => {
  beforeEach(() => {
    guards.clear();
    mockRegisterNavGuard.mockClear();
  });

  it("RT-41: TherapistNotes activates unsaved-changes guard when draft text is non-empty", async () => {
    mockRole = "therapist";
    const ui = render(<TherapistNotes />);
    const input = await ui.findByTestId("therapist-note-input");
    expect(guards.get("therapist-notes")?.()).toBeNull();

    fireEvent.changeText(input, "Worked on blend sounds.");
    expect(guards.get("therapist-notes")?.()).toBeTruthy();
  });

  it("RT-41: TherapistSessions activates unsaved-changes guard when a session note draft is non-empty", async () => {
    mockRole = "therapist";
    const ui = render(<TherapistSessions />);
    const row = await ui.findByTestId("therapist-session-sess-1");
    fireEvent.press(row);

    const input = await ui.findByTestId("therapist-session-note-draft-sess-1");
    expect(guards.get("therapist-sessions")?.()).toBeNull();

    fireEvent.changeText(input, "Practiced pacing.");
    expect(guards.get("therapist-sessions")?.()).toBeTruthy();
  });

  it("RT-41: CaregiverTasks activates unsaved-changes guard when an observation draft is non-empty", async () => {
    mockRole = "caregiver";
    const ui = render(<CaregiverTasks />);
    await waitFor(() => expect(ui.UNSAFE_queryAllByType(require("react-native").TextInput).length).toBeGreaterThan(0));
    const input = ui.UNSAFE_getAllByType(require("react-native").TextInput)[0];
    expect(guards.get("caregiver-observation-task-obs-1")?.()).toBeNull();

    fireEvent.changeText(input, "Read for 15 minutes calmly.");
    expect(guards.get("caregiver-observation-task-obs-1")?.()).toBeTruthy();
  });

  it("RT-41: ProvisionLearner activates unsaved-changes guard when form fields are non-empty", () => {
    mockRole = "teacher";
    const ui = render(<ProvisionLearner />);
    expect(guards.get("provision-learner")?.()).toBeNull();

    const inputs = ui.UNSAFE_getAllByType(require("react-native").TextInput);
    fireEvent.changeText(inputs[0], "Avery");
    expect(guards.get("provision-learner")?.()).toBeTruthy();
  });

  it("RT-42: TeacherAssignments labels gradebook records and family-visible notes", async () => {
    mockRole = "teacher";
    const ui = render(<TeacherAssignments />);
    await waitFor(() => expect(ui.getByTestId("teacher-assignments-gradebook-badge")).toBeTruthy());
    expect(ui.getByText("Gradebook record (not sent to the student)")).toBeTruthy();

    fireEvent.press(ui.getByText(/Enter scores/i));
    await waitFor(() => expect(ui.getByTestId("teacher-scores-gradebook-badge")).toBeTruthy());
    expect(ui.getByText("Visible to the family")).toBeTruthy();
  });
});
