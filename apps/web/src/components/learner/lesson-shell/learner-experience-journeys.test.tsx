// @vitest-environment jsdom
import * as React from "react";
import { act } from "react";
import { readFileSync } from "node:fs";
import path from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { renderWithIntl, type IntlRender } from "@/test/render-with-intl";
import { registerForGrade, resolveLearnerOutcome, type LearnerAction, type LearnerOutcomeInput } from "@/lib/lesson-shell/learnerOutcome";
import type { SessionAdaptiveSummary } from "@/lib/api/adaptive-learning";
import { LessonEvidenceExplainer } from "@/components/adaptive/LessonEvidenceExplainer";
import { LearnerNextStep } from "./LearnerNextStep";
import { LessonPhaseStrip } from "./LessonPhaseStrip";

function fixture(name: string): LearnerOutcomeInput {
  const data = JSON.parse(readFileSync(path.resolve(process.cwd(), "../../docs/adaptive-learning/fixtures/learner-experience", `${name}.json`), "utf8"));
  expect(data.fixtureVersion).toBe("learner-experience/1");
  return data.input;
}

function summary(grade: string, overrides: Partial<SessionAdaptiveSummary> = {}): SessionAdaptiveSummary {
  return {
    sessionId: "journey-session", tutorSlug: "spark", subject: "science", completedAt: "2026-11-16T12:30:00Z", durationMinutes: 10, contentSource: "authored", fallbackReason: null,
    contract: { targetStatus: "validated", targetGrade: grade, objectiveGradeBand: grade, objectiveText: "Investigate energy transfer", standardCodes: ["MS-PS3"], bridgeSkills: [], readingDemand: "standard", requiredAccommodations: ["Read aloud"], instructionLanguage: "en", digest: "digest", authority: null, curriculumVersionId: null },
    bridge: null, conformance: { servedRole: "target", fullyVerified: true, hardFailure: false, checks: [] },
    independent: [], supported: [], uncertain: [], nextChanges: [], recentChanges: [], policyVersion: "progression/1",
    lastingVsDone: { sessionsCompleted: 1, transferChecks: { tracked: false, note: "No new-context check recorded." }, retentionChecks: { tracked: false, note: "No delayed check recorded." } },
    ...overrides,
  };
}

const mounts: IntlRender[] = [];
async function mount(node: React.ReactElement) {
  const rendered = await renderWithIntl(node);
  mounts.push(rendered);
  expect(rendered.intlErrors).toEqual([]);
  return rendered;
}
function next(input: LearnerOutcomeInput, onAction = vi.fn(), availableActions?: LearnerAction[]) {
  const outcome = resolveLearnerOutcome(input);
  return <LearnerNextStep outcome={outcome} availableActions={availableActions ?? [outcome.learner.primary.action, ...(outcome.learner.secondary ? [outcome.learner.secondary.action] : [])]} onAction={onAction} />;
}
afterEach(() => { mounts.splice(0).forEach((rendered) => rendered.unmount()); });

describe("named learner journeys (real components, fixture-backed service slices)", () => {
  it("Pre-K play + return: saved play offers resume/start fresh and never a score", async () => {
    const onAction = vi.fn();
    const register = registerForGrade("PRE_K");
    const rendered = await mount(next({ ...fixture("paused-saved-session"), register }, onAction));
    expect(rendered.container.querySelector('[role="status"]')?.getAttribute("aria-live")).toBe("polite");
    const buttons = [...rendered.container.querySelectorAll("button")];
    expect(buttons.map((button) => button.textContent)).toEqual(["Resume", "Start fresh"]);
    for (const button of buttons) {
      expect(button.className).toContain("min-h-16");
      act(() => button.click());
    }
    expect(onAction.mock.calls).toEqual([["resume"], ["start_fresh"]]);
    await rendered.rerender(next(fixture("prek-not-observed"), onAction));
    expect(rendered.container.textContent).toContain("Try another game");
    expect(rendered.container.textContent).toContain("All done for now");
    expect(rendered.container.textContent).not.toMatch(/score|wrong|\d\s*%/i);
    expect(rendered.intlErrors).toEqual([]);
  });

  it("same-grade differentiated: supported and independent learners see different evidence, not different enrolled grades", async () => {
    const supported = fixture("grade1-pair-assisted");
    const independent = fixture("grade1-pair-independent");
    expect(supported.register).toBe(registerForGrade("1"));
    expect(independent.register).toBe(supported.register);
    const assisted = await mount(<><LessonPhaseStrip {...supported} /><LessonEvidenceExplainer summary={summary("1", { supported: [{ skillId: "energy", standardCode: null, isBridge: false, attempted: 1, correct: 1, hintsUsed: 1, supportLevel: 1, outcome: "mastered_with_support", reason: "hint_or_scaffold" }] })} /></>);
    const alone = await mount(<><LessonPhaseStrip {...independent} /><LessonEvidenceExplainer summary={summary("1", { independent: [{ skillId: "energy", standardCode: null, isBridge: false, attempted: 1, correct: 1 }] })} /></>);
    expect(assisted.container.querySelector('[data-testid="lesson-evidence-line"]')?.textContent).toBe("Practice with help — keep going");
    expect(alone.container.querySelector('[data-testid="lesson-evidence-line"]')?.textContent).toBe("This one counts toward your goal");
    expect(assisted.container.textContent).toContain("Hint or instructional scaffold used");
    expect(assisted.container.textContent).toContain("No independent evidence recorded");
    expect(alone.container.textContent).toContain("No supported attempts recorded");
    for (const el of [assisted.container, alone.container]) expect(el.textContent).toContain("Enrolment grade: 1");
  });

  it("Grade 5 support modality: required read-aloud block belongs to an educator; an approved equivalent permits entry without lowering independence", async () => {
    const supports: NonNullable<LearnerOutcomeInput["supports"]> = {
      requirementsVersion: "support-requirements/1", readinessVersion: "support-readiness/1", policyVersion: "support-conformance-policy/1", revision: 1, governingProfileStatus: "approved",
      readiness: { status: "blocked_recoverable", reasonCodes: ["client_capability_missing"], recoveryActions: ["retry"] },
      supports: [{ key: "read_aloud", level: "required", label: "Words read aloud", fadeable: false, taskValidity: "valid", state: "unavailable", route: null, verification: "unverified", equivalent: null }], compatibleResponseMethods: [], capabilityReportRequested: [], unmappedRequiredSupport: false,
    };
    const base = { ...fixture("ready-with-activity"), register: registerForGrade("5") };
    const blocked = resolveLearnerOutcome({ ...base, supports });
    expect(blocked.adult.responsibleRole).toBe("educator");
    const onAction = vi.fn();
    const rendered = await mount(next({ ...base, supports }, onAction));
    expect(rendered.container.textContent).toContain("restore your required support");
    act(() => rendered.container.querySelector("button")!.click());
    expect(onAction).toHaveBeenCalledWith("request_adult_help");
    const restored: LearnerOutcomeInput = { ...base, supports: { ...supports, readiness: { status: "ready_with_equivalent", reasonCodes: ["equivalent_route_in_use"], recoveryActions: [] }, supports: supports.supports.map((support) => ({ ...support, state: "available", route: "equivalent", verification: "adult_attested", equivalent: "An adult reads the on-screen words aloud" })) } };
    expect(resolveLearnerOutcome(restored).learner.primary.action).toBe("start_lesson");
    await rendered.rerender(next(restored, onAction));
    act(() => rendered.container.querySelector("button")!.click());
    expect(onAction).toHaveBeenLastCalledWith("start_lesson");
    const barrier = fixture("grade5-access-barrier");
    const evidence = await mount(<><LessonPhaseStrip {...barrier} /><LessonEvidenceExplainer summary={summary("5", { supported: [{ skillId: "energy", standardCode: null, isBridge: false, attempted: 1, correct: 0, hintsUsed: null, supportLevel: null, outcome: "access_barrier", reason: "access_barrier" }] })} /></>);
    expect(evidence.container.textContent).toContain("Read aloud");
    expect(evidence.container.textContent).toContain("These accommodations did not lower independence");
    expect(evidence.container.querySelector('[data-testid="adult-access-barrier"]')?.textContent).toContain("Responsible role: educator");
    expect(evidence.container.querySelector('[data-testid="adult-access-barrier"]')?.textContent).toContain("The attempt was not counted");
    expect(rendered.intlErrors).toEqual([]);
  });

  it("Grade 7 bridge: learner copy has no grade; adult target and bridge remain distinct; re-entry needs the previous role", async () => {
    const bridge = fixture("grade7-science-bridge");
    const target = summary("7");
    const rendered = await mount(<><LessonPhaseStrip {...bridge} step={{ purpose: "practice", objectiveRole: "bridge" }} /><LessonEvidenceExplainer summary={summary("7", { contract: { ...target.contract!, targetStatus: "bridge_only", objectiveGradeBand: "5", bridgeSkills: [{ id: "science-prerequisite-5", title: "Compare forms of energy" }] }, bridge: { kind: "foundation", plannedSessions: { low: 2, high: 3 } }, conformance: { servedRole: "bridge", fullyVerified: true, hardFailure: false, checks: [] } })} /></>);
    const strip = rendered.container.querySelector('[data-testid="lesson-phase-strip"]')!;
    expect(strip.textContent).toContain("A quick warm-up, then back to Investigate energy transfer");
    expect(strip.textContent).not.toMatch(/grade|\b[57]\b/i);
    expect(rendered.container.textContent).toContain("Enrolment grade: 7");
    expect(rendered.container.textContent).toContain("Working skill grade band: 5");
    expect(rendered.container.textContent).toContain("does not count toward the Grade 7 goal");
    expect(rendered.container.textContent).toContain("when the service serves the target again");
    const reentry = fixture("grade7-science-bridge-reentry");
    const action = vi.fn();
    await rendered.rerender(next({ ...reentry, previousRole: undefined }, action));
    expect(rendered.container.textContent).not.toContain("Back to your goal");
    await rendered.rerender(next(reentry, action));
    expect(rendered.container.textContent).toContain("Back to your goal");
    act(() => rendered.container.querySelector("button")!.click());
    expect(action).toHaveBeenCalledWith("return_to_goal");
    expect(rendered.intlErrors).toEqual([]);
  });

  it.each(["9", "12"])("Grade %s sustained: expiry starts fresh; transfer stays in the secondary register", async (grade) => {
    const register = registerForGrade(grade);
    expect(register).toBe("g912");
    const action = vi.fn();
    const rendered = await mount(next({ ...fixture("paused-saved-session"), register, resume: { status: "unavailable", reason: "expired" } }, action));
    expect(rendered.container.textContent).toContain("Start fresh");
    expect(rendered.container.textContent).not.toContain("Resume");
    act(() => rendered.container.querySelector("button")!.click());
    expect(action).toHaveBeenCalledWith("start_fresh");
    const transfer = { ...fixture("grade9-course-transfer"), register };
    await rendered.rerender(<>{next(transfer, action)}<LessonPhaseStrip {...transfer} /></>);
    expect(rendered.container.textContent).toContain("Use it somewhere new");
    expect(resolveLearnerOutcome(transfer)).toMatchObject({ register: "g912", phase: "transfer" });
    expect(rendered.intlErrors).toEqual([]);
  });

  it.each([
    ["offline", "offline-mid-answer", {}, "keep_place_and_retry", "Your place is saved"],
    ["tutor unavailable", "ready-with-activity", { readiness: null, prepareStatus: "tutor_unavailable" }, "keep_place_and_retry", "The tutor is unavailable"],
    ["consent required", "consent-required", {}, "request_adult_help", "check permission"],
    ["completed resume", "resume-completed", {}, "continue", "This lesson is complete"],
  ] satisfies [string, string, LearnerOutcomeInput, LearnerAction, string][])("blocked/interrupted: %s keeps its service-authorized action", async (_name, name, override, action, message) => {
    const input = { ...fixture(name), ...override };
    const onAction = vi.fn();
    const rendered = await mount(next(input, onAction));
    expect(rendered.container.textContent).toContain(message);
    expect(rendered.container.querySelector('[role="status"]')?.getAttribute("aria-live")).toBe("polite");
    act(() => rendered.container.querySelector("button")!.click());
    expect(onAction).toHaveBeenCalledWith(action);
    await rendered.rerender(next(input, onAction, []));
    expect(rendered.container.querySelector("button")).toBeNull();
    expect(rendered.intlErrors).toEqual([]);
  });
});
