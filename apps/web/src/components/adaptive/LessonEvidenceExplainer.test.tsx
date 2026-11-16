// @vitest-environment jsdom
import * as React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act } from "react";
import { renderWithIntl, WEB_LOCALES, messagesFor, type IntlRender } from "@/test/render-with-intl";
import type { SessionAdaptiveSummary } from "@/lib/api/adaptive-learning";
import { LessonEvidenceExplainer, SessionEvidenceExplainer } from "./LessonEvidenceExplainer";

const api = vi.hoisted(() => ({ latest: vi.fn(), session: vi.fn() }));
vi.mock("@/lib/api/adaptive-learning", () => ({
  getLatestSessionAdaptiveSummary: api.latest,
  getSessionAdaptiveSummary: api.session,
}));

function summary(overrides: Partial<SessionAdaptiveSummary> = {}): SessionAdaptiveSummary {
  return {
    sessionId: "session-1", tutorSlug: "spark", subject: "science", completedAt: "2026-11-16T12:30:00Z", durationMinutes: 10, contentSource: "authored", fallbackReason: null,
    contract: { targetStatus: "validated", targetGrade: "7", objectiveGradeBand: "7", objectiveText: "Investigate energy transfer", standardCodes: ["MS-PS3"], bridgeSkills: [], readingDemand: "standard", requiredAccommodations: ["Read aloud"], instructionLanguage: "en", digest: "digest", authority: null, curriculumVersionId: null },
    bridge: null, conformance: { servedRole: "target", fullyVerified: true, hardFailure: false, checks: [] },
    independent: [{ skillId: "energy", standardCode: "MS-PS3", isBridge: false, attempted: 3, correct: 2 }], supported: [], uncertain: [], nextChanges: [],
    lastingVsDone: { sessionsCompleted: 1, retentionChecks: { tracked: false, note: "No delayed check recorded." }, transferChecks: { tracked: false, note: "No new-context check recorded." } },
    recentChanges: [], policyVersion: "progression/1", ...overrides,
  };
}
const renders: IntlRender[] = [];
async function mount(s: SessionAdaptiveSummary) {
  const rendered = await renderWithIntl(<LessonEvidenceExplainer summary={s} />);
  renders.push(rendered);
  expect(rendered.intlErrors).toEqual([]);
  return rendered.container;
}
afterEach(() => { renders.splice(0).forEach((r) => r.unmount()); });
beforeEach(() => { api.latest.mockReset(); api.session.mockReset(); });

describe("LessonEvidenceExplainer", () => {
  it.each([["7", "Grade 7"], ["K", "Kindergarten"], ["PRE_K", "Pre-K"]])("labels the bridge target grade %s", async (targetGrade, label) => {
    const base = summary();
    const el = await mount(summary({ contract: { ...base.contract!, targetGrade }, bridge: { kind: "warmup", plannedSessions: null } }));
    expect(el.querySelector('[data-testid="adult-bridge-credit"]')?.textContent).toContain(`Bridge work does not count toward the ${label} goal.`);
  });
  it("distinguishes the enrolment target from a prerequisite bridge and never predicts re-entry", async () => {
    const base = summary();
    const el = await mount(summary({ contract: { ...base.contract!, targetStatus: "bridge_only", objectiveGradeBand: "5", bridgeSkills: [{ id: "energy-foundation", title: "Compare forms of energy" }] }, bridge: { kind: "foundation", plannedSessions: { low: 2, high: 3 } }, conformance: { ...base.conformance!, servedRole: "bridge" } }));
    expect(el.textContent).toContain("Official target: Investigate energy transfer");
    expect(el.textContent).toContain("Enrolment grade: 7");
    expect(el.textContent).toContain("Working skill grade band: 5");
    expect(el.textContent).toContain("Compare forms of energy");
    expect(el.textContent).toContain("Bridge type: Foundation work");
    expect(el.textContent).toContain("Planned bridge sessions: 2–3");
    expect(el.textContent).toContain("does not count toward the Grade 7 goal");
    expect(el.textContent).toContain("when the service serves the target again");
    expect(el.textContent).not.toMatch(/will return after|return in 3/i);
  });
  it("keeps independent-only evidence and access accommodations separate", async () => {
    const el = await mount(summary());
    expect(el.textContent).toContain("2 correct out of 3 attempts");
    expect(el.textContent).toContain("No supported attempts recorded");
    expect(el.textContent).toContain("These accommodations did not lower independence");
    expect(el.textContent).toContain("Read aloud");
    expect(el.textContent).toContain("Scoring policy: progression/1");
    expect(el.textContent).toContain("Nov 16, 2026");
    expect(el.querySelector('[data-testid="adult-access-barrier"]')).toBeNull();
  });
  it("assigns an access barrier to the educator and does not score the failed-access attempt", async () => {
    const el = await mount(summary({ independent: [], supported: [{ skillId: "energy", standardCode: null, isBridge: false, attempted: 5, correct: 4, hintsUsed: null, supportLevel: null, outcome: "access_barrier", reason: "access_barrier" }] }));
    const callout = el.querySelector('[data-testid="adult-access-barrier"]')!;
    expect(callout.getAttribute("aria-label")).toBe("Required accommodation unavailable");
    expect(callout.textContent).toContain("Responsible role: educator");
    expect(callout.textContent).toContain("The attempt was not counted");
    expect(el.textContent).not.toContain("4 correct out of 5");
    expect(el.textContent).toContain("Hints used: Pending / unavailable");
  });
  it("shows all supported reasons and the observation threshold without treating them as independent credit", async () => {
    const el = await mount(summary({ independent: [], supported: (["hint_or_scaffold", "prerequisite_gap", "emerging"] as const).map((reason) => ({ skillId: reason, standardCode: null, isBridge: true, attempted: 1, correct: 1, hintsUsed: 0, supportLevel: 1, outcome: "emerging", reason })), uncertain: [{ skillId: "energy", observations: 2, required: 5, status: "emerging", latestScore: 0.5, reason: "More independent observations needed." }] }));
    expect(el.textContent).toContain("Hint or instructional scaffold used");
    expect(el.textContent).toContain("Prerequisite gap identified");
    expect(el.textContent).toContain("Emerging evidence");
    expect(el.textContent).toContain("Observations: 2; required: 5");
    expect(el.textContent).toContain("Support events are separate from independent evidence");
    expect(el.textContent).toContain("not credit toward the official target");
  });
  it("makes unverified conformance explicit", async () => {
    const el = await mount(summary({ conformance: { servedRole: "bridge", fullyVerified: false, hardFailure: false, checks: [] } }));
    expect(el.textContent).toContain("Not yet verified");
    expect(el.textContent).toContain("Served lesson role");
    expect(el.textContent).toContain("Served lesson roleBridge");
  });
  it("states that a null contract was not recorded", async () => {
    const el = await mount(summary({ contract: null, conformance: null }));
    expect(el.textContent).toContain("No instruction contract recorded for this session");
    expect(el.textContent).toContain("Not yet verified");
    expect(el.textContent).not.toContain("Enrolment grade: 0");
  });
  it("shows explicit pending values for missing fields, not fabricated zeros", async () => {
    const el = await mount({ sessionId: "session-1", contract: { targetStatus: "unresolved" }, conformance: null } as SessionAdaptiveSummary);
    expect(el.textContent).toContain("Official target: Pending / unavailable");
    expect(el.textContent).toContain("Scoring policy: Pending / unavailable");
    expect(el.textContent).toContain("Completed: Pending / unavailable");
    expect(el.textContent).not.toMatch(/0 correct|0–0|No independent evidence recorded/);
  });
  it("shows next approved changes and explicitly untracked checks with the server notes", async () => {
    const el = await mount(summary({ nextChanges: [{ kind: "restore", what: "Restore visuals", why: "Required by the support plan" }] }));
    expect(el.textContent).toContain("Restore support: Restore visuals");
    expect(el.textContent).toContain("Required by the support plan");
    expect(el.textContent?.match(/Pending — not tracked yet/g)).toHaveLength(2);
    expect(el.textContent).toContain("No delayed check recorded.");
    expect(el.textContent).toContain("No new-context check recorded.");
  });
  it("does not throw or invent a timestamp for an invalid completion date", async () => {
    expect((await mount(summary({ completedAt: "invalid" }))).textContent).toContain("Completed: Pending / unavailable");
  });
  it.each(WEB_LOCALES)("renders the full evidence vocabulary in %s without missing translations", async (locale) => {
    const base = summary();
    const rich = summary({
      contract: { ...base.contract!, targetStatus: "bridge_only", objectiveGradeBand: "5", bridgeSkills: [{ id: "foundation", title: "Compare energy" }] }, bridge: { kind: "warmup", plannedSessions: { low: 1, high: 2 } },
      conformance: { ...base.conformance!, fullyVerified: false, servedRole: "bridge" },
      supported: (["hint_or_scaffold", "access_barrier", "prerequisite_gap", "emerging"] as const).map((reason) => ({ skillId: reason, standardCode: null, isBridge: true, attempted: 1, correct: 0, hintsUsed: 0, supportLevel: null, outcome: "emerging", reason })),
      uncertain: [{ skillId: "energy", observations: 1, required: 5, status: "emerging", latestScore: 0.5, reason: "More observations needed" }],
      nextChanges: (["keep", "fade_reversible", "restore", "check", "unchanged"] as const).map((kind) => ({ kind, what: "Support plan", why: "Service decision" })),
    });
    const rendered = await renderWithIntl(<LessonEvidenceExplainer summary={rich} />, { locale, messages: await messagesFor(locale) });
    renders.push(rendered);
    expect(rendered.intlErrors).toEqual([]);
  });
});

describe("relationship-scoped session reader", () => {
  it("uses the existing per-session API on parent review", async () => {
    api.session.mockResolvedValue({ status: "success", data: summary() });
    const rendered = await renderWithIntl(<SessionEvidenceExplainer learnerId="learner-1" sessionId="session-1" />);
    renders.push(rendered);
    expect(api.session).toHaveBeenCalledWith("learner-1", "session-1");
    expect(api.latest).not.toHaveBeenCalled();
    expect(rendered.container.querySelector('[data-testid="lesson-evidence-explainer"]')).not.toBeNull();
  });
  it("uses the existing latest-summary API for the teacher panel", async () => {
    api.latest.mockResolvedValue({ status: "success", data: summary() });
    const rendered = await renderWithIntl(<SessionEvidenceExplainer learnerId="learner-1" />);
    renders.push(rendered);
    expect(api.latest).toHaveBeenCalledWith("learner-1");
    expect(api.session).not.toHaveBeenCalled();
  });
  it("renders no evidence when access is refused", async () => {
    api.session.mockResolvedValue({ status: "error", error: { code: "FORBIDDEN", message: "Private detail" } });
    const rendered = await renderWithIntl(<SessionEvidenceExplainer learnerId="learner-1" sessionId="session-1" />);
    renders.push(rendered);
    expect(rendered.container.textContent).toBe("Session evidence is unavailable.");
    expect(rendered.container.textContent).not.toContain("Private detail");
    expect(rendered.container.querySelector('[data-testid="lesson-evidence-explainer"]')).toBeNull();
  });
  it("does not display a response for a different session", async () => {
    api.session.mockResolvedValue({ status: "success", data: summary({ sessionId: "other-session" }) });
    const rendered = await renderWithIntl(<SessionEvidenceExplainer learnerId="learner-1" sessionId="session-1" />);
    renders.push(rendered);
    expect(rendered.container.textContent).toBe("Session evidence is unavailable.");
  });
  it("shows a pending read rather than a zero-evidence result", async () => {
    let complete!: (value: unknown) => void;
    api.session.mockReturnValue(new Promise((resolve) => { complete = resolve; }));
    const rendered = await renderWithIntl(<SessionEvidenceExplainer learnerId="learner-1" sessionId="session-1" />);
    renders.push(rendered);
    expect(rendered.container.textContent).toBe("Loading session evidence…");
    await act(async () => complete({ status: "success", data: summary() }));
    expect(rendered.container.querySelector('[data-testid="lesson-evidence-explainer"]')).not.toBeNull();
  });
});
