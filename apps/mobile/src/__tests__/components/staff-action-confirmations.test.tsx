import * as React from "react";
import { fireEvent, render, screen, waitFor } from "@testing-library/react-native";

const mockSendClassroomCommand = jest.fn(async () => ({ ok: true, data: { command: { disposition: "applied" } } }));
const mockGetClassroomLive = jest.fn(async () => ({
  ok: true,
  data: {
    sessionId: "sess-1",
    classroomId: "class-1",
    seq: 2,
    learners: [],
  },
}));
const mockGetClassroomGroupsForClass = jest.fn(async () => ({ ok: true, data: { groups: [] } }));

jest.mock("@mobile/lib/learning-experience/api", () => ({
  getClassroomLive: (...args: unknown[]) => mockGetClassroomLive(...args),
  getClassroomGroupsForClass: (...args: unknown[]) => mockGetClassroomGroupsForClass(...args),
  sendClassroomCommand: (...args: unknown[]) => mockSendClassroomCommand(...args),
}));

const mockWithdrawWeeklyPlan = jest.fn(async () => ({ status: "success" as const, data: {} }));
jest.mock("@/lib/api/weekly-plans", () => ({
  createWeeklyPlan: jest.fn(),
  correctWeeklyPlan: jest.fn(),
  getLearningContexts: jest.fn(async () => ({
    status: "success",
    data: [{ kind: "classroom", id: "class-1", name: "Math 4", subject: "math", setting: "school" }],
  })),
  listWeeklyPlans: jest.fn(async () => ({
    status: "success",
    data: [
      {
        id: "plan-1",
        scopeType: "CLASSROOM",
        scopeId: "class-1",
        subject: "Fractions",
        curriculumVersionId: null,
        documentId: null,
        timezone: "UTC",
        weekStart: "2026-12-07",
        weekEnd: "2026-12-11",
        objectives: [{ orderIndex: 0, text: "Compare fractions" }],
        resourceLinks: [],
        state: "READY",
        status: "active",
        needsCorrection: {},
        conflictWithId: null,
        revision: 1,
        updatedAt: "2026-12-05T10:00:00Z",
      },
    ],
  })),
  resolveWeeklyPlanConflict: jest.fn(),
  withdrawWeeklyPlan: (...args: unknown[]) => mockWithdrawWeeklyPlan(...args),
}));

const mockDeclineInvitation = jest.fn(async () => ({}));
const mockListMyInvitations = jest.fn(async () => ({
  invitations: [{ id: "inv-1", learnerId: "learner-1", relationship: "caregiver", status: "PENDING" }],
}));
jest.mock("@/lib/api/wire/access", () => ({
  listMyInvitations: (...args: unknown[]) => mockListMyInvitations(...args),
  acceptInvitation: jest.fn(async () => ({})),
  declineInvitation: (...args: unknown[]) => mockDeclineInvitation(...args),
}));

const mockRemoveDraftItem = jest.fn(async () => {});
const mockGetDraftItem = jest.fn(async () => null as string | null);
jest.mock("@mobile/lib/secureStorage", () => ({
  secureKeyValueStore: {
    getItem: (...args: unknown[]) => mockGetDraftItem(...args),
    setItem: jest.fn(async () => {}),
    removeItem: (...args: unknown[]) => mockRemoveDraftItem(...args),
  },
}));

const mockUpdateQuiz = jest.fn(async () => ({ status: "success", data: {} }));
const mockDeleteQuizQuestion = jest.fn(async () => ({ status: "success", data: {} }));
const mockSaveSessionNote = jest.fn(async () => ({
  status: "success",
  data: { note: { id: "n1", state: "final" }, clearedNotesDue: true },
}));

jest.mock("@mobile/shared", () => {
  const actual = jest.requireActual("@mobile/shared");
  const ok = (data: unknown) => Promise.resolve({ status: "success", data });
  return {
    ...actual,
    api: {
      ...actual.api,
      listQuizzes: () =>
        ok([{ id: "q-1", title: "Fractions Quiz", subject: "Math", status: "published", questionCount: 1 }]),
      getQuiz: () =>
        ok({
          quiz: { id: "q-1", title: "Fractions Quiz", subject: "Math", status: "published" },
          questions: [
            { id: "qq-1", prompt: "What is 1/2 + 1/2?", type: "short_answer", points: 1, correctAnswer: "1" },
          ],
        }),
      getQuizResults: () => ok([]),
      updateQuiz: (...args: unknown[]) => mockUpdateQuiz(...args),
      deleteQuizQuestion: (...args: unknown[]) => mockDeleteQuizQuestion(...args),
      listCaseload: () => ok([{ id: "l-1", name: "Sam" }]),
      listTherapySessions: () =>
        ok([{ id: "s-1", learnerId: "l-1", title: "SLP", kind: "therapy", startsAt: "2026-12-05T10:00:00Z", endsAt: null, hasNote: false }]),
      listSessionNotes: () => ok([]),
      saveSessionNote: (...args: unknown[]) => mockSaveSessionNote(...args),
      listAuthorableLearners: () => ok([]),
      listIepPeople: () => ok([]),
      getMyAccess: () => ok({ learners: [], endedGrants: [] }),
      getEffectivePermissions: () => ok({ grants: [] }),
      getClassSyncOverview: () => ok({ provider: "none", syllabus: null, focus: null, counts: { needsLook: 0 } }),
    },
  };
});

jest.mock("@mobile/AppContext", () => ({
  useApp: () => ({
    role: "teacher",
    scenario: "populated",
    detail: null,
    setDetail: jest.fn(),
    setScreen: jest.fn(),
    navigate: jest.fn(),
    registerNavGuard: () => () => {},
    intent: { params: { sessionId: "sess-1" } },
    currentUser: { userId: "u-1", tenantId: "t-1", role: "teacher" },
  }),
  useRouteIntent: () => null,
  useSessionTenantId: () => "t-1",
}));

import { TeacherQuizzes } from "@mobile/screens/TeacherQuizzes";
import { TeacherTeachLive } from "@mobile/screens/TeacherTeachLive";
import { TeacherWeekly } from "@mobile/screens/TeacherWeekly";
import { IepCreate } from "@mobile/screens/IepCreate";
import { TherapistNotes } from "@mobile/screens/TherapistNotes";
import { CaregiverAccess } from "@mobile/screens/AccessScope";

describe("RT-50: destructive and final staff actions require confirmation", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockGetDraftItem.mockResolvedValue(null);
  });

  it("TeacherQuizzes confirms unpublish before calling updateQuiz", async () => {
    render(<TeacherQuizzes />);
    fireEvent.press(await screen.findByText("Fractions Quiz"));
    fireEvent.press(await screen.findByText("Unpublish"));
    expect(mockUpdateQuiz).not.toHaveBeenCalled();
    fireEvent.press(screen.getByText("Confirm unpublish"));
    await waitFor(() => expect(mockUpdateQuiz).toHaveBeenCalledWith("q-1", { status: "draft" }));
  });

  it("TeacherQuizzes confirms question deletion before calling deleteQuizQuestion", async () => {
    render(<TeacherQuizzes />);
    fireEvent.press(await screen.findByText("Fractions Quiz"));
    fireEvent.press(await screen.findByLabelText("Delete question"));
    expect(mockDeleteQuizQuestion).not.toHaveBeenCalled();
    fireEvent.press(screen.getByLabelText("Confirm delete"));
    await waitFor(() => expect(mockDeleteQuizQuestion).toHaveBeenCalledWith("q-1", "qq-1"));
  });

  it("TeacherTeachLive confirms End class session before sending end_session", async () => {
    render(<TeacherTeachLive />);
    fireEvent.press(await screen.findByText("End class session"));
    expect(mockSendClassroomCommand).not.toHaveBeenCalled();
    fireEvent.press(screen.getByText("Confirm end session"));
    await waitFor(() =>
      expect(mockSendClassroomCommand).toHaveBeenCalledWith("sess-1", {
        type: "end_session",
        expectedSeq: 2,
      }),
    );
  });

  it("TeacherWeekly confirms Withdraw before calling withdrawWeeklyPlan", async () => {
    render(<TeacherWeekly />);
    fireEvent.press(await screen.findByLabelText("Withdraw"));
    expect(mockWithdrawWeeklyPlan).not.toHaveBeenCalled();
    fireEvent.press(screen.getByLabelText("Confirm withdraw"));
    await waitFor(() => expect(mockWithdrawWeeklyPlan).toHaveBeenCalledWith("plan-1"));
  });

  it("IepCreate confirms Discard draft before clearing the saved local draft", async () => {
    mockGetDraftItem.mockResolvedValueOnce(
      JSON.stringify({
        scope: JSON.stringify(["u-1", "t-1", "teacher", "iep.create"]),
        stepIdx: 1,
        draft: { learnerId: "l-1" },
      }),
    );
    render(<IepCreate />);
    fireEvent.press(await screen.findByLabelText("Discard"));
    expect(mockRemoveDraftItem).not.toHaveBeenCalled();
    fireEvent.press(screen.getByLabelText("Confirm discard"));
    await waitFor(() => expect(mockRemoveDraftItem).toHaveBeenCalled());
  });

  it("TherapistNotes confirms filing a final note before calling saveSessionNote", async () => {
    render(<TherapistNotes />);
    const input = await screen.findByTestId("therapist-note-input");
    fireEvent.changeText(input, "Clinical progress observation.");
    fireEvent.press(screen.getByTestId("therapist-file-note"));
    expect(mockSaveSessionNote).not.toHaveBeenCalled();
    expect(screen.getByTestId("therapist-file-note-warning")).toBeTruthy();
    fireEvent.press(screen.getByTestId("therapist-file-note"));
    await waitFor(() => expect(mockSaveSessionNote).toHaveBeenCalled());
  });

  it("AccessScope confirms declining an invitation before calling declineInvitation", async () => {
    render(<CaregiverAccess />);
    fireEvent.press(await screen.findByTestId("access-invitation-decline-inv-1"));
    expect(mockDeclineInvitation).not.toHaveBeenCalled();
    fireEvent.press(screen.getByTestId("access-invitation-decline-confirm-inv-1"));
    await waitFor(() => expect(mockDeclineInvitation).toHaveBeenCalledWith("inv-1"));
  });
});
