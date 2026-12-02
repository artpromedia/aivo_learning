// @vitest-environment jsdom
/**
 * MeetingCenter — 05-states.md "Meeting center: role unconfirmed (blocks
 * readiness)". A required-role gap must render as a visible, worded block,
 * never a silently-passed readiness state.
 */
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

import { describe, it, expect, afterEach, beforeEach, vi } from "vitest";
import * as React from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import type { MeetingDetailWire, MeetingReadinessWire } from "@/lib/api/iepCanonical";

const getMeeting = vi.fn();
const getMeetingReadiness = vi.fn();
const getNotice = vi.fn();
const addMeetingParticipant = vi.fn();
const updateMeetingParticipantAttendance = vi.fn();
const requestExcusal = vi.fn();
const decideExcusal = vi.fn();
const updateMeeting = vi.fn();
const recordMeetingDecision = vi.fn();

vi.mock("@/lib/api/iepCanonical", async () => {
  const actual = await vi.importActual<typeof import("@/lib/api/iepCanonical")>("@/lib/api/iepCanonical");
  return {
    ...actual,
    getMeeting: (...a: unknown[]) => getMeeting(...a),
    getMeetingReadiness: (...a: unknown[]) => getMeetingReadiness(...a),
    getNotice: (...a: unknown[]) => getNotice(...a),
    addMeetingParticipant: (...a: unknown[]) => addMeetingParticipant(...a),
    updateMeetingParticipantAttendance: (...a: unknown[]) => updateMeetingParticipantAttendance(...a),
    requestExcusal: (...a: unknown[]) => requestExcusal(...a),
    decideExcusal: (...a: unknown[]) => decideExcusal(...a),
    updateMeeting: (...a: unknown[]) => updateMeeting(...a),
    recordMeetingDecision: (...a: unknown[]) => recordMeetingDecision(...a),
  };
});

import { MeetingCenter } from "./MeetingCenter";

const MEETING: MeetingDetailWire = {
  id: "m1",
  planId: "p1",
  learnerId: "l1",
  meetingType: "annual_review",
  purpose: "Annual review of the IEP.",
  proposedTimes: [],
  agreedTime: null,
  timezone: "America/New_York",
  location: null,
  requiredRoles: ["general_education_teacher", "special_education_teacher", "lea_representative", "parent_guardian"],
  interpreter: null,
  parentLanguage: null,
  communicationMode: null,
  agenda: [],
  documentIds: [],
  notes: null,
  decisions: [],
  unresolvedIssues: [],
  noticeIds: [],
  recordingPolicy: null,
  status: "scheduled",
};

let container: HTMLDivElement | null = null;
let root: Root | null = null;

beforeEach(() => {
  getMeeting.mockReset().mockResolvedValue({ status: "success", data: MEETING });
  getNotice.mockReset();
  addMeetingParticipant.mockReset();
  updateMeetingParticipantAttendance.mockReset();
  requestExcusal.mockReset();
  decideExcusal.mockReset();
  updateMeeting.mockReset();
  recordMeetingDecision.mockReset();
});

afterEach(() => {
  if (root) act(() => root!.unmount());
  container?.remove();
  root = null;
  container = null;
});

async function render(el: React.ReactElement) {
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  await act(async () => {
    root!.render(el);
    for (let i = 0; i < 10; i++) await Promise.resolve();
  });
}

const text = () => container!.textContent ?? "";

describe("MeetingCenter — a role gap blocks readiness", () => {
  it("renders the LEA representative gap as a named, visible block and the overall state as not ready", async () => {
    const readiness: MeetingReadinessWire = {
      meetingId: "m1",
      meetingType: "annual_review",
      ready: false,
      checks: [
        { ruleId: "role-gen-ed", ruleLayer: "federal", severity: "blocking", passed: true },
        { ruleId: "role-sped", ruleLayer: "federal", severity: "blocking", passed: true },
        {
          ruleId: "role-lea",
          ruleLayer: "federal",
          severity: "blocking",
          passed: false,
          finding: 'Required role "lea_representative" was not attended and has no valid excusal for the recorded meeting.',
        },
      ],
    };
    getMeetingReadiness.mockResolvedValue({ status: "success", data: readiness });
    await render(<MeetingCenter learnerId="l1" meetingId="m1" />);

    expect(text()).toMatch(/not ready — role gaps/i);
    expect(text()).toContain('Required role "lea_representative" was not attended and has no valid excusal for the recorded meeting.');
  });

  it("renders 'Ready' with no gaps when every required role is satisfied", async () => {
    const readiness: MeetingReadinessWire = {
      meetingId: "m1",
      meetingType: "annual_review",
      ready: true,
      checks: [
        { ruleId: "role-gen-ed", ruleLayer: "federal", severity: "blocking", passed: true },
        { ruleId: "role-sped", ruleLayer: "federal", severity: "blocking", passed: true },
      ],
    };
    getMeetingReadiness.mockResolvedValue({ status: "success", data: readiness });
    await render(<MeetingCenter learnerId="l1" meetingId="m1" />);
    expect(text()).not.toMatch(/not ready/i);
    expect(text()).toContain("Ready");
    // The S12 staging journey reads the meeting's purpose from this hook.
    expect(container!.querySelector('[data-testid="staff-page-purpose"]')?.textContent).toBe("Annual review of the IEP.");
  });

  it("names the readiness source as unavailable rather than rendering a fabricated ready/not-ready state", async () => {
    getMeetingReadiness.mockResolvedValue({ status: "error", error: { code: "SVC_500", message: "boom" } });
    await render(<MeetingCenter learnerId="l1" meetingId="m1" />);
    expect(text()).toMatch(/readiness unavailable/i);
  });
});

describe("MeetingCenter — excusal state machine requires written parent agreement", () => {
  it("blocks the grant action's own state machine path until a parent-agreement id is present (server 409 surfaced)", async () => {
    getMeetingReadiness.mockResolvedValue({ status: "success", data: { meetingId: "m1", meetingType: "annual_review", ready: false, checks: [] } });
    addMeetingParticipant.mockResolvedValue({
      status: "success",
      data: { id: "part1", meetingId: "m1", personId: null, displayRole: "general_education_teacher", required: true, attendance: "invited" },
    });
    requestExcusal.mockResolvedValue({
      status: "success",
      data: { id: "exc1", meetingId: "m1", participantId: "part1", role: "general_education_teacher", areaDiscussed: false, parentAgreementDocumentId: null, parentConsentId: null, writtenInputDocumentId: null, state: "requested" },
    });
    decideExcusal.mockResolvedValue({ status: "error", error: { code: "SVC_409", message: "Excusal grant requirements not met." } });

    await render(<MeetingCenter learnerId="l1" meetingId="m1" />);

    act(() => {
      [...container!.querySelectorAll("button")].find((b) => /\+ Add participant/i.test(b.textContent ?? ""))!.click();
    });
    const roleInput = container!.querySelector('input[list="team-roles"]') as HTMLInputElement;
    act(() => {
      const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, "value")!.set!;
      setter.call(roleInput, "general_education_teacher");
      roleInput.dispatchEvent(new Event("input", { bubbles: true }));
    });
    await act(async () => {
      [...container!.querySelectorAll("button")].find((b) => /^Add$/.test(b.textContent ?? ""))!.click();
      for (let i = 0; i < 10; i++) await Promise.resolve();
    });
    expect(addMeetingParticipant).toHaveBeenCalled();

    await act(async () => {
      [...container!.querySelectorAll("button")].find((b) => /Request excusal — requires written parent agreement/i.test(b.textContent ?? ""))!.click();
      for (let i = 0; i < 5; i++) await Promise.resolve();
    });
    await act(async () => {
      [...container!.querySelectorAll("button")].find((b) => /^Request excusal$/.test(b.textContent ?? ""))!.click();
      for (let i = 0; i < 10; i++) await Promise.resolve();
    });
    expect(requestExcusal).toHaveBeenCalled();
    expect(text()).toContain("Excusal requested");

    await act(async () => {
      [...container!.querySelectorAll("button")].find((b) => /Grant \(parent agreed\)/i.test(b.textContent ?? ""))!.click();
      for (let i = 0; i < 10; i++) await Promise.resolve();
    });
    expect(decideExcusal).toHaveBeenCalled();
    expect(text()).toMatch(/Excusal grant requirements not met/i);
  });
});
