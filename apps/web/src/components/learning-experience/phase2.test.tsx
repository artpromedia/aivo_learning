// @vitest-environment jsdom
import * as React from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { NextIntlClientProvider } from "next-intl";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import messages from "../../../messages/en.json";

const mocks = vi.hoisted(() => ({
  push: vi.fn(),
  createInvitation: vi.fn(),
  rotateInvite: vi.fn(),
  acceptOffer: vi.fn(),
  declineOffer: vi.fn(),
  join: vi.fn(),
  getSession: vi.fn(),
  getCoach: vi.fn(),
  observation: vi.fn(),
  heartbeat: vi.fn(),
  action: vi.fn(),
  leave: vi.fn(),
  end: vi.fn(),
  debrief: vi.fn(),
  classes: vi.fn(),
  objectives: vi.fn(),
  prepare: vi.fn(),
  createGroup: vi.fn(),
  updateGroup: vi.fn(),
  deleteGroup: vi.fn(),
  createSession: vi.fn(),
  live: vi.fn(),
  command: vi.fn(),
  review: vi.fn(),
  myClassroom: vi.fn(),
  catalog: vi.fn(),
  assignments: vi.fn(),
  groupsRead: vi.fn(),
  rosterRead: vi.fn(),
  sessionRead: vi.fn(),
  signalsRead: vi.fn(),
  learnerSessions: vi.fn(),
  learnerState: vi.fn(),
  acknowledge: vi.fn(),
  joinClass: vi.fn(),
  approveRecommendation: vi.fn(),
  parentLearners: { status: "success", learners: [{ id: "kid-1", firstName: "Ari", lastName: "Rivera" }] },
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: mocks.push }),
  useSearchParams: () => new URLSearchParams(),
}));

vi.mock("@/components/parent/ParentLearnerContext", () => ({
  useParentLearners: () => mocks.parentLearners,
}));

vi.mock("@/lib/api/learning-experience/co-learning", () => ({
  createCoLearningInvitation: mocks.createInvitation,
  rotateCoLearningInviteCode: mocks.rotateInvite,
  acceptCoLearningOffer: mocks.acceptOffer,
  declineCoLearningOffer: mocks.declineOffer,
  joinCoLearning: mocks.join,
  getCoLearningSession: mocks.getSession,
  getCoLearningCoach: mocks.getCoach,
  sendCoLearningAction: mocks.action,
  recordCoLearningObservation: mocks.observation,
  heartbeatCoLearning: mocks.heartbeat,
  leaveCoLearning: mocks.leave,
  endCoLearning: mocks.end,
  getCoLearningDebrief: mocks.debrief,
}));

vi.mock("@/lib/api/learning-experience/classroom", () => ({
  listTeacherClasses: mocks.classes,
  listTeacherAssignments: mocks.assignments,
  getClassroomPrepare: mocks.prepare,
  getClassroomGroups: mocks.groupsRead,
  getClassroomRoster: mocks.rosterRead,
  createClassroomGroup: mocks.createGroup,
  updateClassroomGroup: mocks.updateGroup,
  dissolveClassroomGroup: mocks.deleteGroup,
  createClassroomSession: mocks.createSession,
  getClassroomSession: mocks.sessionRead,
  getClassroomSignals: mocks.signalsRead,
  sendClassroomCommand: mocks.command,
  getClassroomReview: mocks.review,
  getLearnerClassroomSessions: mocks.learnerSessions,
  getLearnerClassroomState: mocks.learnerState,
  acknowledgeClassroomSequence: mocks.acknowledge,
  joinLearnerClassroomSession: mocks.joinClass,
  approveClassroomRecommendation: mocks.approveRecommendation,
}));

vi.mock("@/lib/api/learning-experience/offline", () => ({ getOfflineCatalog: mocks.catalog }));

import { CoLearningLearnerPanel } from "./CoLearningLearnerPanel";
import { ParentCoLearningJoin, ParentCoLearningSession } from "./ParentCoLearning";
import { ClassroomLearnerBanner, ClassroomLiveCard, TeacherTeachLive, TeacherTeachPrepare, TeacherTeachReview } from "./ClassroomExperience";
import { DownloadsExperience } from "./DownloadsExperience";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let host: HTMLDivElement;
let root: Root | null = null;
function render(element: React.ReactElement) {
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
  act(() => root!.render(
    <NextIntlClientProvider locale="en" messages={{ learningExperience: messages.learningExperience }}>
      {element}
    </NextIntlClientProvider>,
  ));
}
async function flush() {
  await act(async () => { await Promise.resolve(); await Promise.resolve(); });
}
function click(label: string) {
  const button = Array.from(host.querySelectorAll("button")).find((item) =>
    item.textContent?.trim() === label || item.textContent?.includes(label));
  if (!button) throw new Error(`Could not find button: ${label}`);
  act(() => button.click());
}
function setValue(element: HTMLInputElement | HTMLSelectElement, value: string) {
  const setter = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(element), "value")?.set;
  if (setter) setter.call(element, value); else element.value = value;
  act(() => element.dispatchEvent(new Event(element instanceof HTMLSelectElement ? "change" : "input", { bubbles: true })));
}
const ok = <T,>(data: T) => ({ ok: true as const, data });
const success = <T,>(data: T) => ({ status: "success" as const, data });
const session = (overrides: Record<string, unknown> = {}) => ({
  contract: "co-learning/v1" as const, sessionId: "co-1", learnerId: "kid-1", lessonSessionId: "lesson-1",
  status: "active" as const, version: 4, mode: "paired_device" as const, initiatedBy: "learner" as const,
  joinedByMe: true, joinedAt: null, handedBackAt: null, inviteExpiresAt: null, endedAt: null,
  debriefAvailable: false,
  lesson: { title: "Fractions warm-up", subject: "math", goal: { objective: "Review fractions", whyItMatters: "Build fluency" } },
  ...overrides,
});
const learnerView = (overrides: Record<string, unknown> = {}) => ({
  contract: "co-learning/v1" as const, sessionId: "co-1", lessonSessionId: "lesson-1",
  status: "invited" as const, mode: "paired_device" as const, version: 1, adultPresent: false,
  adultDisplayName: null, invite: null, nextActions: ["keep_going_with_tutor", "take_a_break"] as Array<"keep_going_with_tutor" | "take_a_break" | "try_again_later" | "accept_adult" | "decline_adult">,
  ...overrides,
});
const coach = (overrides: Record<string, unknown> = {}) => ({
  contract: "co-learning-coach/v1", sessionId: "co-1", lessonSessionId: "lesson-1", status: "active",
  version: 4, adultRole: "guardian", goal: { objective: "Fractions", whyItMatters: "Practice halves" },
  currentStep: { stepId: "s1", prompt: "Shade one half", isCheck: true },
  cue: { text: "PRIVATE_COACH_CUE", answerBearing: true }, lookFor: { text: "two equal parts", answerBearing: false },
  itemEffect: "unconfirmed", freshCheckRequired: false, answerBearingWithheld: false,
  options: [{ action: "offer_hint", available: true, exposesAnswer: false }],
  ...overrides,
});
const debrief = () => ({
  contract: "co-learning-debrief/v1",
  sessionId: "co-1",
  demonstrated: [{ stepId: "s1", independent: true }],
  neededSupport: [{ stepId: "s2", helpGiven: ["gave_hint"] }],
  adultObservations: [],
  followUp: { title: "Try a recipe", reviewStatus: "draft_pending_review" },
  nextCheck: { note: "We’ll use a fresh question", dueAt: null },
  evidenceNote: "Adult observation is not validated evidence.",
});
const live = (overrides: Record<string, unknown> = {}) => ({
  contractVersion: "lx.v1" as const, sessionId: "teach-1", classId: "class-1", seq: 1,
  state: "active" as const, asOf: new Date().toISOString(), learners: [], ...overrides,
});

beforeEach(() => {
  vi.clearAllMocks();
  vi.useRealTimers();
  mocks.parentLearners.status = "success";
  mocks.parentLearners.learners = [{ id: "kid-1", firstName: "Ari", lastName: "Rivera" }];
  mocks.createInvitation.mockResolvedValue(success(learnerView({
    invite: { code: "AB12CD34", expiresAt: new Date(Date.now() + 60_000).toISOString() },
  })));
  mocks.rotateInvite.mockResolvedValue(success(learnerView({
    invite: { code: "NEWCODE9", expiresAt: new Date(Date.now() + 60_000).toISOString() },
  })));
  mocks.acceptOffer.mockResolvedValue(success(learnerView({ status: "active", adultPresent: true, invite: null, nextActions: ["keep_going_with_tutor"] })));
  mocks.declineOffer.mockResolvedValue(success(learnerView({ status: "cancelled", invite: null, nextActions: [] })));
  mocks.join.mockResolvedValue(success(session()));
  mocks.getSession.mockResolvedValue(success(session()));
  mocks.getCoach.mockResolvedValue(success(coach()));
  mocks.action.mockResolvedValue(success(session()));
  mocks.observation.mockResolvedValue(success({ recorded: true, replayed: false, itemEffect: "unconfirmed", evidenceStatus: "adult_observation_not_validated" }));
  mocks.heartbeat.mockResolvedValue(success(session()));
  mocks.leave.mockResolvedValue(success(session()));
  mocks.end.mockResolvedValue(success({ ...session({ status: "ended", debriefAvailable: true }), debrief: debrief() }));
  mocks.debrief.mockResolvedValue(success(debrief()));
  mocks.classes.mockResolvedValue(success({ contract: "classroom/v1", classes: [
    { classroomId: "class-1", name: "Math", subject: "math", gradeLevel: "4", role: "lead", rosterCount: 2, liveSessionId: null },
    { classroomId: "class-2", name: "Reading", subject: "reading", gradeLevel: "4", role: "lead", rosterCount: 1, liveSessionId: null },
  ] }));
  mocks.assignments.mockResolvedValue(success([
    { id: "a-1", title: "Fractions", subject: "math", status: "active", version: 1, objectiveSnapshot: {}, learnerIds: ["learner-class-1"] },
    { id: "a-2", title: "Fractions", subject: "math", status: "active", version: 1, objectiveSnapshot: {}, learnerIds: ["learner-class-2"] },
  ]));
  mocks.prepare.mockImplementation(async (classId: string, assignmentId: string) => success({
    contract: "classroom-prepare/v1",
    audience: "teacher_only",
    classroom: { classroomId: classId, name: classId === "class-1" ? "Math" : "Reading", role: "lead" },
    assignment: { assignmentId, version: 1, status: "active", title: "Fractions", subject: "math", objectiveSnapshot: {}, objectiveRef: "objective-1" },
    learners: [{ learnerId: `learner-${classId}`, displayName: classId === "class-1" ? "Mina" : "Noah", inAssignment: true, evidence: { status: "emerging" }, accessNeeds: [], preview: { method: "GET", path: "/preview" }, supportCard: { service: "family-svc", path: "/support" } }],
    representativePreview: null,
    evidenceNote: "Evidence reflects recorded observations only.",
  }));
  mocks.groupsRead.mockResolvedValue(success({ contract: "classroom-groups/v1", groups: [] }));
  mocks.rosterRead.mockImplementation(async (classroomId: string) => success({
    contract: "classroom-roster/v1", classroomId, role: "lead",
    learners: [{ learnerId: `learner-${classroomId}`, displayName: classroomId === "class-1" ? "Mina" : "Noah", enrolledAt: "" }],
  }));
  mocks.createGroup.mockResolvedValue(success({ groupId: "g-1" }));
  mocks.updateGroup.mockResolvedValue(success({ groupId: "g-1" }));
  mocks.deleteGroup.mockResolvedValue(success({ groupId: "g-1" }));
  mocks.createSession.mockResolvedValue(success({ sessionId: "teach-1" }));
  mocks.sessionRead.mockResolvedValue(success({
    sessionId: "teach-1", classroomId: "class-1", assignmentId: "a-1", assignmentVersion: 1, objectiveRef: "objective-1",
    status: "live", classMode: "individual", groupInstructionGroupId: null, latestSeq: 1, version: 1,
    startedAt: new Date().toISOString(), endsBy: new Date(Date.now() + 3600000).toISOString(), endedAt: null, endReason: null,
  }));
  mocks.signalsRead.mockResolvedValue(success({
    contract: "classroom-signals/v1", sessionId: "teach-1", status: "live", classMode: "individual", asOf: new Date().toISOString(),
    learners: [{ learnerId: "kid-1", displayName: "Ari", joinStatus: "joined", effectiveState: "working", signals: [
      { kind: "progressing", freshness: "fresh", observedAt: new Date().toISOString() },
    ] }],
    note: "Signals are observations, not diagnoses.",
  }));
  mocks.command.mockResolvedValue(success({ command: { disposition: "applied" } }));
  mocks.review.mockResolvedValue(success({
    contract: "classroom-review/v1", sessionId: "teach-1", status: "ended", asOf: new Date().toISOString(),
    assignment: { id: "a-1", version: 1, title: "Fractions", objectiveRef: "objective-1" },
    attendance: { joined: 1 }, understanding: [], misconceptions: [], misconceptionsReason: null, needsCheckIn: [], workToReview: [], nextTeaching: [],
  }));
  mocks.learnerSessions.mockResolvedValue(success({ contract: "classroom-learner-sessions/v1", sessions: [] }));
  mocks.learnerState.mockResolvedValue(success({ sessionId: "teach-1", latestSeq: 0, effectiveState: "working" }));
  mocks.acknowledge.mockResolvedValue(success({ sessionId: "teach-1", seq: 1, applied: true }));
  mocks.joinClass.mockResolvedValue(success({ sessionId: "teach-1", effectiveState: "working", lessonEntry: null }));
  mocks.approveRecommendation.mockResolvedValue(success({ approved: true }));
  mocks.catalog.mockResolvedValue(ok({ packages: [] }));
});
afterEach(() => {
  if (root) act(() => root!.unmount());
  root = null;
  host?.remove();
});

describe("E1 co-learning contract flows", () => {
  it("shows the one-time eight-character code and never renders adult coach content in learner markup", async () => {
    render(<CoLearningLearnerPanel sessionId="lesson-1" />);
    await flush();
    click("Ask a grown-up to help");
    click("Show a grown-up a joining code");
    await flush();
    expect(host.textContent).toContain("AB12CD34");
    expect(host.textContent).toMatch(/expires in \d+ seconds/);
    expect(host.textContent).not.toContain("PRIVATE_COACH_CUE");
    expect(host.innerHTML).not.toContain("PRIVATE_COACH_CUE");
    expect(mocks.getCoach).not.toHaveBeenCalled();
    expect(mocks.createInvitation).toHaveBeenCalledWith("lesson-1", "paired_device", expect.any(String));
  });

  it("rotates the invitation code when the learner asks to show it again", async () => {
    render(<CoLearningLearnerPanel sessionId="lesson-1" />);
    await flush();
    click("Ask a grown-up to help");
    click("Show a grown-up a joining code");
    await flush();
    click("Show a new code");
    await flush();
    expect(mocks.rotateInvite).toHaveBeenCalledWith("co-1");
    expect(host.textContent).toContain("NEWCODE9");
    expect(host.textContent).not.toContain("AB12CD34");
  });

  it("offers adult-initiated invitations through server-provided learner actions", async () => {
    mocks.getSession.mockResolvedValue(success(learnerView({
      status: "invited",
      adultDisplayName: "Ari's grown-up",
      nextActions: ["accept_adult", "decline_adult"],
    })));
    render(<CoLearningLearnerPanel sessionId="lesson-1" offerSessionId="offer-1" />);
    await flush();
    expect(host.textContent).toContain("A grown-up has offered to help with this lesson.");
    expect(host.textContent).toContain("Ari's grown-up");
    click("Accept");
    await flush();
    expect(mocks.acceptOffer).toHaveBeenCalledWith("co-1", expect.any(String));
  });

  it("offers decline only when the learner view includes decline_adult", async () => {
    mocks.getSession.mockResolvedValue(success(learnerView({
      status: "invited",
      nextActions: ["decline_adult"],
    })));
    render(<CoLearningLearnerPanel sessionId="lesson-1" offerSessionId="offer-1" />);
    await flush();
    expect(Array.from(host.querySelectorAll("button")).some((button) => button.textContent === "Accept")).toBe(false);
    click("Not now");
    await flush();
    expect(mocks.declineOffer).toHaveBeenCalledWith("co-1", expect.any(String));
  });

  it.each([
    ["invite_expired", "This code has expired."],
    ["invite_attempts_exhausted", "This code has expired."],
    ["adult_relationship_required", "This learner is not linked to the current parent account."],
    ["adult_not_invited", "This invitation is for a different learner."],
  ])("maps %s to localized recovery copy", async (code, copy) => {
    mocks.join.mockResolvedValue({ status: "error", error: { code, message: "ignored backend message" } });
    render(<ParentCoLearningJoin />);
    const input = host.querySelector<HTMLInputElement>("#co-learning-code")!;
    setValue(input, "ABC12345");
    click("Join");
    await flush();
    expect(host.textContent).toContain(copy);
    expect(host.textContent).not.toContain("ignored backend message");
  });

  it("requires adult confirmation before reading the coach view and withholds cues during independent work", async () => {
    mocks.getCoach.mockResolvedValue(success(coach({
      answerBearingWithheld: true,
      cue: null,
      lookFor: null,
    })));
    render(<ParentCoLearningSession coLearningId="co-1" />);
    await flush();
    expect(host.textContent).toContain("Confirm you’re here to help Ari Rivera");
    expect(host.textContent).toContain("Fractions warm-up");
    expect(host.textContent).toContain("Review fractions");
    expect(mocks.getCoach).not.toHaveBeenCalled();
    click("Yes, help this learner");
    await flush();
    expect(host.textContent).toContain("Answers are hidden while your child works on their own.");
    expect(host.textContent).not.toContain("PRIVATE_COACH_CUE");
    expect(mocks.getCoach).toHaveBeenCalled();
  });

  it("offers only the wrong-child exit when the joined learner is not linked to the parent", async () => {
    mocks.parentLearners.learners = [];
    render(<ParentCoLearningSession coLearningId="co-1" />);
    await flush();
    expect(host.textContent).toContain("This learner is not linked to the current parent account.");
    expect([...host.querySelectorAll("button")].map((button) => button.textContent)).toEqual(["That’s not my child"]);
    expect(mocks.getCoach).not.toHaveBeenCalled();
  });

  it("polls session state every five seconds and sends the adult heartbeat every thirty seconds", async () => {
    vi.useFakeTimers();
    render(<ParentCoLearningSession coLearningId="co-1" />);
    await flush();
    click("Yes, help this learner");
    await flush();
    mocks.getSession.mockClear();
    await act(async () => { await vi.advanceTimersByTimeAsync(5000); });
    expect(mocks.getSession).toHaveBeenCalled();
    await act(async () => { await vi.advanceTimersByTimeAsync(25_000); });
    expect(mocks.heartbeat).toHaveBeenCalled();
  });

  it("ends the session before returning when the learner is not the intended child", async () => {
    mocks.parentLearners.learners = [];
    render(<ParentCoLearningSession coLearningId="co-1" />);
    await flush();
    click("That’s not my child");
    await flush();
    expect(mocks.leave).toHaveBeenCalledWith("co-1");
    expect(mocks.push).toHaveBeenCalledWith("/parent/co-learning");
  });

  it("records contract observations, sends only available coach actions, and labels follow-ups as suggestions", async () => {
    mocks.getCoach.mockResolvedValue(success(coach({
      options: [
        { action: "offer_hint", available: true, exposesAnswer: false },
        { action: "hand_back", available: false, exposesAnswer: false },
      ],
    })));
    render(<ParentCoLearningSession coLearningId="co-1" />);
    await flush();
    click("Yes, help this learner");
    await flush();
    expect(host.textContent).toContain("PRIVATE_COACH_CUE");
    expect(Array.from(host.querySelectorAll("button")).some((button) => button.textContent?.includes("Hand the device back"))).toBe(false);
    click("Offer a hint");
    await flush();
    expect(mocks.action).toHaveBeenCalledWith("co-1", {
      action: "offer_hint",
      stepId: "s1",
      expectedVersion: 4,
    }, expect.any(String));
    setValue(host.querySelector<HTMLSelectElement>("#co-learning-observation")!, "partial");
    click("Save observation");
    await flush();
    expect(mocks.observation).toHaveBeenCalledWith("co-1", { stepId: "s1", observation: "partial" }, expect.any(String));
    expect(host.textContent).toContain("Your notes are saved as adult observations");
    click("Finish");
    await flush();
    expect(mocks.end).toHaveBeenCalledWith("co-1");
    expect(host.textContent).toContain("Suggested follow-up: Try a recipe");
  });

  it("sends a hand_back action only when the server makes it available", async () => {
    mocks.getCoach.mockResolvedValue(success(coach({
      options: [{ action: "hand_back", available: true, exposesAnswer: false }],
    })));
    render(<ParentCoLearningSession coLearningId="co-1" />);
    await flush();
    click("Yes, help this learner");
    await flush();
    click("Hand the device back");
    await flush();
    expect(mocks.action).toHaveBeenCalledWith("co-1", {
      action: "hand_back",
      stepId: "s1",
      expectedVersion: 4,
    }, expect.any(String));
  });
});

describe("E3 classroom contract flows", () => {
  it("shows the server recommendation reason and names the assignment created by approval", async () => {
    mocks.review.mockResolvedValue(success({
      contract: "classroom-review/v1", sessionId: "teach-1", status: "ended", asOf: new Date().toISOString(),
      assignment: { id: "a-1", version: 1, title: "Fractions", objectiveRef: "objective-1" },
      attendance: { joined: 1 }, understanding: [], misconceptions: [], misconceptionsReason: null, needsCheckIn: [],
      workToReview: [],
      nextTeaching: [{
        kind: "small_group_reteach", title: "Small-group reteach: Fractions", reason: "consecutive_incorrect_checks", learnerIds: ["kid-1"],
        approveVia: { method: "POST", path: "/approve", body: { title: "Fractions follow-up" } },
      }],
    }));
    render(<TeacherTeachReview sessionId="teach-1" enabled />);
    await flush();
    expect(host.textContent).toContain("Small-group reteach");
    expect(host.textContent).toContain("Several check-ins in a row were incorrect.");
    expect(host.textContent).not.toContain("consecutive_incorrect_checks");
    expect(host.textContent).toContain("Create assignment: Fractions follow-up");
  });

  it("clears prepare data when changing class and uses existing assignments", async () => {
    render(<TeacherTeachPrepare />);
    await flush();
    setValue(host.querySelector<HTMLSelectElement>("select")!, "class-1");
    await flush();
    setValue(host.querySelectorAll("select")[1]!, "a-1");
    await flush();
    expect(host.textContent).toContain("Mina");
    expect(host.textContent).toContain("Students can see group names");
    setValue(host.querySelector<HTMLSelectElement>("select")!, "class-2");
    await flush();
    expect(host.textContent).not.toContain("Mina");
    setValue(host.querySelectorAll("select")[1]!, "a-2");
    await flush();
    expect(host.textContent).toContain("Noah");
  });

  it("starts an existing assignment session and routes to the server-returned session id", async () => {
    render(<TeacherTeachPrepare />);
    await flush();
    setValue(host.querySelector<HTMLSelectElement>("select")!, "class-1");
    await flush();
    setValue(host.querySelectorAll("select")[1]!, "a-1");
    await flush();
    click("Start class session");
    await flush();
    expect(mocks.createSession).toHaveBeenCalledWith({
      classroomId: "class-1",
      assignmentId: "a-1",
      clientRequestId: expect.any(String),
    });
    expect(mocks.push).toHaveBeenCalledWith("/teacher/teach/teach-1");
  });

  it("routes to the existing session returned with session_already_live", async () => {
    mocks.createSession.mockResolvedValue({
      status: "error",
      error: {
        code: "session_already_live",
        ref: "AIVO-SVC-409",
        details: { retryable: false, body: { error: { code: "session_already_live", sessionId: "existing-session" } } },
      },
    });
    render(<TeacherTeachPrepare />);
    await flush();
    setValue(host.querySelector<HTMLSelectElement>("select")!, "class-1");
    await flush();
    setValue(host.querySelectorAll("select")[1]!, "a-1");
    await flush();
    click("Start class session");
    await flush();
    expect(mocks.push).toHaveBeenCalledWith("/teacher/teach/existing-session");
  });

  it("polls signals at ten seconds, ignores mismatched sessions, and rejects lower sequence state", async () => {
    vi.useFakeTimers();
    const currentSignals = {
      contract: "classroom-signals/v1", sessionId: "teach-1", status: "live", classMode: "individual",
      asOf: new Date().toISOString(), note: "Signals are observations.",
      learners: [{ learnerId: "kid-1", displayName: "Correct", joinStatus: "joined", effectiveState: "working",
        signals: [{ kind: "progressing", freshness: "fresh", observedAt: new Date().toISOString() }] }],
    };
    mocks.sessionRead
      .mockResolvedValueOnce(success({ sessionId: "teach-1", classroomId: "class-1", assignmentId: "a-1", assignmentVersion: 1, objectiveRef: "o",
        status: "live", classMode: "individual", groupInstructionGroupId: null, latestSeq: 3, version: 1, startedAt: "", endsBy: "", endedAt: null, endReason: null }))
      .mockResolvedValueOnce(success({ sessionId: "teach-1", classroomId: "class-1", assignmentId: "a-1", assignmentVersion: 1, objectiveRef: "o",
        status: "live", classMode: "individual", groupInstructionGroupId: null, latestSeq: 4, version: 1, startedAt: "", endsBy: "", endedAt: null, endReason: null }))
      .mockResolvedValueOnce(success({ sessionId: "teach-1", classroomId: "class-1", assignmentId: "a-1", assignmentVersion: 1, objectiveRef: "o",
        status: "live", classMode: "individual", groupInstructionGroupId: null, latestSeq: 2, version: 1, startedAt: "", endsBy: "", endedAt: null, endReason: null }));
    mocks.signalsRead
      .mockResolvedValueOnce(success({ ...currentSignals, sessionId: "wrong-session", learners: [{ ...currentSignals.learners[0], displayName: "Wrong" }] }))
      .mockResolvedValueOnce(success(currentSignals))
      .mockResolvedValueOnce(success({ ...currentSignals, learners: [{ ...currentSignals.learners[0], displayName: "Stale" }] }));
    render(<TeacherTeachLive sessionId="teach-1" />);
    await act(async () => { await vi.advanceTimersByTimeAsync(0); });
    expect(host.textContent).not.toContain("Wrong");
    await act(async () => { await vi.advanceTimersByTimeAsync(10_000); });
    expect(host.textContent).toContain("Correct");
    expect(host.querySelector('[data-freshness="fresh"]')).not.toBeNull();
    await act(async () => { await vi.advanceTimersByTimeAsync(10_000); });
    expect(host.textContent).not.toContain("Stale");
  });

  it("closes a teacher view when a command reports a stale session", async () => {
    vi.useFakeTimers();
    mocks.command.mockResolvedValue({
      status: "error",
      error: { code: "stale_session", ref: "AIVO-SVC-409", details: { retryable: false, body: { error: { code: "stale_session" } } } },
    });
    render(<TeacherTeachLive sessionId="teach-1" />);
    await act(async () => { await vi.advanceTimersByTimeAsync(0); });
    await act(async () => { click("Pause all"); await flush(); });
    expect(host.textContent).toContain("The class changed — check and try again.");
    expect(host.querySelector("button")).toBeNull();
  });

  it("acknowledges the highest sequence only for the requested classroom session", async () => {
    mocks.learnerSessions.mockResolvedValue(success({ contract: "classroom-learner-sessions/v1", sessions: [
      { sessionId: "teach-1", classroomName: "Math", assignmentId: "a-1", assignmentVersion: 1, joinStatus: "joined", effectiveState: "class_paused", join: { method: "POST", path: "/join" }, lessonEntry: null },
    ] }));
    mocks.learnerState.mockResolvedValue(success({ sessionId: "teach-1", latestSeq: 9, effectiveState: "class_paused" }));
    render(<ClassroomLearnerBanner assignmentId="a-1" enabled />);
    await flush();
    expect(host.textContent).toContain("Your teacher paused the class");
    expect(mocks.acknowledge).toHaveBeenCalledWith("teach-1", 9);
  });

  it("joins the server-listed class and opens its assignment lesson route", async () => {
    mocks.learnerSessions.mockResolvedValue(success({ contract: "classroom-learner-sessions/v1", sessions: [
      { sessionId: "teach-1", classroomName: "Math", assignmentId: "a-1", assignmentVersion: 2, joinStatus: "expected", effectiveState: "not_joined", join: { method: "POST", path: "/join" },
        lessonEntry: { action: "prepare_lesson", path: "/prepare", body: { assignmentId: "a-1", assignmentVersion: 2, tutorSlug: "nova" } } },
    ] }));
    mocks.joinClass.mockResolvedValue(success({ sessionId: "teach-1", effectiveState: "working", lessonEntry: {
      action: "prepare_lesson", path: "/prepare", body: { assignmentId: "a-1", assignmentVersion: 2, tutorSlug: "nova" },
    } }));
    render(<ClassroomLiveCard enabled />);
    await flush();
    click("Join lesson");
    await flush();
    expect(mocks.joinClass).toHaveBeenCalledWith("teach-1");
    expect(mocks.push).toHaveBeenCalledWith("/learner/stage/nova?mode=homework&assignmentId=a-1&assignmentVersion=2");
  });
});

describe("web downloads availability", () => {
  it("shows the catalog's limited web capability and reasons", async () => {
    mocks.catalog.mockResolvedValue(success({
      packages: [],
      platforms: { web: { support: "limited", reasons: ["browser_storage_may_be_evicted"] } },
    }));
    render(<DownloadsExperience learnerId="kid-1" enabled />);
    await flush();
    expect(host.textContent).toContain("downloads are limited");
    expect(host.textContent).toContain("Browser storage may be evicted");
    expect(mocks.catalog).toHaveBeenCalled();
  });
});
