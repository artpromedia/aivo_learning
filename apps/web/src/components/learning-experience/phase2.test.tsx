// @vitest-environment jsdom
import * as React from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { NextIntlClientProvider } from "next-intl";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import messages from "../../../messages/en.json";

const mocks = vi.hoisted(() => ({
  capabilities: {
    status: "ready" as "ready" | "failed" | "loading",
    caps: {
      contractVersion: "lx.v1" as const,
      projects: { state: "enabled" as const },
      learnerVoice: { state: "enabled" as const },
      coLearning: { state: "enabled" as const },
      classroom: { state: "enabled" as const },
      offlinePackages: { state: "enabled" as const, platforms: ["web"] as Array<"web" | "ios" | "android"> },
    },
  },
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
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: mocks.push }),
  useSearchParams: () => new URLSearchParams(),
}));

vi.mock("@/lib/api/learning-experience/capabilities", () => ({
  useLxCapabilities: () => mocks.capabilities,
  isLxEnabled: (read: typeof mocks.capabilities, experience: Exclude<keyof typeof mocks.capabilities.caps, "contractVersion">) =>
    read.status === "ready" && read.caps[experience].state === "enabled",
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
  listClassroomObjectives: mocks.objectives,
  getClassroomPrepare: mocks.prepare,
  createClassroomGroup: mocks.createGroup,
  updateClassroomGroup: mocks.updateGroup,
  deleteClassroomGroup: mocks.deleteGroup,
  createClassroomSession: mocks.createSession,
  getClassroomLive: mocks.live,
  sendClassroomCommand: mocks.command,
  getClassroomReview: mocks.review,
  getLearnerClassroomSession: mocks.myClassroom,
}));

vi.mock("@/lib/api/learning-experience/offline", () => ({ getOfflineCatalog: mocks.catalog }));

import { CoLearningLearnerPanel } from "./CoLearningLearnerPanel";
import { ParentCoLearningJoin, ParentCoLearningSession } from "./ParentCoLearning";
import { ClassroomLearnerBanner, TeacherTeachLive, TeacherTeachPrepare } from "./ClassroomExperience";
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
  debriefAvailable: false, ...overrides,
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
  mocks.capabilities.status = "ready";
  mocks.capabilities.caps.offlinePackages = { state: "enabled", platforms: ["web"] };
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
  mocks.classes.mockResolvedValue(ok({ classes: [{ classId: "class-1", name: "Math", role: "lead", learnerCount: 2 }, { classId: "class-2", name: "Reading", role: "lead", learnerCount: 1 }] }));
  mocks.objectives.mockResolvedValue(ok({ objectives: [{ objectiveId: "obj-1", label: "Fractions", subject: "math" }] }));
  mocks.prepare.mockImplementation(async (classId: string) => ok({
    objective: { objectiveId: "obj-1", label: "Fractions", subject: "math" },
    learners: [{ learnerId: classId, displayName: classId === "class-1" ? "Mina" : "Noah", accessNeeds: [], evidence: "emerging", prerequisiteGap: true }],
    previews: [{ experienceId: "exp-1", label: "Fraction lesson" }], assignments: [{ assignmentId: "a-1", version: 1, state: "ready" }],
  }));
  mocks.createGroup.mockResolvedValue(ok({ groupId: "g-1", version: 1 }));
  mocks.updateGroup.mockResolvedValue(ok({ groupId: "g-1", version: 2 }));
  mocks.deleteGroup.mockResolvedValue(ok({}));
  mocks.createSession.mockResolvedValue(ok({ sessionId: "teach-1", classId: "class-1", objectiveId: "obj-1", state: "active", seq: 1 }));
  mocks.live.mockResolvedValue(ok(live()));
  mocks.command.mockResolvedValue(ok({ commandId: "cmd-1", seq: 2, expiresAt: "", applied: ["kid-1"], skipped: [] }));
  mocks.review.mockResolvedValue(ok({ nextTeaching: [], misconceptions: [], checkIns: [], workToReview: [] }));
  mocks.myClassroom.mockResolvedValue(ok({ active: false }));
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
    ["adult_relationship_required", "Sign in with an account linked to this learner."],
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
    expect(host.textContent).toContain("Confirm you have the right learner");
    expect(mocks.getCoach).not.toHaveBeenCalled();
    click("Yes, help this learner");
    await flush();
    expect(host.textContent).toContain("Answers are hidden while your child works on their own.");
    expect(host.textContent).not.toContain("PRIVATE_COACH_CUE");
    expect(mocks.getCoach).toHaveBeenCalled();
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

describe("Phase 2 classroom and downloads", () => {
  it("clears the previous class prepare view when the teacher switches classes", async () => {
    render(<TeacherTeachPrepare />);
    await flush();
    setValue(host.querySelector<HTMLSelectElement>("select")!, "class-1");
    await flush();
    setValue(host.querySelectorAll("select")[1]!, "obj-1");
    await flush();
    expect(host.textContent).toContain("Mina");
    expect(host.textContent).toContain("Students can see group names");
    setValue(host.querySelector<HTMLSelectElement>("select")!, "class-2");
    await flush();
    expect(host.textContent).not.toContain("Mina");
    setValue(host.querySelectorAll("select")[1]!, "obj-1");
    await flush();
    expect(host.textContent).toContain("Noah");
  });

  it("ignores live payloads for another session and lower sequence numbers", async () => {
    vi.useFakeTimers();
    mocks.live
      .mockResolvedValueOnce(ok(live({ sessionId: "other-session", learners: [{ learnerId: "x", displayName: "Wrong", attendance: "joined", connection: "online" }] })))
      .mockResolvedValueOnce(ok(live({ seq: 3, learners: [{ learnerId: "x", displayName: "Correct", attendance: "joined", connection: "online", personalBreak: false, accessIssue: false, helpRequest: null, evidenceSignal: null, groupId: null }] })))
      .mockResolvedValueOnce(ok(live({ seq: 2, learners: [{ learnerId: "x", displayName: "Stale", attendance: "joined", connection: "online", personalBreak: false, accessIssue: false, helpRequest: null, evidenceSignal: null, groupId: null }] })));
    render(<TeacherTeachLive sessionId="teach-1" />);
    await act(async () => { await vi.advanceTimersByTimeAsync(0); });
    await act(async () => { await vi.advanceTimersByTimeAsync(5000); });
    expect(host.textContent).toContain("Correct");
    await act(async () => { await vi.advanceTimersByTimeAsync(5000); });
    expect(host.textContent).not.toContain("Stale");
    expect(host.textContent).not.toContain("Wrong");
  });

  it("shows unknown evidence freshness, skipped breaks, and the stale-command recovery", async () => {
    vi.useFakeTimers();
    mocks.live.mockResolvedValue(ok(live({
      learners: [
        { learnerId: "kid-1", displayName: "Ari", attendance: "joined", connection: "online", personalBreak: true, accessIssue: false,
          helpRequest: null, evidenceSignal: null, groupId: null },
        { learnerId: "kid-2", displayName: "Bea", attendance: "joined", connection: "stale", personalBreak: false, accessIssue: false,
          helpRequest: null, evidenceSignal: { kind: "progressing", observedAt: new Date(Date.now() - 180_000).toISOString() }, groupId: null },
      ],
    })));
    mocks.command
      .mockResolvedValueOnce(ok({ commandId: "cmd-1", seq: 2, expiresAt: "", applied: ["Ari"], skipped: [{ learnerId: "kid-2", reason: "personal_break" }] }))
      .mockResolvedValueOnce({ ok: false, kind: "conflict", status: 409, error: "stale_command", body: { error: "stale_command" } });
    render(<TeacherTeachLive sessionId="teach-1" />);
    await act(async () => { await vi.advanceTimersByTimeAsync(0); });
    expect(host.textContent).toContain("Not enough to tell yet");
    expect(host.textContent).toContain("May be out of date");
    await act(async () => { click("Pause all"); await vi.advanceTimersByTimeAsync(0); });
    expect(host.textContent).toContain("1 learners stay on their own break");
    await act(async () => { click("Pause all"); await vi.advanceTimersByTimeAsync(0); });
    expect(host.textContent).toContain("The class changed — check and try again.");
  });

  it("hides the learner classroom banner on failure and shows the app-only downloads state without buttons", async () => {
    mocks.myClassroom.mockResolvedValue(ok({ active: true, state: "paused_by_teacher", sessionId: "teach-1" }));
    render(<ClassroomLearnerBanner learnerId="kid-1" />);
    await flush();
    expect(host.textContent).toContain("Your teacher paused the class — hands off for now.");
    act(() => root!.unmount());
    root = null;
    host.remove();

    mocks.myClassroom.mockResolvedValue({ ok: false, kind: "unavailable", status: 503, error: null, body: null });
    render(<ClassroomLearnerBanner learnerId="kid-1" />);
    await flush();
    expect(host.textContent).toBe("");
    act(() => root!.unmount());
    root = null;
    host.remove();

    mocks.capabilities.caps.offlinePackages = { state: "enabled", platforms: ["ios", "android"] };
    render(<DownloadsExperience learnerId="kid-1" />);
    await flush();
    expect(host.textContent).toContain("Downloadable lessons work in the AIVO app");
    expect(host.querySelectorAll("button")).toHaveLength(0);
    expect(mocks.catalog).not.toHaveBeenCalled();
  });
});
