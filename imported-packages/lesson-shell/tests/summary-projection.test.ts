/**
 * Spec 4 — adult session review: SessionSummary extensions + server-side
 * RBAC audience trimming (specs/05 §1).
 *
 * Proves:
 *  1. buildSessionSummary derives scaffoldsUsed / independent from REAL
 *     session state only (absent when no graded work / no scaffolds), and
 *     stamps templateId only when the caller genuinely has one;
 *  2. supported work never counts as solo (independent split honesty);
 *  3. projectSummaryForAudience — family full; teacher allowlist (unknown /
 *     memories-adjacent keys never ride along); therapist gentle (no graded
 *     mastery numbers, no itemized evidence strings); district aggregate-safe
 *     (no learner name, no free-text observation strings);
 *  4. summaryAudienceForRole maps both role vocabularies and defaults to the
 *     MOST trimmed audience for unknown roles.
 */
import { describe, it, expect } from "vitest";
import { buildSessionSummary, projectSummaryForAudience, summaryAudienceForRole } from "../src/summary.js";
import { applyAnswer, initShellState } from "../src/machine.js";
import { standardRenderProfile } from "../src/adaptation.js";
import { TUTOR_SHELLS } from "../src/registry.js";
import { NOVA_TEMPLATES } from "../src/templates/nova.js";
import type { SessionSummary } from "../src/types.js";

/** Play the Nova template with a scripted mix of solo / hinted / support work. */
function playedState() {
  const template = NOVA_TEMPLATES[0];
  let state = initShellState({ now: new Date("2026-08-01T10:00:00Z"), mode: "lesson", masteryStart: 50 });
  const steps = template.lesson.steps;
  const advance = (
    i: number,
    result: "correct" | "support" | "accepted",
    hints: number,
    eventId: string,
  ) => {
    state = { ...state, stepIndex: i };
    state = applyAnswer({
      state,
      lesson: template.lesson,
      step: steps[i],
      clientEventId: eventId,
      now: new Date(Date.parse(state.clockAt) + 45_000),
      outcome: {
        result,
        masteryDelta: result === "correct" ? 2 : 0,
        starsDelta: result === "correct" ? 1 : 0,
        advance: true,
      },
      response: { choiceIndex: 0 },
      hintsUsedThisStep: hints,
      skillCode: template.lesson.skillCode,
    }).state;
  };

  advance(0, "accepted", 0, "e0"); // welcome
  advance(1, "accepted", 0, "e1"); // check-in
  advance(2, "correct", 0, "e2"); // solo
  advance(3, "accepted", 0, "e3"); // teach
  // Step 4: wrong #1 → hint ladder reveal (state.hintsUsed++), then a
  // correct answer WITH the hint → recorded as hinted (supported) work.
  state = { ...state, stepIndex: 4 };
  state = applyAnswer({
    state,
    lesson: template.lesson,
    step: steps[4],
    clientEventId: "e4-wrong",
    now: new Date(Date.parse(state.clockAt) + 30_000),
    outcome: { result: "incorrect", masteryDelta: 0, starsDelta: 0, advance: false },
    response: { choiceIndex: 1 },
    hintsUsedThisStep: 0,
    skillCode: template.lesson.skillCode,
  }).state;
  advance(4, "correct", 1, "e4-right"); // hinted correct → supported
  advance(5, "support", 2, "e5"); // solve-together → supported
  advance(6, "correct", 0, "e6"); // solo

  return { template, state };
}

function builtSummary(): SessionSummary {
  const { template, state } = playedState();
  return buildSessionSummary({
    learnerId: "l1",
    learnerName: "Maya",
    shell: TUTOR_SHELLS.nova,
    lesson: template.lesson,
    state,
    renderProfile: standardRenderProfile(),
    now: new Date("2026-08-01T10:20:00Z"),
    completed: true,
    templateId: template.id,
  });
}

describe("buildSessionSummary — Spec 4 extensions", () => {
  it("derives scaffoldsUsed and the independent split from real state", () => {
    const summary = builtSummary();
    expect(summary.templateId).toBe(NOVA_TEMPLATES[0].id);
    const byName = Object.fromEntries((summary.scaffoldsUsed ?? []).map((s) => [s.name, s.count]));
    expect(byName.hint).toBe(1); // the wrong-#1 ladder reveal
    expect(byName.solve_together).toBe(1);
    // 2 solo correct (no hints), 2 supported (hinted correct + solve-together).
    expect(summary.independent).toEqual({ solo: 2, supported: 2 });
  });

  it("supported work never counts as solo", () => {
    const summary = builtSummary();
    const graded = 4; // correct/incorrect/support outcomes in the script
    expect(summary.independent!.solo + summary.independent!.supported).toBe(graded);
    expect(summary.independent!.solo).toBe(2);
  });

  it("P9 pins (reconciliation F8): attempted counts settled outcomes once, nextReview stays absent", () => {
    const { state } = playedState();
    const summary = builtSummary();
    // Eight answers were played but step 4's wrong-#1 did not advance:
    // `attempted` is SETTLED server outcomes — a retried step counts once,
    // and the plan length is never used as a stand-in.
    expect(state.outcomes.length).toBe(7);
    expect(summary.attempted).toBe(7);
    // No real scheduler exists: a review date is never inferred from elapsed
    // time or fabricated — the field stays absent until one produces it.
    expect(summary.nextReview).toBeUndefined();
  });

  it("leaves the new fields absent when nothing real supports them", () => {
    const template = NOVA_TEMPLATES[0];
    const state = initShellState({ now: new Date("2026-08-01T10:00:00Z"), mode: "lesson", masteryStart: 50 });
    const summary = buildSessionSummary({
      learnerId: "l1",
      learnerName: "Maya",
      shell: TUTOR_SHELLS.nova,
      lesson: template.lesson,
      state,
      renderProfile: standardRenderProfile(),
      now: new Date("2026-08-01T10:05:00Z"),
      completed: false,
    });
    expect(summary.scaffoldsUsed).toBeUndefined();
    expect(summary.independent).toBeUndefined();
    expect(summary.templateId).toBeUndefined();
    expect(summary.agentActionCount).toBeUndefined();
    expect(summary.servedTier).toBeUndefined();
    expect(summary.profileVersion).toBeUndefined();
  });
});

describe("projectSummaryForAudience", () => {
  const full = {
    ...builtSummary(),
    agentActionCount: 6,
    servedTier: "full" as const,
    profileVersion: "1.2.0",
    contentSource: "authored",
    // A hypothetical future memories-adjacent field — must never survive a
    // non-family projection because the allowlists are constructive.
    tutorMemories: [{ content: "loves trains" }],
  };

  it("family: full payload untouched", () => {
    expect(projectSummaryForAudience(full, "family")).toBe(full);
  });

  it("teacher: full minus memories-adjacent fields, by allowlist construction", () => {
    const teacher = projectSummaryForAudience(full, "teacher") as Record<string, unknown>;
    expect(teacher.tutorMemories).toBeUndefined();
    expect(teacher.learner).toBe("Maya");
    expect(teacher.masteryFrom).toBe(full.masteryFrom);
    expect(teacher.flagsUsed).toEqual(full.flagsUsed);
    expect(teacher.agentActionCount).toBe(6);
    expect(teacher.contentSource).toBe("authored");
  });

  it("therapist: gentle — regulation/confidence/supports/breaks + counts kept; graded numbers and itemized evidence stripped", () => {
    const gentle = projectSummaryForAudience(full, "therapist") as Record<string, unknown>;
    expect(gentle.breaks).toBe(full.breaks);
    expect(gentle.confidence).toEqual(full.confidence);
    expect(gentle.supportsActive).toEqual(full.supportsActive);
    expect(gentle.hintsUsed).toBe(full.hintsUsed);
    expect(gentle.scaffoldsUsed).toEqual(full.scaffoldsUsed);
    expect(gentle.independent).toEqual(full.independent);
    expect(gentle.agentActionCount).toBe(6);
    // Graded academics: summarized (counts above), never itemized numbers.
    expect(gentle.masteryFrom).toBeUndefined();
    expect(gentle.masteryTo).toBeUndefined();
    expect(gentle.stars).toBeUndefined();
    expect(gentle.flagsUsed).toBeUndefined();
    expect(gentle.tutorMemories).toBeUndefined();
  });

  it("district: aggregate-safe — no learner name, no free-text observation strings", () => {
    const district = projectSummaryForAudience(full, "district") as Record<string, unknown>;
    expect(district.learner).toBeUndefined();
    expect(district.flagsUsed).toBeUndefined();
    expect(district.confidence).toBeUndefined();
    expect(district.tutorMemories).toBeUndefined();
    // Aggregation inputs survive.
    expect(district.masteryFrom).toBe(full.masteryFrom);
    expect(district.mins).toBe(full.mins);
    expect(district.learnerId).toBe("l1");
    expect(JSON.stringify(district)).not.toContain("Maya");
  });

  it("tolerates non-object rows without inventing anything", () => {
    expect(projectSummaryForAudience(null, "district")).toBeNull();
    expect(projectSummaryForAudience("x" as unknown, "therapist")).toBe("x");
  });
});

describe("summaryAudienceForRole", () => {
  it("maps both role vocabularies", () => {
    expect(summaryAudienceForRole("PARENT")).toBe("family");
    expect(summaryAudienceForRole("caregiver")).toBe("family");
    expect(summaryAudienceForRole("LEARNER")).toBe("family");
    expect(summaryAudienceForRole("teacher")).toBe("teacher");
    expect(summaryAudienceForRole("SCHOOL_ADMIN")).toBe("teacher");
    expect(summaryAudienceForRole("sped_lead")).toBe("teacher");
    expect(summaryAudienceForRole("THERAPIST")).toBe("therapist");
    expect(summaryAudienceForRole("district_admin")).toBe("district");
    expect(summaryAudienceForRole("platform_admin")).toBe("family");
    expect(summaryAudienceForRole("service")).toBe("family");
  });

  it("defaults unknown / missing roles to the MOST trimmed audience", () => {
    expect(summaryAudienceForRole("SUPPORT")).toBe("district");
    expect(summaryAudienceForRole(undefined)).toBe("district");
    expect(summaryAudienceForRole("")).toBe("district");
  });
});
