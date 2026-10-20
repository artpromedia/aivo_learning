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
  learnerStatus: vi.fn(),
  requestHelp: vi.fn(),
  join: vi.fn(),
  getSession: vi.fn(),
  getCoach: vi.fn(),
  observation: vi.fn(),
  handback: vi.fn(),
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
  getLearnerCoLearningStatus: mocks.learnerStatus,
  requestCoLearningHelp: mocks.requestHelp,
  joinCoLearning: mocks.join,
  getCoLearningSession: mocks.getSession,
  getCoLearningCoach: mocks.getCoach,
  recordCoLearningObservation: mocks.observation,
  handBackCoLearning: mocks.handback,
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
const session = () => ({
  contractVersion: "lx.v1" as const, coLearningId: "co-1", sessionId: "lesson-1", state: "active" as const,
  version: 4, learner: { learnerId: "kid-1", displayName: "Ari" }, adultRole: "parent" as const,
  objective: { objectiveId: "o-1", label: "Fractions", subject: "math" }, device: "shared" as const,
  joinedAt: null, expiresAt: null,
});
const coach = (overrides: Record<string, unknown> = {}) => ({
  contractVersion: "lx.v1" as const, asOf: "2026-01-01T00:00:00Z", version: 4,
  goalExplanation: "Practice halves", currentStep: { stepId: "s1", label: "Shade one half", phase: "practice" },
  cue: { text: "PRIVATE_COACH_CUE", answerBearing: true }, listenFor: ["one of two equal parts"],
  options: ["offer_hint"] as const, lessonState: "in_step" as const, ...overrides,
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
  mocks.learnerStatus.mockResolvedValue(ok({ active: false, coach: { cue: "PRIVATE_COACH_CUE" } }));
  mocks.createInvitation.mockResolvedValue(ok({ invitationId: "invite-1", code: "AB12CD", expiresAt: new Date(Date.now() + 60_000).toISOString(), sessionId: "lesson-1" }));
  mocks.requestHelp.mockResolvedValue(ok({ requestId: "help-1", state: "sent", fallback: "supported_route" }));
  mocks.join.mockResolvedValue(ok(session()));
  mocks.getSession.mockResolvedValue(ok(session()));
  mocks.getCoach.mockResolvedValue(ok(coach()));
  mocks.observation.mockResolvedValue(ok({ observationId: "obs-1", countsAs: "observation" }));
  mocks.handback.mockResolvedValue(ok({ ...session(), state: "handed_back" }));
  mocks.leave.mockResolvedValue(ok(null));
  mocks.end.mockResolvedValue(ok({
    contractVersion: "lx.v1", demonstrated: ["Named a half"], neededSupport: ["A hint"],
    offscreenFollowUp: { text: "Try a recipe", materials: [], optional: true }, nextCheck: { label: "Tomorrow", dueAt: null }, exposure: "answer_exposed",
  }));
  mocks.debrief.mockResolvedValue(ok({ contractVersion: "lx.v1", demonstrated: [], neededSupport: [], offscreenFollowUp: null, nextCheck: null, exposure: "none" }));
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

describe("Phase 2 co-learning", () => {
  it("shows a six-character invitation, expiry countdown, and explicit sign-in handoff without coach cues", async () => {
    render(<CoLearningLearnerPanel learnerId="kid-1" sessionId="lesson-1" />);
    await flush();
    click("Ask a grown-up to help");
    click("Show a grown-up a joining code");
    await flush();
    expect(host.textContent).toContain("AB12CD");
    expect(host.textContent).toMatch(/expires in \d+ seconds/);
    expect(host.querySelector('a[href*="/signin?returnTo="]')?.getAttribute("href")).toContain("invitationId%3Dinvite-1");
    expect(host.textContent).not.toContain("PRIVATE_COACH_CUE");
    expect(host.innerHTML).not.toContain("PRIVATE_COACH_CUE");
    expect(mocks.getCoach).not.toHaveBeenCalled();
  });

  it("sends a help request and keeps the supported-route message in the learner panel", async () => {
    render(<CoLearningLearnerPanel learnerId="kid-1" sessionId="lesson-1" />);
    await flush();
    click("Ask a grown-up to help");
    click("No grown-up around? Keep going with your tutor");
    await flush();
    expect(mocks.requestHelp).toHaveBeenCalledWith("lesson-1");
    expect(host.textContent).toContain("Your tutor can keep helping.");
  });

  it("maps an expired invitation code to recovery copy", async () => {
    mocks.join.mockResolvedValue({ ok: false, kind: "invalid", status: 400, error: "invitation_expired", body: { error: "invitation_expired" } });
    render(<ParentCoLearningJoin />);
    const input = host.querySelector<HTMLInputElement>("#co-learning-code")!;
    setValue(input, "ABC123");
    click("Join");
    await flush();
    expect(host.textContent).toContain("This code has expired.");
  });

  it("confirms the learner before polling coach content and suppresses cues during an independent check", async () => {
    mocks.getCoach.mockResolvedValue(ok(coach({ lessonState: "independent_check" })));
    render(<ParentCoLearningSession coLearningId="co-1" />);
    await flush();
    expect(host.textContent).toContain("You’re helping Ari with Fractions");
    expect(mocks.getCoach).not.toHaveBeenCalled();
    click("Yes, help this learner");
    await flush();
    expect(host.textContent).toContain("Let them try on their own now.");
    expect(host.textContent).not.toContain("PRIVATE_COACH_CUE");
  });

  it("leaves the adult binding before returning when the learner is not their child", async () => {
    render(<ParentCoLearningSession coLearningId="co-1" />);
    await flush();
    click("That’s not my child");
    await flush();
    expect(mocks.leave).toHaveBeenCalledWith("co-1", "wrong_learner");
    expect(mocks.push).toHaveBeenCalledWith("/parent/co-learning");
  });

  it("posts an unsure answer-exposure observation and finishes with the fresh-question debrief", async () => {
    render(<ParentCoLearningSession coLearningId="co-1" />);
    await flush();
    click("Yes, help this learner");
    await flush();
    expect(host.textContent).toContain("Just for you — don’t read this out during a check.");
    click("Offer a hint");
    click("Not sure");
    click("Save observation");
    await flush();
    expect(mocks.observation).toHaveBeenCalledWith("co-1", expect.objectContaining({ answerExposed: "unsure" }));
    click("Finish");
    await flush();
    expect(mocks.end).toHaveBeenCalledWith("co-1", 4);
    expect(host.textContent).toContain("Optional follow-up: Try a recipe");
    expect(host.textContent).toContain("We’ll use a fresh question");
  });

  it("hands the device back using the current session version", async () => {
    mocks.getCoach.mockResolvedValue(ok(coach({ options: ["hand_back"] })));
    render(<ParentCoLearningSession coLearningId="co-1" />);
    await flush();
    click("Yes, help this learner");
    await flush();
    click("Hand the device back");
    await flush();
    expect(mocks.handback).toHaveBeenCalledWith("co-1", 4);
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
