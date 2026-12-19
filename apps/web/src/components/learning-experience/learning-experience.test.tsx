// @vitest-environment jsdom
import * as React from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { NextIntlClientProvider } from "next-intl";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import messages from "../../../messages/en.json";

const lxMocks = vi.hoisted(() => ({
  getAdultLiveLesson: vi.fn(),
  getProject: vi.fn(),
  completeProject: vi.fn(),
  getProjectCapabilities: vi.fn(),
  completeProjectMilestone: vi.fn(),
  requestProjectFeedback: vi.fn(),
  submitProjectReflection: vi.fn(),
  uploadProjectPhoto: vi.fn(),
  revisionConflictDetails: vi.fn(),
  listSupportAudiences: vi.fn(),
  getLearnerVoiceOverview: vi.fn(),
  getLearnerSupportCard: vi.fn(),
  createLearnerVoiceGoal: vi.fn(),
  updateLearnerVoiceGoal: vi.fn(),
  createSupportCardRevision: vi.fn(),
  previewLearnerVoiceShare: vi.fn(),
  createLearnerVoiceShare: vi.fn(),
  revokeLearnerVoiceShare: vi.fn(),
  submitLearnerVoiceReflection: vi.fn(),
  listAdultSharedVoice: vi.fn(),
  acknowledgeLearnerVoiceShare: vi.fn(),
  saveArtifactRevision: vi.fn(),
  resolveArtifactConflict: vi.fn(),
  decideProjectSuggestion: vi.fn(),
  listProjects: vi.fn(),
  listProjectTemplates: vi.fn(),
  listPortfolio: vi.fn(),
  addPortfolioEntry: vi.fn(),
  getPortfolioEntryRevision: vi.fn(),
  previewPortfolioShare: vi.fn(),
  getPortfolioShare: vi.fn(),
  listPortfolioSharedWithMe: vi.fn(),
  sharePortfolioEntry: vi.fn(),
  revokePortfolioShare: vi.fn(),
}));

vi.mock("@/lib/api/learning-experience/projects", () => ({
  // The goal-report card fetches separately; "not available" renders nothing.
  getProjectGoalReport: async () => ({ status: "error", error: { code: "SERVICE_UNREACHABLE" } }),
  getProject: lxMocks.getProject,
  completeProject: lxMocks.completeProject,
  getProjectCapabilities: lxMocks.getProjectCapabilities,
  saveArtifactRevision: lxMocks.saveArtifactRevision,
  resolveArtifactConflict: lxMocks.resolveArtifactConflict,
  decideProjectSuggestion: lxMocks.decideProjectSuggestion,
  completeProjectMilestone: lxMocks.completeProjectMilestone,
  requestProjectFeedback: lxMocks.requestProjectFeedback,
  submitProjectReflection: lxMocks.submitProjectReflection,
  uploadProjectPhoto: lxMocks.uploadProjectPhoto,
  revisionConflictDetails: lxMocks.revisionConflictDetails,
  listProjects: lxMocks.listProjects,
  listProjectTemplates: lxMocks.listProjectTemplates,
  listPortfolio: lxMocks.listPortfolio,
  addPortfolioEntry: lxMocks.addPortfolioEntry,
  getPortfolioEntryRevision: lxMocks.getPortfolioEntryRevision,
  previewPortfolioShare: lxMocks.previewPortfolioShare,
  getPortfolioShare: lxMocks.getPortfolioShare,
  listPortfolioSharedWithMe: lxMocks.listPortfolioSharedWithMe,
  sharePortfolioEntry: lxMocks.sharePortfolioEntry,
  revokePortfolioShare: lxMocks.revokePortfolioShare,
}));

vi.mock("@/lib/api/learning-experience/learner-voice", () => ({
  listSupportAudiences: lxMocks.listSupportAudiences,
  getLearnerVoiceOverview: lxMocks.getLearnerVoiceOverview,
  getLearnerSupportCard: lxMocks.getLearnerSupportCard,
  createLearnerVoiceGoal: lxMocks.createLearnerVoiceGoal,
  updateLearnerVoiceGoal: lxMocks.updateLearnerVoiceGoal,
  createSupportCardRevision: lxMocks.createSupportCardRevision,
  previewLearnerVoiceShare: lxMocks.previewLearnerVoiceShare,
  createLearnerVoiceShare: lxMocks.createLearnerVoiceShare,
  revokeLearnerVoiceShare: lxMocks.revokeLearnerVoiceShare,
  submitLearnerVoiceReflection: lxMocks.submitLearnerVoiceReflection,
  listAdultSharedVoice: lxMocks.listAdultSharedVoice,
  acknowledgeLearnerVoiceShare: lxMocks.acknowledgeLearnerVoiceShare,
}));

vi.mock("@/lib/api/learning-experience/co-learning", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/api/learning-experience/co-learning")>()),
  getAdultLiveLesson: lxMocks.getAdultLiveLesson,
}));

import { CapabilityLinks } from "./CapabilityLinks";
import { ParentLiveLessonCard } from "./ParentCoLearning";
import { AdultPortfolio } from "./AdultPortfolio";
import { AdultSupportRequests } from "./AdultSupportRequests";
import { PortfolioExperience } from "./PortfolioExperience";
import { ProjectWorkspace } from "./ProjectWorkspace";
import { ProjectsExperience } from "./ProjectsExperience";
import { ReflectionForm } from "./ReflectionForm";
import { SaveStatus } from "./SaveStatus";
import { VoiceExperience } from "./VoiceExperience";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const runtimeMessages = { learningExperience: messages.learningExperience, subjectNames: messages.subjectNames };

let container: HTMLDivElement | null = null;
let root: Root | null = null;

function render(element: React.ReactElement) {
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  act(() => root!.render(<NextIntlClientProvider locale="en" timeZone="UTC" messages={runtimeMessages}>{element}</NextIntlClientProvider>));
}

async function settle() {
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
}

function click(label: string) {
  const buttons = Array.from(container!.querySelectorAll("button"));
  const button = buttons.find((item) => item.textContent?.trim() === label)
    ?? buttons.find((item) => item.textContent?.includes(label));
  if (!button) throw new Error(`Could not find button: ${label}`);
  act(() => button.click());
}

function setValueAndDispatch(element: HTMLInputElement | HTMLSelectElement, value: string) {
  const setter = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(element), "value")?.set;
  if (setter) setter.call(element, value);
  else element.value = value;
  act(() => element.dispatchEvent(new Event(element instanceof HTMLSelectElement ? "change" : "input", { bubbles: true })));
}

const project = {
  projectId: "project-1",
  learnerId: "account-1",
  version: 1,
  question: "How do plants grow?",
  objectives: [{ objectiveId: "objective-1", label: "Observe change", subject: "science" }],
  state: "active" as const,
  milestones: [],
  artifacts: [{
    artifactId: "artifact-1",
    title: "My notes",
    currentRevisionId: "revision-current",
    revisions: [{
      revisionId: "revision-current",
      parentRevisionId: null,
      createdAt: "2025-01-01T00:00:00.000Z",
      content: { kind: "text" as const, text: "Server text" },
      contributions: ["learner_authored" as const],
    }],
    conflict: null,
  }],
  feedback: [{ feedbackId: "feedback-1", revisionId: "revision-old", source: "tutor_ai" as const, text: "Nice start.", currency: "stale" as const, createdAt: "2025-01-01T00:00:00.000Z" }],
  suggestions: [{ suggestionId: "suggestion-1", revisionId: "revision-current", source: "tutor_ai" as const, text: "Add one more detail.", state: "proposed" as const }],
  workload: { plannerItemId: null },
  evidence: { state: "pending_review" as const, criteria: [] },
};

function setupProjectReads() {
  lxMocks.getProject.mockResolvedValue({ status: "success", data: project });
  lxMocks.getProjectCapabilities.mockResolvedValue({ status: "success", data: { cells: [] } });
  lxMocks.listSupportAudiences.mockResolvedValue({ status: "success", data: { audiences: [] } });
  lxMocks.revisionConflictDetails.mockImplementation((result) => {
    const details = (result as { error?: { details?: { body?: { error?: { details?: Record<string, unknown> } } } } }).error?.details?.body?.error?.details;
    if (!details?.head || !details.preserved || !details.artifact) return null;
    return {
      head: {
        revisionId: "revision-theirs",
        parentRevisionId: "revision-current",
        createdAt: "2025-01-02T00:00:00.000Z",
        content: { kind: "text", text: "Other version" },
        contributions: [],
      },
      preserved: { revisionId: "revision-mine", parentRevisionId: "revision-current", createdAt: "2025-01-01", content: { kind: "text", text: "My local words" }, contributions: [] },
      expectedVersion: 4,
    };
  });
}

const supportCard = {
  revisionId: "card-revision-4",
  revision: 4,
  strengths: [{ key: null, expression: { mode: "text" as const, value: "I notice details", symbolRefs: [] } }],
  preferences: [],
  usefulSupports: [],
  requests: [],
  shares: [],
};

function setupVoiceReads() {
  lxMocks.getLearnerVoiceOverview.mockResolvedValue({
    status: "success",
    data: { goals: [], shares: [], reviewItems: [], policy: {} },
  });
  lxMocks.getLearnerSupportCard.mockResolvedValue({
    status: "success",
    data: { card: supportCard, currentRevision: 4 },
  });
}

beforeEach(() => {
  localStorage.clear();
  for (const mock of [
    lxMocks.getProject,
    lxMocks.getAdultLiveLesson,
    lxMocks.completeProject,
    lxMocks.getProjectCapabilities,
    lxMocks.completeProjectMilestone,
    lxMocks.requestProjectFeedback,
    lxMocks.submitProjectReflection,
    lxMocks.uploadProjectPhoto,
    lxMocks.revisionConflictDetails,
    lxMocks.listSupportAudiences,
    lxMocks.getLearnerVoiceOverview,
    lxMocks.getLearnerSupportCard,
    lxMocks.createLearnerVoiceGoal,
    lxMocks.updateLearnerVoiceGoal,
    lxMocks.createSupportCardRevision,
    lxMocks.previewLearnerVoiceShare,
    lxMocks.createLearnerVoiceShare,
    lxMocks.revokeLearnerVoiceShare,
    lxMocks.submitLearnerVoiceReflection,
    lxMocks.listAdultSharedVoice,
    lxMocks.acknowledgeLearnerVoiceShare,
    lxMocks.saveArtifactRevision,
    lxMocks.resolveArtifactConflict,
    lxMocks.decideProjectSuggestion,
    lxMocks.listProjects,
    lxMocks.listProjectTemplates,
    lxMocks.listPortfolio,
    lxMocks.addPortfolioEntry,
    lxMocks.getPortfolioEntryRevision,
    lxMocks.previewPortfolioShare,
    lxMocks.getPortfolioShare,
    lxMocks.listPortfolioSharedWithMe,
    lxMocks.sharePortfolioEntry,
    lxMocks.revokePortfolioShare,
  ]) mock.mockReset();
  setupVoiceReads();
});

afterEach(() => {
  if (root) act(() => root!.unmount());
  root = null;
  container?.remove();
  container = null;
});

describe("server-flagged entry points and fail-closed reads", () => {
  const enabledFlags = {
    coLearningCoach: true,
    learnerProjectsPortfolio: true,
    classroomLiveSessions: true,
    offlineLearningPackages: true,
    learnerVoice: true,
  };

  it("hides links when server flags are off and shows only enabled links", () => {
    render(<CapabilityLinks learnerId="account-1" flags={{
      coLearningCoach: false,
      learnerProjectsPortfolio: false,
      classroomLiveSessions: false,
      offlineLearningPackages: false,
      learnerVoice: false,
    }} />);
    expect(container!.textContent).not.toContain("Projects");
    expect(container!.textContent).not.toContain("My goals");

    act(() => root!.unmount());
    root = null;
    container!.remove();
    container = null;
    render(<CapabilityLinks learnerId="account-1" flags={enabledFlags} />);
    expect(container!.textContent).toContain("Projects");
    expect(container!.textContent).toContain("My goals");
    expect(container!.textContent).toContain("Downloads");
    expect(container!.querySelector('a[href="/learner/downloads"]')).not.toBeNull();

    act(() => root!.unmount());
    root = null;
    container!.remove();
    container = null;
    render(<CapabilityLinks learnerId="account-1" role="parent" flags={enabledFlags} />);
    expect(container!.textContent).toContain("Help my child learn");
    expect(container!.textContent).toContain("Shared work");
    expect(container!.textContent).toContain("Support requests");
    expect(container!.querySelector('a[href="/parent/portfolio"]')).not.toBeNull();
    expect(container!.querySelector('a[href="/parent/support-requests"]')).not.toBeNull();
    expect(container!.querySelector('a[href="/parent/co-learning"]')).not.toBeNull();
  });

  it("offers a live parent lesson from the authorized learner live read", async () => {
    lxMocks.getAdultLiveLesson.mockResolvedValue({
      status: "success",
      data: {
        contract: "co-learning/v1",
        learnerId: "account-1",
        relationship: "parent",
        lessons: [{ lessonSessionId: "lesson-1", status: "live", subject: null, tutorSlug: null, objective: null, startedAt: null }],
        coLearning: [{ sessionId: "session-1", status: "active", joinedByMe: true }],
      },
    });
    render(<ParentLiveLessonCard learnerId="account-1" enabled />);
    await settle();
    expect(lxMocks.getAdultLiveLesson).toHaveBeenCalledWith("account-1");
    expect(container!.querySelector('a[href="/parent/co-learning/session-1"]')).not.toBeNull();
    expect(container!.textContent).toContain("Join lesson");
  });

  it("renders unavailable rather than project fixtures when a list read fails", async () => {
    lxMocks.listProjects.mockResolvedValue({ status: "error", error: { code: "not_found", message: "Not found", ref: "AIVO-SVC-404" } });
    lxMocks.listProjectTemplates.mockResolvedValue({ status: "success", data: { templates: [] } });
    lxMocks.getProjectCapabilities.mockResolvedValue({ status: "success", data: { cells: [] } });
    render(<ProjectsExperience learnerId="account-1" enabled />);
    await settle();

    expect(container!.textContent).toContain("We can’t open this right now");
    expect(container!.textContent).not.toContain("How do plants grow?");
    expect(container!.querySelectorAll("li")).toHaveLength(0);
  });

  it("shows offline help and a real back destination when a project list read is offline", async () => {
    lxMocks.listProjects.mockResolvedValue({ status: "error", error: { code: "SERVICE_UNREACHABLE", message: "Offline" } });
    lxMocks.listProjectTemplates.mockResolvedValue({ status: "success", data: { templates: [] } });
    lxMocks.getProjectCapabilities.mockResolvedValue({ status: "success", data: { cells: [] } });
    render(<ProjectsExperience learnerId="account-1" enabled />);
    await settle();

    expect(container!.textContent).toContain("You’re offline.");
    expect(container!.textContent).toContain("Try again");
    expect(container!.querySelector('a[href="/learner/work"]')?.textContent).toBe("Go back");
    expect(container!.querySelectorAll("li")).toHaveLength(0);
  });
});

describe("project artifact drafts and conflicts", () => {
  it("restores only the active account draft and clears it only after a successful write", async () => {
    setupProjectReads();
    const otherAccountKey = "lx:draft:account-1:project-1:artifact-1";
    const activeAccountKey = "lx:draft:account-2:project-1:artifact-1";
    localStorage.setItem(otherAccountKey, "Account one draft");
    localStorage.setItem(activeAccountKey, "Account two draft");
    lxMocks.saveArtifactRevision.mockResolvedValue({ status: "success", data: { ...project.artifacts[0].revisions[0], revisionId: "revision-new" } });
    render(<ProjectWorkspace learnerId="account-2" projectId="project-1" enabled />);
    await settle();

    const editor = container!.querySelector<HTMLTextAreaElement>('[aria-label="My notes text"]');
    expect(editor?.value).toBe("Account two draft");
    expect(container!.textContent).toContain("About an earlier version");
    click("Save a new version");
    await settle();

    expect(localStorage.getItem(activeAccountKey)).toBeNull();
    expect(localStorage.getItem(otherAccountKey)).toBe("Account one draft");
  });

  it("keeps a local draft after a failed write and shows both versions on conflict", async () => {
    setupProjectReads();
    const key = "lx:draft:account-1:project-1:artifact-1";
    localStorage.setItem(key, "My local words");
    lxMocks.saveArtifactRevision.mockResolvedValue({
      status: "error",
      error: {
        code: "revision_conflict",
        message: "Conflict",
        details: {
          body: {
            error: {
              details: {
                head: {
                  id: "revision-theirs",
                  baseRevisionId: "revision-current",
                  createdAt: "2025-01-02T00:00:00.000Z",
                  content: { blocks: [{ id: "text", type: "text", text: "Other version" }] },
                  provenance: { contributions: [] },
                },
                preserved: {
                  id: "revision-mine",
                  baseRevisionId: "revision-current",
                  createdAt: "2025-01-01T00:00:00.000Z",
                  content: { blocks: [{ id: "text", type: "text", text: "My local words" }] },
                  provenance: { contributions: [] },
                },
                artifact: { version: 4 },
              },
            },
          },
        },
      },
    });
    lxMocks.resolveArtifactConflict.mockResolvedValue({ status: "error", error: { code: "SERVICE_UNREACHABLE", message: "Offline" } });
    render(<ProjectWorkspace learnerId="account-1" projectId="project-1" enabled />);
    await settle();
    click("Save a new version");
    await settle();

    expect(container!.textContent).toContain("My local words");
    expect(container!.textContent).toContain("Other version");
    expect(localStorage.getItem(key)).toBe("My local words");
    click("Keep the other one");
    await settle();
    expect(lxMocks.resolveArtifactConflict).toHaveBeenCalledWith("project-1", "artifact-1", {
      keepRevisionId: "revision-theirs",
      discardRevisionId: "revision-mine",
      content: expect.objectContaining({ kind: "text", text: "Other version" }),
      expectedVersion: 4,
    });

    lxMocks.saveArtifactRevision.mockResolvedValue({ status: "error", error: { code: "SERVICE_UNREACHABLE", message: "Offline" } });
    click("Save a new version");
    await settle();
    expect(localStorage.getItem(key)).toBe("My local words");
  });

  it("keeps tutor ideas outside the editor until an accept write succeeds", async () => {
    setupProjectReads();
    lxMocks.decideProjectSuggestion.mockResolvedValue({ status: "error", error: { code: "SERVICE_UNREACHABLE", message: "Offline" } });
    render(<ProjectWorkspace learnerId="account-1" projectId="project-1" enabled />);
    await settle();

    const editor = container!.querySelector<HTMLTextAreaElement>('[aria-label="My notes text"]');
    expect(editor?.value).toBe("Server text");
    expect(container!.textContent).toContain("Add one more detail.");
    click("Accept");
    await settle();
    expect(editor?.value).toBe("Server text");
  });

  it("shows accepted tutor text in the editor only after the API accepts it", async () => {
    setupProjectReads();
    const acceptedProject = {
      ...project,
      artifacts: [{
        ...project.artifacts[0],
        currentRevisionId: "revision-accepted",
        revisions: [...project.artifacts[0].revisions, {
          revisionId: "revision-accepted",
          parentRevisionId: "revision-current",
          createdAt: "2025-01-02T00:00:00.000Z",
          content: { kind: "text" as const, text: "Server text\nAdd one more detail." },
          contributions: ["ai_suggestion_accepted" as const],
        }],
      }],
    };
    lxMocks.getProject.mockReset()
      .mockResolvedValueOnce({ status: "success", data: project })
      .mockResolvedValue({ status: "success", data: acceptedProject });
    lxMocks.decideProjectSuggestion.mockResolvedValue({ status: "success", data: {} });
    render(<ProjectWorkspace learnerId="account-1" projectId="project-1" enabled />);
    await settle();

    const editor = container!.querySelector<HTMLTextAreaElement>('[aria-label="My notes text"]');
    expect(editor?.value).toBe("Server text");
    click("Accept");
    await settle();

    expect(lxMocks.decideProjectSuggestion).toHaveBeenCalledWith("project-1", "suggestion-1", "accept");
    expect(container!.querySelector<HTMLTextAreaElement>('[aria-label="My notes text"]')?.value).toBe("Server text\nAdd one more detail.");
  });

  it("finishes a project with its base version and reloads on conflict", async () => {
    setupProjectReads();
    lxMocks.completeProject.mockResolvedValue({
      status: "error",
      error: { code: "stale_version", message: "Project changed" },
    });
    render(<ProjectWorkspace learnerId="account-1" projectId="project-1" enabled />);
    await settle();

    click("Finish project");
    await settle();

    expect(lxMocks.completeProject).toHaveBeenCalledWith("project-1", 1);
    expect(lxMocks.getProject).toHaveBeenCalledTimes(2);
    expect(container!.textContent).toContain("Your project changed. We’ve refreshed it—check your work and try again.");
  });
});

describe("reflection and portfolio sharing", () => {
  it("announces save progress politely", () => {
    render(<SaveStatus state="retry" />);
    expect(container!.querySelector('[aria-live="polite"]')?.textContent).toBe("Not saved yet — will retry");
  });

  it("posts skipped reflections and adult-assisted reflections", async () => {
    const submit = vi.fn().mockResolvedValue(undefined);
    render(<ReflectionForm onSubmit={submit} />);
    click("Skip");
    await settle();
    expect(submit).toHaveBeenLastCalledWith(expect.objectContaining({ skipped: true }));

    const checkbox = container!.querySelector<HTMLInputElement>('input[type="checkbox"]');
    expect(checkbox).not.toBeNull();
    act(() => checkbox!.click());
    act(() => container!.querySelector<HTMLButtonElement>("button")!.click());
    await settle();
    expect(submit).toHaveBeenLastCalledWith(expect.objectContaining({ skipped: false, assistedBy: "adult" }));
  });

  it("keeps portfolio entries private until preview and share, then reflects revoke", async () => {
    lxMocks.listPortfolio.mockResolvedValue({
      status: "success",
      data: {
        entries: [{
          entryId: "entry-1",
          projectId: "project-1",
          revisionId: "revision-1",
          title: "Plant notes",
          visibility: "private",
          shares: [],
        }],
      },
    });
    lxMocks.getPortfolioEntryRevision.mockResolvedValue({
      status: "success",
      data: {
        revisionId: "revision-1",
        parentRevisionId: null,
        createdAt: "2025-01-01T00:00:00.000Z",
        content: { kind: "text", text: "Pinned version text." },
        contributions: [],
      },
    });
    lxMocks.previewPortfolioShare.mockResolvedValue({
      status: "success",
      data: {
        audience: "guardians",
        audienceAvailable: true,
        unavailableReason: null,
        members: [{ userId: "adult-1", displayName: "My grown-up", relationship: "guardian" }],
        revision: {
          revisionId: "revision-1",
          parentRevisionId: null,
          createdAt: "2025-01-01T00:00:00.000Z",
          content: { kind: "text", text: "Pinned version text." },
          contributions: [],
        },
        mediaReady: true,
        copyNotice: "Copies already downloaded can’t be pulled back.",
      },
    });
    lxMocks.sharePortfolioEntry.mockResolvedValue({
      status: "success",
      data: {
        shareId: "share-1",
        revisionId: "revision-1",
        audience: "guardians",
        audienceNames: ["My grown-up"],
        state: "active",
        createdAt: "2025-01-01",
        copyNotice: "Copies already downloaded can’t be pulled back.",
      },
    });
    lxMocks.revokePortfolioShare.mockResolvedValue({ status: "success", data: {} });
    render(<PortfolioExperience learnerId="account-1" enabled />);
    await settle();

    expect(container!.textContent).toContain("Private");
    click("Preview as an audience");
    const selector = container!.querySelector<HTMLSelectElement>("select");
    setValueAndDispatch(selector!, "guardians");
    click("Preview as Guardians");
    await settle();
    expect(container!.textContent).toContain("Pinned version text.");
    setValueAndDispatch(selector!, "teachers");
    const shareButton = [...container!.querySelectorAll("button")].find((button) => button.textContent?.trim() === "Share this version")!;
    expect(shareButton.disabled).toBe(true);
    lxMocks.previewPortfolioShare.mockResolvedValue({
      status: "success",
      data: {
        audience: "teachers",
        audienceAvailable: true,
        unavailableReason: null,
        members: [{ userId: "teacher-1", displayName: "My teacher", relationship: "teacher" }],
        revision: {
          revisionId: "revision-1",
          parentRevisionId: null,
          createdAt: "2025-01-01T00:00:00.000Z",
          content: { kind: "text", text: "Pinned version text." },
          contributions: [],
        },
        mediaReady: true,
        copyNotice: "Copies already downloaded can’t be pulled back.",
      },
    });
    click("Preview as Teachers");
    await settle();
    expect(shareButton.disabled).toBe(false);
    click("Share this version");
    await settle();
    expect(lxMocks.sharePortfolioEntry).toHaveBeenCalledWith("entry-1", "teachers");
    click("Revoke");
    await settle();
    expect(container!.textContent).toContain("Revoked");
    expect(container!.textContent).toContain("Copies already downloaded can’t be pulled back.");
  });

  it("loads a parent's pinned revision and explains when it was unshared", async () => {
    lxMocks.listPortfolioSharedWithMe.mockResolvedValue({
      status: "success",
      data: {
        shares: [{
          shareId: "share-1",
          entryId: "entry-1",
          learnerId: "learner-1",
          revisionId: "revision-1",
          title: "Plant notes",
          audience: "guardians",
          status: "active",
        }],
      },
    });
    lxMocks.getPortfolioShare.mockResolvedValue({
      status: "error",
      error: { code: "FORBIDDEN", message: "Forbidden", ref: "AIVO-SVC-403" },
    });
    render(<AdultPortfolio learners={[{ id: "learner-1", name: "Ari" }]} />);
    await settle();

    expect(lxMocks.listPortfolioSharedWithMe).toHaveBeenCalledWith("learner-1");
    expect(lxMocks.getPortfolioShare).toHaveBeenCalledWith("share-1");
    expect(container!.textContent).toContain("This was unshared.");
  });

  it("posts skipped reflections to the family service without answers", async () => {
    lxMocks.submitLearnerVoiceReflection.mockResolvedValue({ status: "success", data: { reflection: {} } });
    render(<VoiceExperience learnerId="account-1" workKind="project" workId="project-1" enabled />);
    await settle();
    click("Skip");
    await settle();

    expect(lxMocks.submitLearnerVoiceReflection).toHaveBeenCalledWith(expect.objectContaining({
      projectId: "project-1",
      responses: {},
      skipped: true,
    }));
  });

  it("offers only the server's workload choices and retries the selected choice", async () => {
    lxMocks.createLearnerVoiceGoal
      .mockResolvedValueOnce({
        status: "error",
        error: {
          code: "workload_conflict",
          message: "not rendered",
          details: { body: { options: ["reduce_minutes", "save_without_time", "ask_adult"] } },
        },
      })
      .mockResolvedValueOnce({
        status: "success",
        data: {
          goal: {
            id: "goal-1",
            statement: { mode: "selection", value: "help", symbolRefs: [] },
            nextStep: null,
            objectiveRefs: [],
            projectId: null,
            status: "paused",
            minutesPerWeek: 180,
            workloadFit: "exceeds_capacity",
            contributorKind: "learner",
            version: 1,
            updatedAt: "2025-01-01T00:00:00.000Z",
          },
          workload: { fit: "exceeds_capacity", capacity: {} },
          reviewItems: [],
        },
      });
    render(<VoiceExperience learnerId="account-1" enabled />);
    await settle();
    click("Get help with something");
    setValueAndDispatch(container!.querySelector<HTMLInputElement>("#voice-minutes-per-week")!, "180");
    click("Add my goal");
    await settle();

    expect(container!.textContent).toContain("Reduce the time");
    expect(container!.textContent).toContain("Save without time");
    expect(container!.textContent).toContain("Ask a grown-up");
    click("Ask a grown-up");
    await settle();
    expect(lxMocks.createLearnerVoiceGoal).toHaveBeenLastCalledWith(expect.objectContaining({
      statement: { mode: "selection", value: "help", symbolRefs: [] },
      minutesPerWeek: 180,
      onWorkloadConflict: "save_paused_and_ask_adult",
    }));
    expect(container!.textContent).toContain("Paused");
  });

  it("requires preview before sharing and keeps edited fields when the server reports a support-card conflict", async () => {
    const revisedCard = {
      ...supportCard,
      revisionId: "card-revision-5",
      revision: 5,
      strengths: [
        ...supportCard.strengths,
        { key: null, expression: { mode: "text" as const, value: "More time", symbolRefs: [] } },
      ],
    };
    lxMocks.createSupportCardRevision.mockResolvedValue({
      status: "success",
      data: {
        card: revisedCard,
        revisionId: "card-revision-5",
        conflicts: [{ learnerMessage: "A grown-up will help with this." }],
        authoritativeSupportsChanged: false,
      },
    });
    lxMocks.previewLearnerVoiceShare.mockResolvedValue({
      status: "success",
      data: {
        subjectKind: "support_card",
        subjectId: "card-revision-5",
        audienceKind: "guardians",
        preview: { strengths: revisedCard.strengths },
        audience: [{ userId: "adult-1", displayName: "My grown-up", relationship: "guardian" }],
        audienceAvailable: true,
        policyNotice: { required: false, basis: "not_required", guardiansAlsoNotified: false, notice: null },
        previewDigest: "b".repeat(64),
      },
    });
    lxMocks.createLearnerVoiceShare.mockResolvedValue({
      status: "error",
      error: { code: "audience_unavailable", message: "not rendered", details: {} },
    });
    render(<VoiceExperience learnerId="account-1" enabled />);
    await settle();

    expect(container!.textContent).toContain("I notice details");
    expect(container!.textContent).not.toContain("Share my card");
    setValueAndDispatch(container!.querySelector<HTMLInputElement>("#support-strengths")!, "More time");
    click("Add");
    // Design sweep P7: the audience is a set of learner choice buttons, not a native select.
    expect(container!.querySelector("select")).toBeNull();
    click("Guardians");
    click("Preview before sharing");
    await settle();
    expect(lxMocks.createSupportCardRevision).toHaveBeenCalledWith(expect.objectContaining({
      expectedRevision: 4,
      strengths: [
        { key: null, expression: { mode: "text", value: "I notice details", symbolRefs: [] } },
        { key: null, expression: { mode: "text", value: "More time", symbolRefs: [] } },
      ],
    }));
    expect(lxMocks.previewLearnerVoiceShare).toHaveBeenCalledWith({
      subjectKind: "support_card",
      subjectId: "card-revision-5",
      audience: "guardians",
    });
    click("Teachers");
    const shareButton = [...container!.querySelectorAll("button")].find((button) => button.textContent?.trim() === "Share my card")!;
    expect(shareButton.disabled).toBe(true);
    lxMocks.previewLearnerVoiceShare.mockResolvedValue({
      status: "success",
      data: {
        subjectKind: "support_card",
        subjectId: "card-revision-5",
        audienceKind: "teachers",
        preview: { strengths: revisedCard.strengths },
        audience: [{ userId: "teacher-1", displayName: "My teacher", relationship: "teacher" }],
        audienceAvailable: true,
        policyNotice: { required: false, basis: "not_required", guardiansAlsoNotified: false, notice: null },
        previewDigest: "a".repeat(64),
      },
    });
    click("Preview before sharing");
    await settle();
    expect(lxMocks.previewLearnerVoiceShare).toHaveBeenLastCalledWith({
      subjectKind: "support_card",
      subjectId: "card-revision-5",
      audience: "teachers",
    });
    expect(shareButton.disabled).toBe(false);
    click("Share my card");
    await settle();

    expect(lxMocks.createLearnerVoiceShare).toHaveBeenCalledWith(expect.objectContaining({
      subjectKind: "support_card",
      subjectId: "card-revision-5",
      audience: "teachers",
      previewDigest: "a".repeat(64),
    }));
    expect(container!.textContent).toContain("A grown-up will help with this.");
    expect(container!.textContent).toContain("More time");
  });

  it("LearnerVoice shows errors and advances version after save (B14)", async () => {
    // First save succeeds at revision 5; the next save must echo 5, and a
    // stale answer is named and reloads the live card instead of overwriting.
    lxMocks.createSupportCardRevision
      .mockResolvedValueOnce({
        status: "success",
        data: { card: { ...supportCard, revisionId: "card-revision-5", revision: 5 }, revisionId: "card-revision-5", conflicts: [], authoritativeSupportsChanged: false },
      })
      .mockResolvedValueOnce({
        status: "error",
        error: { code: "stale_version", message: "not rendered", details: { currentVersion: 7, retryable: true } },
      })
      .mockResolvedValueOnce({
        status: "success",
        data: { card: { ...supportCard, revisionId: "card-revision-8", revision: 8 }, revisionId: "card-revision-8", conflicts: [], authoritativeSupportsChanged: false },
      });
    lxMocks.getLearnerSupportCard
      .mockResolvedValueOnce({ status: "success", data: { card: supportCard, currentRevision: 4 } })
      .mockResolvedValueOnce({ status: "success", data: { card: { ...supportCard, revisionId: "card-revision-7", revision: 7 }, currentRevision: 7 } });
    render(<VoiceExperience learnerId="account-1" enabled />);
    await settle();

    click("Save my card");
    await settle();
    expect(lxMocks.createSupportCardRevision).toHaveBeenLastCalledWith(expect.objectContaining({ expectedRevision: 4 }));
    expect(container!.textContent).toContain("Your support card is saved (version 5).");

    click("Save my card");
    await settle();
    expect(lxMocks.createSupportCardRevision).toHaveBeenLastCalledWith(expect.objectContaining({ expectedRevision: 5 }));
    expect(container!.textContent).toContain("Your support card changed on another device.");
    // The learner's chips are still there; the live revision was adopted.
    expect(container!.textContent).toContain("I notice details");
    expect(lxMocks.getLearnerSupportCard).toHaveBeenCalledTimes(2);

    click("Save my card");
    await settle();
    expect(lxMocks.createSupportCardRevision).toHaveBeenLastCalledWith(expect.objectContaining({ expectedRevision: 7 }));
    expect(container!.textContent).toContain("Your support card is saved (version 8).");

    // An unreachable service and a disallowed write each get their own words.
    lxMocks.createSupportCardRevision.mockResolvedValueOnce({ status: "error", error: { code: "SERVICE_UNREACHABLE", message: "down" } });
    click("Save my card");
    await settle();
    expect(container!.textContent).toContain("isn\u2019t reachable right now");
    lxMocks.createSupportCardRevision.mockResolvedValueOnce({ status: "error", error: { code: "learner_token_required", message: "no" } });
    click("Save my card");
    await settle();
    expect(container!.textContent).toContain("You can\u2019t change this from here.");
  });

  it("revokes an active support-card share", async () => {
    const activeShare = {
      id: "share-1",
      subjectKind: "support_card",
      subjectId: "card-revision-4",
      audience: "guardians",
      status: "active",
      ackStatus: "pending",
      createdByKind: "learner",
      preview: {},
    };
    lxMocks.getLearnerVoiceOverview
      .mockResolvedValueOnce({ status: "success", data: { goals: [], shares: [activeShare], reviewItems: [], policy: {} } })
      .mockResolvedValueOnce({ status: "success", data: { goals: [], shares: [{ ...activeShare, status: "revoked" }], reviewItems: [], policy: {} } });
    lxMocks.revokeLearnerVoiceShare.mockResolvedValue({ status: "success", data: { share: { ...activeShare, status: "revoked" } } });
    render(<VoiceExperience learnerId="account-1" enabled />);
    await settle();
    click("Revoke");
    await settle();

    expect(lxMocks.revokeLearnerVoiceShare).toHaveBeenCalledWith("share-1");
    expect(container!.textContent).toContain("No longer shared");
  });

  it("shows adult attribution and acknowledges shared support", async () => {
    const share = {
      id: "share-2",
      subjectKind: "support_card",
      subjectId: "card-revision-4",
      audience: "guardians",
      status: "active",
      ackStatus: "pending",
      createdByKind: "adult_assisted",
      preview: { strengths: [{ expression: { value: "I like building" } }] },
    };
    lxMocks.listAdultSharedVoice.mockResolvedValue({
      status: "success",
      data: { shares: [share] },
    });
    lxMocks.acknowledgeLearnerVoiceShare.mockResolvedValue({ status: "success", data: { share: { ...share, ackStatus: "acknowledged" } } });
    render(<AdultSupportRequests actorId="parent-1" learners={[{ id: "learner-1", name: "Sam" }]} />);
    await settle();

    expect(container!.textContent).toContain("Written with help from a grown-up");
    expect(container!.textContent).toContain("I like building");
    click("Acknowledge");
    await settle();
    expect(lxMocks.acknowledgeLearnerVoiceShare).toHaveBeenCalledWith("learner-1", "share-2");
  });
});
