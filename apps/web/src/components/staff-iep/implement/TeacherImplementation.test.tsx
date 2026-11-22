// @vitest-environment jsdom
/**
 * Surface F (design handoff 2026-09) — classroom-teacher implementation UI
 * over the canonical projection. Iron rules:
 *   1. Everything renders from the projection read; a learner with no active
 *      version never appears in the inbox, and the roster count is honest.
 *   2. NO authoring / signing / activation affordances exist on either screen.
 *   3. Acknowledge is one tap, sends the real call per pending duty, renders
 *      the exact receipt-not-consent statement and the server's receipt.
 *   4. A denied / revoked read renders the revoked state, never stale duties.
 *   5. An unsent observation says so and stays on the device (retry), never
 *      pretends to be recorded.
 */
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

import { describe, it, expect, afterEach, beforeEach, vi } from "vitest";
import * as React from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import type { TeacherImplementationInboxWire, TeacherLearnerImplementationWire } from "@/lib/api/iepCanonical";
import enMessages from "../../../../messages/en.json";

vi.mock("next-intl", () => {
  const lookup = (path: string): unknown =>
    path.split(".").reduce<unknown>((acc, part) => (acc && typeof acc === "object" ? (acc as Record<string, unknown>)[part] : undefined), enMessages as Record<string, unknown>);
  return {
    useFormatter: () => ({ dateTime: (value: Date) => value.toISOString() }),
    useTranslations: (ns?: string) => (key: string, vals?: Record<string, unknown>) => {
      const full = ns ? `${ns}.${key}` : key;
      const raw = lookup(full);
      if (typeof raw !== "string") throw new Error(`Missing i18n key: ${full}`);
      // Minimal ICU: `{n, plural, one {...} other {...}}` (with `#`) then plain `{var}`.
      const withPlural = raw.replace(/\{(\w+), plural,((?:\s*\w+\s*\{[^{}]*\})+)\s*\}/g, (_, name: string, branches: string) => {
        const n = Number(vals?.[name]);
        const map: Record<string, string> = {};
        for (const m of branches.matchAll(/(\w+)\s*\{([^{}]*)\}/g)) map[m[1]!] = m[2]!;
        return (map[n === 1 ? "one" : "other"] ?? map.other ?? "").replace(/#/g, String(n));
      });
      return withPlural.replace(/\{(\w+)\}/g, (_, name: string) => String(vals?.[name] ?? `{${name}}`));
    },
  };
});

const getTeacherImplementation = vi.fn();
const getTeacherImplementationLearner = vi.fn();
const acknowledgeResponsibility = vi.fn();
const createObservation = vi.fn();
const raiseImplementationBlocker = vi.fn();

vi.mock("@/lib/api/iepCanonical", async () => {
  const actual = await vi.importActual<typeof import("@/lib/api/iepCanonical")>("@/lib/api/iepCanonical");
  return {
    ...actual,
    getTeacherImplementation: (...a: unknown[]) => getTeacherImplementation(...a),
    getTeacherImplementationLearner: (...a: unknown[]) => getTeacherImplementationLearner(...a),
    acknowledgeResponsibility: (...a: unknown[]) => acknowledgeResponsibility(...a),
    createObservation: (...a: unknown[]) => createObservation(...a),
    raiseImplementationBlocker: (...a: unknown[]) => raiseImplementationBlocker(...a),
  };
});

import { TeacherImplementationInbox } from "./TeacherImplementationInbox";
import { TeacherLearnerImplementation } from "./TeacherLearnerImplementation";

const L1 = "11111111-1111-4111-8111-111111111111";
const ACK_STATEMENT = "This confirms you've received and read these responsibilities. It isn't a signature, consent, or a promise of compliance.";

const INBOX: TeacherImplementationInboxWire = {
  generatedAt: "2026-09-03T12:00:00.000Z",
  rosterLearnerCount: 3,
  learners: [
    {
      learnerId: L1,
      learnerName: "Maya R.",
      planId: "p1",
      activeVersion: { id: "v3", versionNumber: 3, effectiveStart: "2026-09-22", effectiveEnd: "2027-10-02", activatedAt: "2026-09-01T00:00:00.000Z", contentHash8: "9f41c2ae" },
      caseManager: { personId: "cm", name: "J. Whitfield" },
      upcomingMeeting: null,
      accommodationCount: 4,
      responsibilities: [
        { id: "r1", subjectKind: "accommodation", subjectId: "a1", subjectSummary: "Extended time — 1.5×", classContext: "Rm 114", state: "pending_ack", acknowledgedAt: null, effectiveStart: "2026-09-22", effectiveEnd: null, assignedAt: "2026-09-01T00:00:00.000Z", revision: 1 },
        { id: "r2", subjectKind: "goal_measure", subjectId: "g2", subjectSummary: "Task-initiation latency", classContext: null, state: "acknowledged", acknowledgedAt: "2026-09-02T00:00:00.000Z", effectiveStart: null, effectiveEnd: null, assignedAt: "2026-09-01T00:00:00.000Z", revision: 2 },
      ],
      pendingAcknowledgmentCount: 1,
      assignedMeasureCount: 1,
      openBlockers: [{ id: "b1", state: "responded" }],
    },
  ],
};

const LEARNER: TeacherLearnerImplementationWire = {
  generatedAt: "2026-09-03T12:00:00.000Z",
  learnerId: L1,
  learnerName: "Maya R.",
  state: "active",
  planId: "p1",
  activeVersion: INBOX.learners[0].activeVersion,
  caseManager: { personId: "cm", name: "J. Whitfield" },
  upcomingMeeting: null,
  accommodations: [
    { id: "a1", name: "Extended time — 1.5×", description: "All written assessments and multi-step independent work", contexts: ["assessment"], frequency: "every occurrence", settings: ["classroom", "testing"], responsibilityId: "r1", responsibilityState: "pending_ack", acknowledgedAt: null },
  ],
  responsibilities: INBOX.learners[0].responsibilities,
  measures: [
    {
      goalId: "g2",
      statement: "Task-initiation latency — goal 2",
      domain: "executive_function",
      measurementPlan: { id: "mp2", planVersion: 3, metricType: "duration", unit: "seconds", cadencePeriod: "weekly", cadencePerPeriod: 1, minimumObservations: 3 },
      responsibilityId: "r2",
      responsibilityState: "acknowledged",
      lastObservationByMe: { id: "o1", observedAt: "2026-08-28T00:00:00.000Z", valueRaw: 48, corrected: false },
    },
  ],
  blockers: [],
};

let container: HTMLDivElement | null = null;
let root: Root | null = null;

beforeEach(() => {
  for (const m of [getTeacherImplementation, getTeacherImplementationLearner, acknowledgeResponsibility, createObservation, raiseImplementationBlocker]) m.mockReset();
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
    for (let i = 0; i < 15; i++) await Promise.resolve();
  });
}
async function flush() {
  await act(async () => {
    for (let i = 0; i < 15; i++) await Promise.resolve();
  });
}
const text = () => container!.textContent ?? "";
const buttons = () => Array.from(container!.querySelectorAll("button"));

describe("TeacherImplementationInbox (F1)", () => {
  it("renders KPIs and the priority inbox from the projection only, with no authoring/activation affordances", async () => {
    getTeacherImplementation.mockResolvedValue({ status: "success", data: INBOX });
    await render(<TeacherImplementationInbox />);
    expect(container!.querySelector("h1")?.textContent).toBe("Implementation");
    expect(text()).toContain("1 learner with an active plan in your classes · 3 on your roster");
    expect(container!.querySelector('a[aria-label^="Needs acknowledgment: 1"]')).toBeTruthy();
    expect(container!.querySelector('a[aria-label^="Open blockers: 1"]')).toBeTruthy();
    expect(text()).toContain("1 new responsibility · Maya R.");
    expect(text()).toContain("Your blocker was answered · Maya R.");
    expect(container!.querySelector(`a[href="/teacher/implementation/${L1}"]`)).toBeTruthy();
    // Zero legal affordances on the classroom surface.
    expect(text()).not.toMatch(/activate|sign|approve|transition|author/i);
    expect(container!.querySelector('a[href*="/iep/create"]')).toBeNull();
  });

  it("an empty roster and a roster without active versions render distinct honest states", async () => {
    getTeacherImplementation.mockResolvedValue({ status: "success", data: { generatedAt: "x", rosterLearnerCount: 0, learners: [] } });
    await render(<TeacherImplementationInbox />);
    expect(text()).toMatch(/No learners on your roster/i);
    if (root) act(() => root!.unmount());
    getTeacherImplementation.mockResolvedValue({ status: "success", data: { generatedAt: "x", rosterLearnerCount: 2, learners: [] } });
    await render(<TeacherImplementationInbox />);
    expect(text()).toMatch(/No active IEP versions/i);
  });

  it("IEP_CANONICAL_NOT_ENABLED renders the honest not-enabled state", async () => {
    getTeacherImplementation.mockResolvedValue({ status: "error", error: { code: "IEP_CANONICAL_NOT_ENABLED", message: "off" } });
    await render(<TeacherImplementationInbox />);
    expect(text()).toMatch(/isn't turned on here yet/i);
  });
});

describe("TeacherLearnerImplementation (F2)", () => {
  it("renders the active version header, accommodation cards, assigned measure, and one-tap acknowledgment with the exact receipt copy", async () => {
    getTeacherImplementationLearner.mockResolvedValue({ status: "success", data: LEARNER });
    acknowledgeResponsibility.mockResolvedValue({
      status: "success",
      data: { responsibility: { ...LEARNER.responsibilities![0], state: "acknowledged", acknowledgedAt: "2026-09-03T12:00:00.000Z", personId: "me" }, idempotent: false, receipt: { id: "r1", actorId: "me", authorityBasis: "teacher", policyVersion: "2026.09.1", at: "2026-09-03T12:00:00.000Z", acknowledgedAt: "2026-09-03T12:00:00.000Z", statement: ACK_STATEMENT } },
    });
    await render(<TeacherLearnerImplementation learnerId={L1} />);
    expect(text()).toContain("Active version 3 · effective");
    expect(text()).toContain("sha256 · 9f41c2ae");
    expect(text()).toContain("J. Whitfield");
    expect(text()).toContain("Extended time — 1.5×");
    expect(text()).toContain("Task-initiation latency — goal 2");
    expect(text()).toContain(ACK_STATEMENT);
    expect(text()).not.toMatch(/present level|meeting notes|activate|sign the plan/i);

    const ack = buttons().find((b) => b.textContent === "Acknowledge received")!;
    expect(ack).toBeTruthy();
    await act(async () => {
      ack.click();
    });
    await flush();
    expect(acknowledgeResponsibility).toHaveBeenCalledTimes(1);
    expect(acknowledgeResponsibility).toHaveBeenCalledWith("r1");
    expect(text()).toContain("Received");
    expect(text()).toContain("Receipt");
  });

  it("an unsent observation stays as a device draft with retry — never shown as recorded", async () => {
    getTeacherImplementationLearner.mockResolvedValue({ status: "success", data: { ...LEARNER, responsibilities: [LEARNER.responsibilities![1]] } });
    createObservation.mockResolvedValueOnce({ status: "error", error: { code: "SERVICE_UNREACHABLE", message: "Could not reach the canonical IEP plane." } });
    await render(<TeacherLearnerImplementation learnerId={L1} />);
    const record = buttons().find((b) => b.textContent === "Record observation")!;
    await act(async () => {
      record.click();
    });
    const value = container!.querySelector<HTMLInputElement>('input[type="number"]')!;
    await act(async () => {
      const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!;
      setter.call(value, "36");
      value.dispatchEvent(new Event("input", { bubbles: true }));
    });
    const form = container!.querySelector("form")!;
    // Channel and quality are never defaulted: submitting without them does not send.
    await act(async () => {
      form.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }));
    });
    expect(createObservation).not.toHaveBeenCalled();
    const [channel, quality] = [...container!.querySelectorAll<HTMLSelectElement>("select")].slice(1);
    await act(async () => {
      const setSel = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, "value")!.set!;
      setSel.call(channel, "supported");
      channel.dispatchEvent(new Event("change", { bubbles: true }));
      setSel.call(quality, "medium");
      quality.dispatchEvent(new Event("change", { bubbles: true }));
    });
    const support = container!.querySelectorAll<HTMLTextAreaElement>("form textarea")[0]!;
    await act(async () => {
      const setTa = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")!.set!;
      setTa.call(support, "Visual schedule");
      support.dispatchEvent(new Event("input", { bubbles: true }));
    });
    // Instrument is never pre-filled: the teacher names the probe they used.
    const instrument = [...container!.querySelectorAll("label")]
      .find((l) => l.textContent?.startsWith("Instrument or probe"))!
      .querySelector("input")!;
    await act(async () => {
      const setIn = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!;
      setIn.call(instrument, "Weekly reading probe");
      instrument.dispatchEvent(new Event("input", { bubbles: true }));
    });
    await act(async () => {
      form.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }));
    });
    await flush();
    expect(createObservation).toHaveBeenCalledTimes(1);
    expect(createObservation.mock.calls[0][0]).toMatchObject({ channel: "supported", quality: "medium", supportDetail: "Visual schedule", instrument: "Weekly reading probe" });
    expect(container!.querySelector('[role="alert"]')?.textContent).toMatch(/Saved as a draft on this device — not sent yet/);
    expect(text()).not.toContain("Recorded");
    expect(buttons().some((b) => b.textContent === "Retry")).toBe(true);

    // Retry re-sends the SAME client key so the server dedupes.
    createObservation.mockResolvedValueOnce({ status: "success", data: { linked: true, observations: [{ id: "obs-9" }] } });
    await act(async () => {
      form.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }));
    });
    await flush();
    expect(createObservation).toHaveBeenCalledTimes(2);
    const first = createObservation.mock.calls[0][0] as { sourceEventId: string };
    const second = createObservation.mock.calls[1][0] as { sourceEventId: string };
    expect(second.sourceEventId).toBe(first.sourceEventId);
    expect(text()).toContain("Recorded");
  });

  it("a denied read renders the revoked-access state with no learner data", async () => {
    getTeacherImplementationLearner.mockResolvedValue({ status: "error", error: { code: "IEP_CAPABILITY_REQUIRED", message: "You don't have access to this." } });
    await render(<TeacherLearnerImplementation learnerId={L1} />);
    expect(text()).toMatch(/no longer have access/i);
    expect(text()).not.toContain("Maya");
  });

  it("a superseded / draft-only version renders the honest no-active state", async () => {
    getTeacherImplementationLearner.mockResolvedValue({ status: "success", data: { generatedAt: "x", learnerId: L1, learnerName: "Maya R.", state: "no_active_version", activeVersion: null } });
    await render(<TeacherLearnerImplementation learnerId={L1} />);
    expect(text()).toMatch(/No active version/i);
    expect(buttons().some((b) => b.textContent === "Acknowledge received")).toBe(false);
  });

  it("raising a blocker sends reason/urgency/context and renders the case-manager notification receipt", async () => {
    getTeacherImplementationLearner.mockResolvedValue({ status: "success", data: LEARNER });
    raiseImplementationBlocker.mockResolvedValue({
      status: "success",
      data: { blocker: { id: "blk-2031", responsibilityId: "r1", state: "open", urgency: "this_week", reasonCode: "scheduling", createdAt: "2026-09-03T12:00:00.000Z", respondedAt: null, resolvedAt: null, response: null, notifiedCaseManagerId: "cm" }, idempotent: false, receipt: { id: "blk-2031", at: "2026-09-03T12:00:00.000Z", notifiedCaseManagerId: "cm", statement: "Your case manager has been notified. Keep using the current written plan where you can — this report doesn't pause it." } },
    });
    await render(<TeacherLearnerImplementation learnerId={L1} />);
    const trigger = buttons().find((b) => b.textContent === "I can't implement this")!;
    await act(async () => {
      trigger.click();
    });
    const reason = container!.querySelector<HTMLTextAreaElement>("textarea[required]")!;
    await act(async () => {
      const setter = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")!.set!;
      setter.call(reason, "No small-group room is free.");
      reason.dispatchEvent(new Event("input", { bubbles: true }));
    });
    const forms = Array.from(container!.querySelectorAll("form"));
    await act(async () => {
      forms[forms.length - 1].dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }));
    });
    await flush();
    expect(raiseImplementationBlocker).toHaveBeenCalledTimes(1);
    const [, input] = raiseImplementationBlocker.mock.calls[0] as [string, { reasonCode: string; urgency: string; contextCode: string; reason: string }];
    expect(input).toMatchObject({ reasonCode: "scheduling", urgency: "this_week", contextCode: "classroom", reason: "No small-group room is free." });
    expect(text()).toContain("Your case manager J. Whitfield has been notified.");
    expect(text()).toContain("doesn't pause it");
  });

  it("links directly to the learner's current authorized plan (/learners/:id/iep)", async () => {
    getTeacherImplementationLearner.mockResolvedValue({ status: "success", data: LEARNER });
    await render(<TeacherLearnerImplementation learnerId={L1} />);
    expect(container!.querySelector(`a[href="/learners/${L1}/iep"]`)).toBeTruthy();
  });

  it("never labels scheduled_only or lapsed plans as Active version N on the detail header", async () => {
    getTeacherImplementationLearner.mockResolvedValue({
      status: "success",
      data: {
        ...LEARNER,
        planStatus: "scheduled_only",
        activeVersion: null,
        scheduledVersion: { id: "v4", versionNumber: 4, effectiveStart: "2027-01-15", effectiveEnd: "2027-10-02", activatedAt: "2026-11-20T00:00:00.000Z", contentHash8: "aa11bb22" },
      },
    });
    await render(<TeacherLearnerImplementation learnerId={L1} />);
    expect(text()).toContain("Scheduled version 4");
    expect(text()).toContain("aa11bb22");
    expect(text()).not.toContain("Active version 4");

    if (root) act(() => root!.unmount());
    getTeacherImplementationLearner.mockResolvedValue({
      status: "success",
      data: {
        ...LEARNER,
        planStatus: "lapsed",
      },
    });
    await render(<TeacherLearnerImplementation learnerId={L1} />);
    expect(text()).toContain("Lapsed version 3");
    expect(text()).not.toContain("Active version 3");
  });

  it("renders scheduledAccommodations with a What changed diff (added, updated, removed) and upcoming duty badges in AcknowledgeBar & BlockerEscalationForm", async () => {
    const schedLearner: TeacherLearnerImplementationWire = {
      ...LEARNER,
      planStatus: "in_force",
      scheduledVersion: { id: "v4", versionNumber: 4, effectiveStart: "2027-01-15", effectiveEnd: "2027-10-02", activatedAt: "2026-11-20T00:00:00.000Z", contentHash8: "cd34ef56" },
      accommodations: [
        { id: "a1", name: "Extended time — 1.5×", description: "All written assessments", contexts: ["assessment"], frequency: "every occurrence", settings: ["classroom"], responsibilityId: "r1", responsibilityState: "acknowledged", acknowledgedAt: "2026-09-02T00:00:00.000Z" },
        { id: "a-old", name: "Preferential seating", description: "Front row", contexts: ["instruction"], frequency: "daily", settings: ["classroom"], responsibilityId: null, responsibilityState: null, acknowledgedAt: null },
      ],
      scheduledAccommodations: [
        { id: "a1-v4", name: "Extended time — 1.5×", description: "All written assessments and quizzes", contexts: ["assessment"], frequency: "every occurrence", settings: ["classroom", "testing"], responsibilityId: "r-sched-1", responsibilityState: "pending_ack", acknowledgedAt: null },
        { id: "a-new", name: "Audio read-aloud", description: "Provide audio version of passages", contexts: ["reading"], frequency: "daily", settings: ["classroom"], responsibilityId: "r-sched-2", responsibilityState: "pending_ack", acknowledgedAt: null },
      ],
      responsibilities: [
        { id: "r1", subjectKind: "accommodation", subjectId: "a1", subjectSummary: "Extended time — 1.5×", classContext: "Rm 114", state: "acknowledged", acknowledgedAt: "2026-09-02T00:00:00.000Z", effectiveStart: "2026-09-22", effectiveEnd: null, assignedAt: "2026-09-01T00:00:00.000Z", revision: 1 },
        { id: "r-sched-2", versionId: "v4", appliesFromScheduledVersion: true, subjectKind: "accommodation", subjectId: "a-new", subjectSummary: "Audio read-aloud", classContext: "Rm 114", state: "pending_ack", acknowledgedAt: null, effectiveStart: "2027-01-15", effectiveEnd: null, assignedAt: "2026-11-20T00:00:00.000Z", revision: 1 },
      ],
    };
    getTeacherImplementationLearner.mockResolvedValue({ status: "success", data: schedLearner });
    acknowledgeResponsibility.mockResolvedValue({
      status: "success",
      data: {
        responsibility: { ...schedLearner.responsibilities![1], state: "acknowledged", acknowledgedAt: "2026-11-21T00:00:00.000Z", personId: "me" },
        idempotent: false,
        receipt: { id: "rc-sched-1", actorId: "me", authorityBasis: "teacher", policyVersion: "2026.09.1", at: "2026-11-21T00:00:00.000Z", acknowledgedAt: "2026-11-21T00:00:00.000Z", statement: ACK_STATEMENT },
      },
    });
    await render(<TeacherLearnerImplementation learnerId={L1} />);
    expect(text()).toContain("Scheduled update: Version 4");
    expect(text()).toContain("cd34ef56");
    expect(text()).toContain("What changed");
    expect(text()).toContain("Added");
    expect(text()).toContain("Audio read-aloud");
    expect(text()).toContain("Updated");
    expect(text()).toContain("Removed");
    expect(text()).toContain("Preferential seating");
    expect(text()).toMatch(/Applies starting .*Version 4/);

    // Early acknowledgment of scheduled duty works.
    const ack = buttons().find((b) => b.textContent === "Acknowledge received")!;
    await act(async () => { ack.click(); });
    await flush();
    expect(acknowledgeResponsibility).toHaveBeenCalledWith("r-sched-2");

    // Blocker form labels scheduled duties clearly.
    const trigger = buttons().find((b) => b.textContent === "I can't implement this")!;
    await act(async () => { trigger.click(); });
    const options = Array.from(container!.querySelectorAll("option")).map((o) => o.textContent ?? "");
    expect(options.some((o) => o.includes("Audio read-aloud") && o.includes("Upcoming"))).toBe(true);
  });

  it("refreshes cleanly when AcknowledgeBar encounters 409 version_superseded", async () => {
    getTeacherImplementationLearner.mockResolvedValue({ status: "success", data: LEARNER });
    acknowledgeResponsibility.mockResolvedValue({
      status: "error",
      error: { code: "version_superseded", message: "Version superseded" },
    });
    await render(<TeacherLearnerImplementation learnerId={L1} />);
    expect(getTeacherImplementationLearner).toHaveBeenCalledTimes(1);
    const ack = buttons().find((b) => b.textContent === "Acknowledge received")!;
    await act(async () => { ack.click(); });
    await flush();
    expect(text()).toMatch(/superseded/i);
    expect(getTeacherImplementationLearner).toHaveBeenCalledTimes(2);
  });

  it("handles 401, 410, and support-reason-required distinctly and purges local observation drafts on learnerId switch", async () => {
    getTeacherImplementationLearner.mockResolvedValueOnce({ status: "error", error: { code: "SVC_401", message: "Unauthorized" } });
    await render(<TeacherLearnerImplementation learnerId={L1} />);
    expect(text()).toMatch(/session has expired/i);
    if (root) act(() => root!.unmount());

    getTeacherImplementationLearner.mockResolvedValueOnce({ status: "error", error: { code: "IEP_CANONICAL_RETIRED", message: "Retired" } });
    await render(<TeacherLearnerImplementation learnerId={L1} />);
    expect(text()).toMatch(/retired/i);
    if (root) act(() => root!.unmount());

    getTeacherImplementationLearner.mockResolvedValueOnce({ status: "error", error: { code: "IEP_SUPPORT_REASON_REQUIRED", message: "Support reason required" } });
    await render(<TeacherLearnerImplementation learnerId={L1} />);
    expect(text()).toMatch(/audited support reason required/i);
    if (root) act(() => root!.unmount());

    // Local draft is purged when learnerId switches.
    const L2 = "22222222-2222-4222-8222-222222222222";
    getTeacherImplementationLearner
      .mockResolvedValueOnce({ status: "success", data: LEARNER })
      .mockResolvedValueOnce({ status: "success", data: { ...LEARNER, learnerId: L2, learnerName: "Sam K." } });
    await render(<TeacherLearnerImplementation learnerId={L1} />);
    const record = buttons().find((b) => b.textContent === "Record observation")!;
    await act(async () => { record.click(); });
    expect(container!.querySelector('form[aria-label="Record observation"]')).toBeTruthy();

    await act(async () => {
      root!.render(<TeacherLearnerImplementation learnerId={L2} />);
      for (let i = 0; i < 15; i++) await Promise.resolve();
    });
    expect(text()).toContain("Sam K.");
    expect(container!.querySelector('form[aria-label="Record observation"]')).toBeNull();
  });
});

describe("TeacherImplementationInbox (F1) — planStatus, scheduled duties, and 401/403/410/support-reason states", () => {
  it("surfaces scheduled_only and lapsed statuses without Active version wording and separates upcoming duties in the queue", async () => {
    getTeacherImplementation.mockResolvedValue({
      status: "success",
      data: {
        generatedAt: "2026-11-21T12:00:00.000Z",
        rosterLearnerCount: 2,
        learners: [
          {
            ...INBOX.learners[0],
            planStatus: "scheduled_only",
            scheduledVersion: { id: "v4", versionNumber: 4, effectiveStart: "2027-01-15", effectiveEnd: "2027-10-02", activatedAt: "2026-11-20T00:00:00.000Z", contentHash8: "1234abcd" },
            responsibilities: [
              { id: "r-sched", versionId: "v4", appliesFromScheduledVersion: true, subjectKind: "accommodation", subjectId: "a2", subjectSummary: "Audio read-aloud", classContext: "Rm 114", state: "pending_ack", acknowledgedAt: null, effectiveStart: "2027-01-15", effectiveEnd: null, assignedAt: "2026-11-20T00:00:00.000Z", revision: 1 },
            ],
            openBlockers: [],
          },
          {
            ...INBOX.learners[0],
            learnerId: "22222222-2222-4222-8222-222222222222",
            learnerName: "Alex P.",
            planStatus: "lapsed",
            responsibilities: [],
            openBlockers: [],
          },
        ],
      },
    });
    await render(<TeacherImplementationInbox />);
    expect(text()).toContain("Scheduled version 4");
    expect(text()).toContain("1234abcd");
    expect(text()).toContain("1 upcoming responsibility · Maya R.");
    expect(text()).toContain("Applies starting");
    expect(text()).toContain("Lapsed version 3");
    expect(text()).not.toContain("active since");
    expect(text()).not.toMatch(/activate|sign|approve|transition|author/i);
  });

  it("handles 403, 401, 410, and support-reason-required cleanly on the inbox", async () => {
    getTeacherImplementation.mockResolvedValueOnce({ status: "error", error: { code: "SVC_403", message: "Forbidden" } });
    await render(<TeacherImplementationInbox />);
    expect(text()).toMatch(/don't have access/i);
    if (root) act(() => root!.unmount());

    getTeacherImplementation.mockResolvedValueOnce({ status: "error", error: { code: "SVC_401", message: "Unauthorized" } });
    await render(<TeacherImplementationInbox />);
    expect(text()).toMatch(/session has expired/i);
    if (root) act(() => root!.unmount());

    getTeacherImplementation.mockResolvedValueOnce({ status: "error", error: { code: "IEP_CANONICAL_RETIRED", message: "Retired" } });
    await render(<TeacherImplementationInbox />);
    expect(text()).toMatch(/retired/i);
    if (root) act(() => root!.unmount());

    getTeacherImplementation.mockResolvedValueOnce({ status: "error", error: { code: "IEP_SUPPORT_REASON_REQUIRED", message: "Need reason" } });
    await render(<TeacherImplementationInbox />);
    expect(text()).toMatch(/audited support reason required/i);
  });
});
