import React from "react";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import * as lx from "@mobile/lib/learning-experience/api";
import type { Project } from "@mobile/lib/learning-experience/types";
import { ClassroomLearnerBanner } from "@mobile/components/learning-experience/ClassroomLearnerBanner";
import { CoLearningLearnerPanel } from "@mobile/components/learning-experience/CoLearningLearnerPanel";
import { LearnerDownloadsLifecycle } from "@mobile/screens/LearnerDownloads";
import { LearnerPortfolio } from "@mobile/screens/LearnerPortfolio";
import { LearnerProjectWorkspace } from "@mobile/screens/LearnerProjectWorkspace";
import { LearnerProjects } from "@mobile/screens/LearnerProjects";
import { LearnerVoice } from "@mobile/screens/LearnerVoice";
import { ParentCoLearningJoin } from "@mobile/screens/ParentCoLearningJoin";
import { ParentCoLearningSession } from "@mobile/screens/ParentCoLearningSession";
import { ParentPortfolio } from "@mobile/screens/ParentPortfolio";
import { TeacherTeach } from "@mobile/screens/TeacherTeach";
import { TeacherTeachLive } from "@mobile/screens/TeacherTeachLive";
import { TeacherTeachReview } from "@mobile/screens/TeacherTeachReview";

let mockUserId = "learner-1";
let mockCoLearningAvailable = true;
let mockIntent: { params: Record<string, string>; query: Record<string, string> } = {
  params: { projectId: "project-1", coLearningId: "co-learning-1", sessionId: "session-1" },
  query: { workKind: "project", workId: "project-1" },
};
const mockNavigate = jest.fn();
const mockLogout = jest.fn();
const mockStrings: Record<string, string> = {
  "supportRequests.audiences.guardians": "Caregiver",
  "supportRequests.audiences.teachers": "Teacher",
  "offline.waitingToCheck": "Waiting to check",
  "offline.needsConnection": "Reconnect to review this work. Your work is still here.",
  "offline.verifyUnavailable": "Can't verify downloads on this build yet.",
  "coLearning.confirmDescription": "Confirm helping {learnerName} before coaching.",
  "coLearning.lessonTitleLabel": "Lesson",
  "coLearning.lessonSubjectLabel": "Subject",
  "coLearning.lessonObjectiveLabel": "Goal",
  "coLearning.lessonWhyItMattersLabel": "Why it matters",
  "coLearning.errors.notLinked": "This learner is not linked to the current parent account.",
  "coLearning.learner.title": "Learning with a grown-up",
  "coLearning.learner.ask": "Ask a grown-up to help",
  "classroom.approveAssignment": "Create assignment: {title}",
  "small_group_reteach": "Small-group reteach",
};
const mockStorage = new Map<string, string>();

jest.mock("@mobile/AppContext", () => ({
  LEARNING_EXPERIENCE_HANDOFF_KEY: "learning-experience-handoff",
  useApp: () => ({
    currentUser: { userId: mockUserId },
    activeLearnerId: "learner-1",
    role: "learner" as const,
    intent: mockIntent,
    navigate: mockNavigate,
    logout: mockLogout,
  }),
  // The screens read identity through the fail-closed session hooks; mirror
  // the real hooks over the same mocked session.
  useSessionUserId: () => mockUserId,
  useLearnerApiId: () => mockUserId,
}));

jest.mock("@mobile/components/LearnerPicker", () => ({
  useGuardianLearners: () => ({
    list: [{ id: "learner-1", firstName: "Ari", lastName: "Rivera" }],
    loading: false,
  }),
}));

jest.mock("@mobile/i18n", () => ({
  useTranslations: () => {
    const translate = ((mockKey: string, mockValues?: Record<string, string>) =>
      Object.entries(mockValues ?? {}).reduce((message, [key, value]) => message.replaceAll(`{${key}}`, value), mockStrings[mockKey] ?? mockKey)) as ((mockKey: string, mockValues?: Record<string, string>) => string) & { raw: (mockKey: string) => unknown };
    translate.raw = (_mockKey: string) => ({ start: "Start with a small step" });
    return translate;
  },
  useLocale: () => ({ locale: "en", layoutDirection: "ltr" }),
}));

jest.mock("@mobile/lib/learning-experience/capabilities", () => ({
  useLxCapabilities: () => ({
    status: "ready",
    caps: { offlinePackages: { platforms: ["ios", "android"] } },
  }),
  useLearningExperienceAvailability: () => mockCoLearningAvailable,
  isLxEnabled: () => true,
}));

jest.mock("@mobile/lib/learning-experience/api", () => ({
  addPortfolioEntry: jest.fn(),
  acceptTutorSuggestion: jest.fn(),
  approveClassroomNextTeaching: jest.fn(),
  acceptCoLearningOffer: jest.fn(),
  completeMilestone: jest.fn(),
  completeProject: jest.fn(),
  createClassGroup: jest.fn(),
  createClassSession: jest.fn(),
  createCoLearningInvitation: jest.fn(),
  createOfflineGrant: jest.fn(),
  createLearnerGoal: jest.fn(),
  createProject: jest.fn(),
  deleteClassGroup: jest.fn(),
  endCoLearning: jest.fn(),
  getClassObjectives: jest.fn(),
  getClassPrepare: jest.fn(),
  getClassroomLive: jest.fn(),
  getClassroomGroupsForClass: jest.fn(),
  getClassroomReview: jest.fn(),
  getCoLearningCoach: jest.fn(),
  getCoLearningSession: jest.fn(),
  heartbeatCoLearning: jest.fn(),
  getLearnerClassroomSession: jest.fn(),
  getLearnerCoLearningStatus: jest.fn(),
  getLearnerGoals: jest.fn(),
  getOfflineCatalog: jest.fn(),
  getOfflineManifestKeys: jest.fn(),
  getPinnedRevision: jest.fn(),
  previewPortfolioShare: jest.fn(),
  getProject: jest.fn(),
  getSharedPortfolio: jest.fn(),
  getSupportAudiences: jest.fn(),
  getSupportCard: jest.fn(),
  previewSupportCardShare: jest.fn(),
  getTeacherClasses: jest.fn(),
  getPortfolio: jest.fn(),
  handBackCoLearning: jest.fn(),
  declineCoLearningOffer: jest.fn(),
  joinCoLearning: jest.fn(),
  joinLearnerClassroom: jest.fn(),
  leaveCoLearning: jest.fn(),
  listProjectTemplates: jest.fn(),
  listProjects: jest.fn(),
  markOfflineGrantReady: jest.fn(),
  contactOfflineGrant: jest.fn(),
  reconcileOfflineGrant: jest.fn(),
  removeOfflineGrant: jest.fn(),
  completeOfflineSession: jest.fn(),
  recordCoLearningObservation: jest.fn(),
  rotateCoLearningInviteCode: jest.fn(),
  requestCoLearningHelp: jest.fn(),
  requestTutorFeedback: jest.fn(),
  resolveArtifactConflict: jest.fn(),
  revokePortfolioShare: jest.fn(),
  revokeSupportShare: jest.fn(),
  saveArtifactRevision: jest.fn(),
  saveReflection: jest.fn(),
  saveSupportCard: jest.fn(),
  sendClassroomCommand: jest.fn(),
  sendCoLearningAction: jest.fn(),
  sharePortfolioEntry: jest.fn(),
  shareSupportCard: jest.fn(),
  updateClassGroup: jest.fn(),
  updateLearnerGoal: jest.fn(),
  uploadProjectPhoto: jest.fn(),
}));

const api = lx as unknown as Record<string, jest.Mock>;
const ok = <T,>(data: T) => ({ ok: true as const, data });
const failed = (kind: string, error = "unavailable", body?: unknown) => ({
  ok: false as const,
  kind,
  error,
  body,
});

const projectFixture = {
  projectId: "project-1",
  learnerId: "learner-1",
  title: "A tiny garden",
  question: "What can we grow?",
  objectiveId: "objective-1",
  version: 7,
  state: "active",
  artifacts: [{
    artifactId: "artifact-1",
    title: "Garden plan",
    currentRevisionId: "base-revision",
    revisions: [{
      revisionId: "base-revision",
      parentRevisionId: null,
      createdAt: "2026-01-01T00:00:00.000Z",
      content: { kind: "text" as const, text: "Starting plan" },
      contributions: [{ kind: "learner_authored" as const, actorLabel: "Me" }],
    }],
  }],
  milestones: [],
  feedback: [{ feedbackId: "feedback-1", revisionId: "earlier-revision", text: "An earlier note" }],
  suggestions: [],
} as Project;

const portfolioEntry = {
  entryId: "entry-1",
  projectId: "project-1",
  revisionId: "pinned-revision",
  title: "Garden plan",
  visibility: "private" as const,
  shares: [{
    shareId: "share-1",
    revisionId: "pinned-revision",
    audience: [{ kind: "guardian", label: "Caregiver" }],
    state: "active" as const,
    createdAt: "2026-01-01T00:00:00.000Z",
    downloadedCopies: 2,
  }],
};

const liveFixture = {
  contract: "classroom-signals/v1",
  sessionId: "session-1",
  classroomId: "class-1",
  assignmentId: "assignment-1",
  assignmentVersion: 1,
  objectiveRef: null,
  status: "live" as const,
  classMode: "individual" as const,
  groupInstructionGroupId: null,
  latestSeq: 3,
  version: 1,
  startedAt: "2026-01-01T00:00:00.000Z",
  endsBy: "2026-01-01T03:00:00.000Z",
  endedAt: null,
  endReason: null,
  seq: 3,
  asOf: "2026-01-01T00:00:00.000Z",
  learners: [{
    learnerId: "learner-1",
    displayName: "Ari",
    joinStatus: "joined" as const,
    effectiveState: "working" as const,
    signals: [{ kind: "progressing" as const, observedAt: new Date(Date.now() - 240_000).toISOString(), freshness: "stale" as const }],
    evidence: { attempted: 1, correct: 1, supported: 0, lastEvidenceAt: new Date(Date.now() - 240_000).toISOString() },
  }],
};

beforeEach(() => {
  jest.clearAllMocks();
  jest.useRealTimers();
  mockUserId = "learner-1";
  mockCoLearningAvailable = true;
  mockIntent = {
    params: { projectId: "project-1", coLearningId: "co-learning-1", sessionId: "session-1" },
    query: { workKind: "project", workId: "project-1" },
  };
  mockStorage.clear();
  (AsyncStorage.getItem as jest.Mock).mockImplementation(async (key: string) => mockStorage.get(key) ?? null);
  (AsyncStorage.setItem as jest.Mock).mockImplementation(async (key: string, value: string) => { mockStorage.set(key, value); });
  (AsyncStorage.removeItem as jest.Mock).mockImplementation(async (key: string) => { mockStorage.delete(key); });
  (AsyncStorage.getAllKeys as jest.Mock).mockImplementation(async () => [...mockStorage.keys()]);
  (AsyncStorage.multiGet as jest.Mock).mockImplementation(async (keys: string[]) => keys.map((key) => [key, mockStorage.get(key) ?? null]));
  (AsyncStorage.multiRemove as jest.Mock).mockImplementation(async (keys: string[]) => { keys.forEach((key) => mockStorage.delete(key)); });

  api.getProject.mockResolvedValue(ok(projectFixture));
  api.saveArtifactRevision.mockResolvedValue(ok({ revisionId: "new-revision" }));
  api.resolveArtifactConflict.mockResolvedValue(ok({}));
  api.completeProject.mockResolvedValue(ok({}));
  api.saveReflection.mockResolvedValue(ok({}));
  api.addPortfolioEntry.mockResolvedValue(ok(portfolioEntry));
  api.getPortfolio.mockResolvedValue(ok({ entries: [] }));
  api.getSharedPortfolio.mockResolvedValue(ok({ entries: [] }));
  api.getSupportAudiences.mockResolvedValue(ok({ audiences: [] }));
  api.getPinnedRevision.mockResolvedValue(ok({ revisionId: "pinned-revision", content: { kind: "text", text: "Pinned garden plan" } }));
  api.previewPortfolioShare.mockResolvedValue(ok({
    revision: { revisionId: "pinned-revision", content: { kind: "text", text: "Pinned garden plan" } },
    copyNotice: "portfolio.downloadedCopiesNotice",
    members: [{ displayName: "Caregiver" }],
  }));
  api.revokePortfolioShare.mockResolvedValue(ok({}));
  api.getLearnerGoals.mockResolvedValue(ok({ goals: [] }));
  api.getSupportCard.mockResolvedValue({ ok: false, kind: "invalid", status: 404, error: "support_card_not_found", body: null });
  api.previewSupportCardShare.mockImplementation(async ({ audienceId, cardVersion }: { audienceId: string; cardVersion: number }) =>
    ok({ audienceId, cardVersion, subjectId: "rev-3", previewDigest: "digest-3", recipients: [audienceId], policyNotice: null }),
  );
  api.getTeacherClasses.mockResolvedValue(ok({ classes: [{ classId: "class-1", name: "Room 1" }] }));
  api.getClassObjectives.mockResolvedValue(ok({ objectives: [{ objectiveId: "objective-1", label: "Plants", subject: "science" }] }));
  api.getClassPrepare.mockResolvedValue(ok({ contract: "classroom-prepare/v1", audience: "teacher_only", classroom: { classroomId: "class-1", name: "Room 1", role: "lead" }, assignment: { assignmentId: "objective-1", version: 1, status: "active", title: "Plants", subject: "science", objectiveSnapshot: null, objectiveRef: "plants" }, learners: [{ learnerId: "learner-1", displayName: "Ari", inAssignment: true, evidence: null, accessNeeds: [], preview: { method: "GET", path: "/api/learning/projects/learner-1" }, supportCard: { service: "family-svc", path: "/api/family/support-card/learner-1" } }], representativePreview: null, evidenceNote: "teacher_only" }));
  api.createClassGroup.mockResolvedValue(ok({ groupId: "group-1", version: 4 }));
  api.updateClassGroup.mockResolvedValue(ok({ version: 5 }));
  api.deleteClassGroup.mockResolvedValue(ok({}));
  api.createClassSession.mockResolvedValue(ok({ sessionId: "session-1", classId: "class-1", objectiveId: "objective-1", state: "active", seq: 1 }));
  api.getClassroomLive.mockResolvedValue(ok(liveFixture));
  api.getClassroomGroupsForClass.mockResolvedValue(ok({ groups: [{ groupId: "group-1", classroomId: "class-1", objectiveRef: "plants", displayName: "Garden team", status: "active", version: 4, learnerIds: ["learner-1"], createdAt: "2026-01-01T00:00:00.000Z", dissolvedAt: null }] }));
  api.sendClassroomCommand.mockResolvedValue(ok({ command: { disposition: "applied" }, session: {}, replayed: false }));
  api.getOfflineCatalog.mockResolvedValue(ok({ packages: [] }));
  api.getLearnerCoLearningStatus.mockResolvedValue(ok({ contract: "co-learning/v1", sessionId: "co-learning-1", status: "invited", version: 1, mode: "paired_device", adultPresent: false, adultDisplayName: null, invite: null, nextActions: ["keep_going_with_tutor"] }));
  api.createCoLearningInvitation.mockResolvedValue(ok({ invitationId: "inv-1", coLearningId: "co-learning-1", sessionId: "co-learning-1", code: "ABC12345", expiresAt: new Date(Date.now() + 60_000).toISOString(), status: "invited", nextActions: ["keep_going_with_tutor"] }));
  api.joinCoLearning.mockResolvedValue(failed("forbidden", "invite_expired", { error: { code: "invite_expired" } }));
  api.getCoLearningSession.mockResolvedValue(ok({ contract: "co-learning/v1", sessionId: "co-learning-1", learnerId: "learner-1", lessonSessionId: "lesson-1", status: "active", version: 2, mode: "paired_device", initiatedBy: "learner", joinedByMe: true, joinedAt: null, handedBackAt: null, inviteExpiresAt: null, endedAt: null, debriefAvailable: false, lesson: { title: "Fractions warm-up", subject: "math", goal: { objective: "Review fractions", whyItMatters: "Build fluency" } } }));
  api.getCoLearningCoach.mockResolvedValue(ok({ contract: "co-learning-cues/v1", sessionId: "co-learning-1", status: "active", version: 1, lessonSessionId: "lesson-1", lessonStateVersion: 1, language: { instruction: null, ui: null }, adultRole: "guardian", goal: { objective: "Learn about plants", whyItMatters: null, skillCode: null }, currentStep: { stepId: "step-1", kind: "lesson", stage: null, prompt: "Look closely", isCheck: true, position: { index: 0, total: 1 } }, cue: { text: "SECRET COACH CUE", source: "authored_hint", answerBearing: true }, lookFor: null, itemEffect: "unconfirmed", freshCheckRequired: true, answerBearingWithheld: true, options: [], cuePolicy: { version: "co-learning-cues/v1", contentReview: "reviewed" } }));
  api.leaveCoLearning.mockResolvedValue(ok({}));
});

describe("mobile learning-experience screens", () => {
  it("sends each conflict resolution with the two distinct revision IDs", async () => {
    api.saveArtifactRevision.mockResolvedValue(failed("conflict", "revision_conflict", {
      theirs: { revisionId: "theirs-revision", content: { kind: "text", text: "THEIRS TEXT" } },
      yours: { revisionId: "mine-revision" },
    }));
    render(<LearnerProjectWorkspace />);
    const editor = await screen.findByLabelText("projects.artifactTextLabel");

    const choices = [
      {
        label: "projects.keepMine",
        body: { keepRevisionId: "mine-revision", discardRevisionId: "theirs-revision" },
      },
      {
        label: "projects.keepOther",
        body: { keepRevisionId: "theirs-revision", discardRevisionId: "mine-revision" },
      },
      {
        label: "projects.putBothTogether",
        body: { keepRevisionId: "theirs-revision", mergedContent: { kind: "text", text: "THEIRS TEXT\n\nMINE TEXT" } },
      },
    ];

    for (const [index, choice] of choices.entries()) {
      fireEvent.changeText(editor, "MINE TEXT");
      fireEvent.press(screen.getByLabelText("projects.saveVersion"));
      await waitFor(() => expect(screen.getByLabelText("projects.keepMine")).toBeTruthy());
      fireEvent.press(screen.getByLabelText(choice.label));
      await waitFor(() => expect(api.resolveArtifactConflict).toHaveBeenCalledTimes(index + 1));
      expect(api.resolveArtifactConflict.mock.calls[index][2]).toEqual(choice.body);
    }
  });

  it("keeps project drafts across remounts but never shows another account's draft", async () => {
    const first = render(<LearnerProjectWorkspace />);
    const editor = await screen.findByLabelText("projects.artifactTextLabel");
    fireEvent.changeText(editor, "Saved only for this account");
    await waitFor(() => expect(mockStorage.get("lx:draft:learner-1:project-1:artifact-1")).toBe("Saved only for this account"));
    first.unmount();

    const sameAccount = render(<LearnerProjectWorkspace />);
    fireEvent.press(await screen.findByLabelText("projects.keepDraft"));
    const restored = await screen.findByLabelText("projects.artifactTextLabel");
    await waitFor(() => expect(restored.props.value).toBe("Saved only for this account"));
    sameAccount.unmount();

    mockUserId = "learner-2";
    render(<LearnerProjectWorkspace />);
    const isolated = await screen.findByLabelText("projects.artifactTextLabel");
    await waitFor(() => expect(isolated.props.value).not.toBe("Saved only for this account"));
  });

  it("RT-05: reopening with no draft shows the saved revision", async () => {
    render(<LearnerProjectWorkspace />);
    const editor = await screen.findByLabelText("projects.artifactTextLabel");
    await waitFor(() => expect(editor.props.value).toBe("Starting plan"));
    expect(screen.queryByTestId("project-draft-choice")).toBeNull();
  });

  it("RT-05: a stored draft that differs asks the child to choose", async () => {
    mockStorage.set("lx:draft:learner-1:project-1:artifact-1", "My new idea");
    const first = render(<LearnerProjectWorkspace />);
    expect(await screen.findByTestId("project-draft-choice")).toBeTruthy();
    fireEvent.press(screen.getByLabelText("projects.keepDraft"));
    expect((await screen.findByLabelText("projects.artifactTextLabel")).props.value).toBe("My new idea");
    first.unmount();

    render(<LearnerProjectWorkspace />);
    fireEvent.press(await screen.findByLabelText("projects.useSaved"));
    expect((await screen.findByLabelText("projects.artifactTextLabel")).props.value).toBe("Starting plan");
    await waitFor(() => expect(mockStorage.has("lx:draft:learner-1:project-1:artifact-1")).toBe(false));
  });

  it("RT-05: saving after reopening without edits, or with an empty editor, never replaces the revision", async () => {
    render(<LearnerProjectWorkspace />);
    const editor = await screen.findByLabelText("projects.artifactTextLabel");
    await waitFor(() => expect(editor.props.value).toBe("Starting plan"));
    fireEvent.press(screen.getByLabelText("projects.saveVersion"));
    expect(await screen.findByText("projects.nothingToSave")).toBeTruthy();
    fireEvent.changeText(editor, "   ");
    fireEvent.press(screen.getByLabelText("projects.saveVersion"));
    expect(await screen.findByText("projects.emptyNotSaved")).toBeTruthy();
    expect(api.saveArtifactRevision).not.toHaveBeenCalled();
  });

  it("completes a project using its baseVersion after reflection is skipped", async () => {
    render(<LearnerProjectWorkspace />);
    expect(await screen.findByText("projects.contributions.me")).toBeTruthy();
    expect(screen.getByText(/projects\.earlierVersion/)).toBeTruthy();
    fireEvent.press(screen.getByLabelText("projects.addToPortfolio"));
    await waitFor(() => expect(api.addPortfolioEntry).toHaveBeenCalledWith({
      learnerId: "learner-1",
      projectId: "project-1",
      artifactId: "artifact-1",
      revisionId: "base-revision",
      title: "Garden plan",
    }));
    fireEvent.press(await screen.findByLabelText("reflection.skip"));
    await waitFor(() => expect(api.completeProject).toHaveBeenCalledWith("project-1", 7));
    expect(api.saveReflection).not.toHaveBeenCalled();
  });

  it("does not render project list items when project data is unavailable", async () => {
    api.listProjects.mockResolvedValue(failed("unavailable"));
    api.listProjectTemplates.mockResolvedValue(failed("unavailable"));
    render(<LearnerProjects />);
    await screen.findByText("templatesUnavailable");
    expect(screen.getByText("shared.unavailable.body")).toBeTruthy();
    expect(screen.queryByText("projects.noTemplates")).toBeNull();
    expect(screen.queryByText("projects.spaceReady")).toBeNull();
    expect(screen.queryByText("A tiny garden")).toBeNull();
  });

  it("previews the pinned portfolio revision before sharing and preserves revoke/download notes", async () => {
    api.getPortfolio.mockResolvedValue(ok({ entries: [portfolioEntry] }));
    api.getSupportAudiences.mockResolvedValue(ok({ audiences: [
      { relationshipId: "guardian-1", kind: "guardian", label: "Caregiver" },
      { relationshipId: "teacher-1", kind: "teacher", label: "Teacher" },
    ] }));
    let resolveTeacherPreview!: () => void;
    api.previewPortfolioShare.mockImplementation((_entryId, kind) => {
      const preview = ok({
        revision: { revisionId: "pinned-revision", content: { kind: "text" as const, text: "Pinned garden plan" } },
        copyNotice: "portfolio.downloadedCopiesNotice",
        members: [{ displayName: kind === "teacher" ? "Teacher" : "Caregiver" }],
      });
      if (kind === "teacher") return new Promise((resolve) => { resolveTeacherPreview = () => resolve(preview); });
      return Promise.resolve(preview);
    });
    api.sharePortfolioEntry.mockResolvedValue(ok({ shareId: "share-2", revisionId: "pinned-revision", audience: [{ kind: "guardian", label: "Caregiver" }], state: "active", createdAt: "2026-01-02T00:00:00.000Z", downloadedCopies: 0 }));
    render(<LearnerPortfolio />);
    fireEvent.press(await screen.findByLabelText("portfolio.previewAsAudience"));
    await screen.findByText("Pinned garden plan");
    expect(screen.getByText("portfolio.privateByDefault")).toBeTruthy();
    expect(screen.getByText("portfolio.downloadedCopies")).toBeTruthy();
    expect(screen.getByText("portfolio.downloadedCopiesNotice")).toBeTruthy();

    fireEvent.press(await screen.findByLabelText("Caregiver"));
    await waitFor(() => expect(api.previewPortfolioShare).toHaveBeenCalledWith("entry-1", "guardian"));
    await waitFor(() => expect(screen.getByLabelText("portfolio.shareThisVersion").props.accessibilityState?.disabled).toBe(false));
    fireEvent.press(screen.getByLabelText("Teacher"));
    expect(screen.getByLabelText("portfolio.shareThisVersion").props.accessibilityState?.disabled).toBe(true);
    await act(async () => { resolveTeacherPreview(); });
    await waitFor(() => expect(screen.getByLabelText("portfolio.shareThisVersion").props.accessibilityState?.disabled).toBe(false));
    fireEvent.press(screen.getByLabelText("portfolio.shareThisVersion"));
    await waitFor(() => expect(api.sharePortfolioEntry).toHaveBeenCalledWith("entry-1", {
      audience: [{ kind: "teacher", relationshipId: "teacher-1" }],
      revisionId: "pinned-revision",
    }));
    expect(api.previewPortfolioShare.mock.invocationCallOrder[0]).toBeLessThan(api.sharePortfolioEntry.mock.invocationCallOrder[0]);
    fireEvent.press(screen.getAllByLabelText("portfolio.revoke")[0]);
    await waitFor(() => expect(api.revokePortfolioShare).toHaveBeenCalledWith("share-1"));
  });

  it("labels a forbidden pinned revision as unshared", async () => {
    api.getSharedPortfolio.mockResolvedValue(ok({ entries: [{ ...portfolioEntry, visibility: "shared" }] }));
    api.getPinnedRevision.mockResolvedValue(failed("forbidden", "forbidden"));
    const { getByText } = render(<ParentPortfolio />);
    expect(await screen.findByText("portfolio.thisWasUnshared")).toBeTruthy();
    expect(getByText("portfolio.pinnedVersion")).toBeTruthy();
    expect(api.getSharedPortfolio).toHaveBeenCalledWith("learner-1");
  });

  it("posts reflection Skip with skipped true", async () => {
    mockIntent.query = { workKind: "project", workId: "project-1" };
    render(<LearnerVoice />);
    fireEvent.press(await screen.findByLabelText("reflection.skip"));
    await waitFor(() => expect(api.saveReflection).toHaveBeenCalledWith(expect.objectContaining({
      learnerId: "learner-1",
      workRef: { kind: "project", id: "project-1" },
      skipped: true,
    })));
  });

  it("requires support-card preview before sharing and retains fields after policy_conflict", async () => {
    api.getSupportCard.mockResolvedValue(ok({
      learnerId: "learner-1",
      version: 3,
      strengths: ["Curious"],
      preferences: ["Pictures"],
      helpfulSupport: ["Time"],
      requests: [],
      shares: [],
    }));
    // The API labels an audience with its kind; the screen shows the message (design sweep P3).
    api.getSupportAudiences.mockResolvedValue(ok({ audiences: [
      { relationshipId: "guardian-1", kind: "guardians", label: "guardians" },
      { relationshipId: "teacher-1", kind: "teachers", label: "teachers" },
    ] }));
    api.shareSupportCard.mockResolvedValue(failed("conflict", "policy_conflict", { error: "policy_conflict" }));
    render(<LearnerVoice />);
    await screen.findByLabelText("voice.cardFields.strengths");
    expect(screen.getByLabelText("voice.shareCard").props.accessibilityState?.disabled).toBe(true);
    const strengths = screen.getByLabelText("voice.cardFields.strengths");
    fireEvent.changeText(strengths, "Pictures and drawing");
    fireEvent.press(screen.getByLabelText("Caregiver"));
    fireEvent.press(screen.getByLabelText("voice.previewBeforeSharing"));
    await waitFor(() => expect(screen.getByLabelText("voice.shareCard").props.accessibilityState?.disabled).toBe(false));
    fireEvent.press(screen.getByLabelText("Teacher"));
    await waitFor(() => expect(screen.getByLabelText("voice.shareCard").props.accessibilityState?.disabled).toBe(true));
    fireEvent.press(screen.getByLabelText("voice.previewBeforeSharing"));
    await waitFor(() => expect(screen.getByLabelText("voice.shareCard").props.accessibilityState?.disabled).toBe(false));
    fireEvent.press(screen.getByLabelText("voice.shareCard"));
    await waitFor(() => expect(api.shareSupportCard).toHaveBeenCalled());
    expect(api.shareSupportCard).toHaveBeenCalledWith(expect.objectContaining({ relationshipIds: ["teacher-1"] }));
    await waitFor(() => expect(screen.getByLabelText("voice.cardFields.strengths").props.value).toBe("Pictures and drawing"));
  });

  it("maps parent join errors and confirms before showing the coach, hiding an independent-check cue", async () => {
    render(<ParentCoLearningJoin />);
    fireEvent.changeText(screen.getByLabelText("coLearning.learnerCodeLabel"), "ABC12345");
    fireEvent.press(screen.getByLabelText("coLearning.join"));
    expect(await screen.findByText("coLearning.errors.invitationExpired")).toBeTruthy();

    mockIntent.query = {};
    const sessionView = render(<ParentCoLearningSession />);
    await screen.findByLabelText("coLearning.confirm");
    expect(screen.getByText("Confirm helping Ari Rivera before coaching.")).toBeTruthy();
    expect(screen.getByText("Lesson: Fractions warm-up")).toBeTruthy();
    expect(screen.getByText("Goal: Review fractions")).toBeTruthy();
    expect(screen.queryByText("SECRET COACH CUE")).toBeNull();
    expect(api.getCoLearningCoach).not.toHaveBeenCalled();
    fireEvent.press(screen.getByLabelText("coLearning.confirm"));
    expect(await screen.findByText("coLearning.answersWithheld")).toBeTruthy();
    expect(screen.queryByText("SECRET COACH CUE")).toBeNull();
    sessionView.unmount();
  });

  it("leaves a co-learning session when the adult says this is not their child", async () => {
    render(<ParentCoLearningSession />);
    fireEvent.press(await screen.findByLabelText("coLearning.notMyChild"));
    await waitFor(() => expect(api.leaveCoLearning).toHaveBeenCalledWith("co-learning-1", "wrong_learner"));
    expect(mockNavigate).toHaveBeenCalledWith("parent-co-learning");
  });

  it("shows adult offers on the learner surface and accepts through the session action", async () => {
    mockIntent.query.coLearningSessionId = "offer-1";
    api.getLearnerCoLearningStatus.mockResolvedValue(ok({
      contract: "co-learning/v1",
      sessionId: "offer-1",
      status: "invited",
      version: 1,
      mode: "paired_device",
      adultPresent: false,
      adultDisplayName: "Caregiver",
      invite: null,
      nextActions: ["accept_adult", "decline_adult"],
    }));
    api.acceptCoLearningOffer.mockResolvedValue(ok({
      contract: "co-learning/v1",
      sessionId: "offer-1",
      status: "active",
      version: 2,
      mode: "paired_device",
      adultPresent: true,
      adultDisplayName: "Caregiver",
      invite: null,
      nextActions: ["keep_going_with_tutor"],
    }));
    render(<CoLearningLearnerPanel sessionId="lesson-1" />);
    fireEvent.press(await screen.findByLabelText("coLearning.learnerAccept"));
    await waitFor(() => expect(api.acceptCoLearningOffer).toHaveBeenCalledWith("offer-1"));
  });

  it("renders only the ask button while co-learning is available and idle", () => {
    render(<CoLearningLearnerPanel sessionId="session-1" />);
    expect(screen.getByLabelText("Ask a grown-up to help")).toBeTruthy();
    expect(screen.queryByText("Learning with a grown-up")).toBeNull();
  });

  it("shows the invitation card and code after creating a co-learning invitation", async () => {
    api.createCoLearningInvitation.mockResolvedValue(ok({
      invitationId: "inv-1",
      coLearningId: "co-learning-1",
      sessionId: "co-learning-1",
      code: "ABC12345",
      expiresAt: new Date(Date.now() + 60_000).toISOString(),
      status: "invited",
      nextActions: ["keep_going_with_tutor"],
    }));
    render(<CoLearningLearnerPanel sessionId="session-1" />);
    fireEvent.press(screen.getByLabelText("Ask a grown-up to help"));
    expect(await screen.findByText("Learning with a grown-up")).toBeTruthy();
    expect(await screen.findByText("ABC12345")).toBeTruthy();
  });

  it("renders nothing when co-learning is unavailable", () => {
    mockCoLearningAvailable = false;
    const panel = render(<CoLearningLearnerPanel sessionId="session-1" />);
    expect(panel.toJSON()).toBeNull();
  });

  it("keeps the live board on the current session and sequence, labels stale evidence, and handles stale commands", async () => {
    jest.useFakeTimers();
    let poll = 0;
    api.getClassroomLive.mockImplementation(async () => {
      poll += 1;
      if (poll === 1) return ok(liveFixture);
      if (poll === 2) return ok({ ...liveFixture, sessionId: "other-session", seq: 9, learners: [{ ...liveFixture.learners[0], displayName: "Wrong session" }] });
      return ok({ ...liveFixture, seq: 2, learners: [{ ...liveFixture.learners[0], displayName: "Stale sequence" }] });
    });
    render(<TeacherTeachLive />);
    await act(async () => { await Promise.resolve(); await Promise.resolve(); });
    expect(screen.getByText("Ari")).toBeTruthy();
    expect(screen.getByText("classroom.signalValues.progressing · classroom.freshnessValues.stale")).toBeTruthy();
    await act(async () => { jest.advanceTimersByTime(10_000); await Promise.resolve(); await Promise.resolve(); });
    await act(async () => { jest.advanceTimersByTime(10_000); await Promise.resolve(); await Promise.resolve(); });
    expect(screen.queryByText("Wrong session")).toBeNull();
    expect(screen.queryByText("Stale sequence")).toBeNull();
    jest.useRealTimers();

    fireEvent.press(screen.getByLabelText("classroom.pauseAll"));
    await waitFor(() => expect(api.sendClassroomCommand).toHaveBeenCalledWith("session-1", { type: "pause_all", expectedSeq: 3 }));
    expect(screen.getByText("classroom.commandDisposition.applied")).toBeTruthy();
    fireEvent.press(screen.getByLabelText("classroom.startGroup"));
    await waitFor(() => expect(api.sendClassroomCommand).toHaveBeenLastCalledWith("session-1", { type: "start_group", targets: { groupId: "group-1" }, expectedSeq: 3 }));
    api.sendClassroomCommand.mockResolvedValue(failed("conflict", "stale_session", { error: "stale_session" }));
    fireEvent.press(screen.getByLabelText("classroom.resumeAll"));
    await waitFor(() => expect(screen.getByText("classroom.staleCommand")).toBeTruthy());
  });

  it("supports group rename and delete using the version returned at creation", async () => {
    render(<TeacherTeach />);
    fireEvent.press(await screen.findByLabelText("Room 1"));
    fireEvent.press(await screen.findByLabelText("Plants"));
    fireEvent.press(await screen.findByLabelText("Ari"));
    fireEvent.changeText(screen.getByLabelText("classroom.groupName"), "Garden team");
    fireEvent.press(screen.getByLabelText("classroom.createGroup"));
    await waitFor(() => expect(api.createClassGroup).toHaveBeenCalledWith("class-1", { objectiveId: "plants", name: "Garden team", learnerIds: ["learner-1"] }));
    fireEvent.press(screen.getByLabelText("classroom.renameGroup"));
    await waitFor(() => expect(api.updateClassGroup).toHaveBeenCalledWith("class-1", "group-1", { name: "Garden team", learnerIds: ["learner-1"], baseVersion: 4 }));
    fireEvent.press(screen.getByLabelText("classroom.deleteGroup"));
    await waitFor(() => expect(api.deleteClassGroup).toHaveBeenCalledWith("class-1", "group-1"));
  });

  it("approves classroom review recommendations only through the server-provided route", async () => {
    const approveVia = { method: "POST" as const, path: "/api/learning/assignments" as const, body: { assignmentId: "assignment-1", action: "approve", title: "Plant needs follow-up" } };
    api.getClassroomReview.mockResolvedValue(ok({
      contract: "classroom-review/v1",
      sessionId: "session-1",
      status: "ended",
      asOf: "2026-01-01T00:00:00.000Z",
      assignment: { id: "assignment-1", version: 2, title: "Plant needs", objectiveRef: "plants" },
      attendance: {},
      understanding: [],
      misconceptions: [],
      misconceptionsReason: null,
      needsCheckIn: [],
      workToReview: [],
      nextTeaching: [{ kind: "small_group_reteach", title: "Small-group reteach: Plants", reason: "consecutive_incorrect_checks", learnerIds: [], approveVia }],
    }));
    api.approveClassroomNextTeaching.mockResolvedValue(ok({ approved: true }));
    render(<TeacherTeachReview />);
    await waitFor(() => expect(screen.getByText("Small-group reteach")).toBeTruthy());
    // The wire `reason` code renders as reviewed copy, never as the code itself
    // (gate UI-STR-03).
    await waitFor(() => expect(screen.getByText("recommendationReasons.consecutive_incorrect_checks")).toBeTruthy());
    fireEvent.press(screen.getByText("Create assignment: Plant needs follow-up"));
    await waitFor(() => expect(api.approveClassroomNextTeaching).toHaveBeenCalledWith(approveVia));
    await waitFor(() => expect(screen.getByText("classroom.approved")).toBeTruthy());
  });

  it("shows an honest unavailable download state and queued attempts as Waiting to check", async () => {
  mockStorage.set("lx:operations:learner-1", JSON.stringify([{
    opId: "operation-1",
    kind: "completion_ready",
      createdAt: "2026-01-01T00:00:00.000Z",
      payload: { answer: "work remains local" },
      learnerId: "learner-1",
      packageId: "package-1",
      packageVersion: "v1",
      pendingValidation: true,
    }]));
    render(<LearnerDownloadsLifecycle />);
    expect(await screen.findByText("Can't verify downloads on this build yet.")).toBeTruthy();
    expect(await screen.findByText("Waiting to check")).toBeTruthy();
  });

  it("keeps Ready unreachable and the grant route untouched without a verifier", async () => {
    api.getOfflineCatalog.mockResolvedValue(ok({ packages: [{
      packageId: "package-1",
      packageKey: "package-1",
      version: 1,
      title: "Offline garden",
      objectives: [],
      languages: ["en"],
      accessModes: ["practice"],
      totalBytes: 8,
      worksOffline: ["practice"],
      notAvailableOffline: ["feedback"],
      localFeedback: "practice_only",
    }] }));
    render(<LearnerDownloadsLifecycle />);
    expect(await screen.findByText("Can't verify downloads on this build yet.")).toBeTruthy();
    expect(screen.queryByText("offline.availableInApp")).toBeNull();
    expect(api.createOfflineGrant).not.toHaveBeenCalled();
  });

  it("never renders coach cues or goal text in the learner co-learning panel", async () => {
    const panel = render(<CoLearningLearnerPanel sessionId="session-1" />);
    await act(async () => { await Promise.resolve(); });
    const rendered = JSON.stringify(panel.toJSON());
    expect(rendered).not.toContain("SECRET COACH CUE");
    expect(rendered).not.toContain("Learn about plants");
  });

  it("joins an active classroom live session from ClassroomLearnerBanner and navigates to the stage assignment", async () => {
    api.getLearnerClassroomSession.mockResolvedValue(ok({
      active: true,
      state: "working",
      session: {
        sessionId: "live-session-42",
        effectiveState: "working",
        classroomName: "Room 1",
        lessonEntry: {
          action: "prepare_lesson",
          path: "/api/learning/lesson-shell/prepare",
          body: { assignmentId: "assignment-42", assignmentVersion: 3, tutorSlug: "nova" },
        },
      },
    }));
    api.joinLearnerClassroom.mockResolvedValue(ok({
      sessionId: "live-session-42",
      status: "live",
      effectiveState: "working",
      lessonEntry: {
        action: "prepare_lesson",
        path: "/api/learning/lesson-shell/prepare",
        body: { assignmentId: "assignment-42", assignmentVersion: 3, tutorSlug: "nova" },
      },
    }));

    render(<ClassroomLearnerBanner />);
    const joinButton = await screen.findByLabelText("classroom.joinClass");
    expect(screen.getByText("Room 1")).toBeTruthy();

    fireEvent.press(joinButton);
    await waitFor(() => expect(api.joinLearnerClassroom).toHaveBeenCalledWith("live-session-42"));
    expect(mockNavigate).toHaveBeenCalledWith(
      "stage",
      expect.objectContaining({
        stageTutor: "nova",
        intent: expect.objectContaining({
          screen: "stage",
          params: { tutorId: "nova" },
          query: {
            mode: "homework",
            assignmentId: "assignment-42",
            assignmentVersion: "3",
          },
        }),
      }),
    );
  });
});
