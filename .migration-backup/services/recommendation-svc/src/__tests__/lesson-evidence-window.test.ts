/**
 * D1 — pure evidence → window mapping (lesson-evidence-window.ts) run
 * through the UNCHANGED monitor rules and default thresholds.
 */
import { describe, expect, it } from "vitest";
import {
  classifyEvidenceRow,
  deriveLessonEvidenceWindow,
  independentEstimate,
  isBaselineAnchorSkill,
  type LessonEvidenceRow,
} from "../services/lesson-evidence-window.js";
import { DEFAULT_THRESHOLDS, classifySkill } from "../services/monitor-rules.js";

const NOW = new Date("2026-10-01T12:00:00Z");
let seq = 0;

function rows(
  specs: Array<{
    outcome: string;
    supportLevel?: number;
    hintsUsed?: number;
    sessionId?: string;
  }>,
): LessonEvidenceRow[] {
  return specs.map((s, i) => {
    seq += 1;
    return {
      id: `00000000-0000-0000-0000-${String(seq).padStart(12, "0")}`,
      skillId: "ccss-math.4.nbt.b.4",
      subjectKey: "math",
      sessionId: s.sessionId ?? `session-${seq}`,
      outcome: s.outcome,
      supportLevel: s.supportLevel ?? 1,
      hintsUsed: s.hintsUsed ?? 0,
      createdAt: new Date(NOW.getTime() - (specs.length - i) * 3_600_000),
    };
  });
}

const derive = (r: LessonEvidenceRow[]) =>
  deriveLessonEvidenceWindow("ccss-math.4.nbt.b.4", r, DEFAULT_THRESHOLDS);
const classify = (r: LessonEvidenceRow[]) =>
  classifySkill(derive(r).window, DEFAULT_THRESHOLDS, NOW).type;

const ind = (n: number, outcome = "mastered_independent") =>
  Array.from({ length: n }, () => ({ outcome }));

describe("evidence row classes", () => {
  it("maps outcomes × support to independent / supported / barrier / ignored", () => {
    const c = (outcome: string, supportLevel = 1, hintsUsed = 0) =>
      classifyEvidenceRow({ outcome, supportLevel, hintsUsed });
    expect(c("mastered_independent")).toBe("independent_success");
    expect(c("mastered_independent", 0)).toBe("independent_success");
    // Defensive: a support-bearing row is never independent success.
    expect(c("mastered_independent", 2)).toBe("supported");
    expect(c("mastered_independent", 1, 1)).toBe("supported");
    expect(c("emerging")).toBe("independent_non_success");
    expect(c("prerequisite_gap")).toBe("independent_non_success");
    expect(c("emerging", 2)).toBe("supported");
    expect(c("prerequisite_gap", 1, 2)).toBe("supported");
    expect(c("mastered_with_support")).toBe("supported");
    expect(c("access_barrier")).toBe("access_barrier");
    expect(c("access_barrier", 3)).toBe("access_barrier");
    expect(c("not_assessed")).toBe("ignored");
    expect(c("some_future_outcome")).toBe("ignored");
  });

  it("recognises baseline anchor seeds", () => {
    expect(isBaselineAnchorSkill("baseline:math")).toBe(true);
    expect(isBaselineAnchorSkill("ccss-math.4.nbt.b.4")).toBe(false);
  });
});

describe("deriveLessonEvidenceWindow", () => {
  it("builds the p-series from independent sessions only (rolling mean over minSessions)", () => {
    const d = derive(
      rows([
        ...ind(3),
        { outcome: "mastered_with_support", supportLevel: 2 },
        { outcome: "access_barrier" },
        ...ind(3, "emerging"),
      ]),
    );
    expect(d.sessionValues).toEqual([1, 1, 1, 0, 0, 0]);
    expect(d.window.recentP).toEqual([1, 1, 1, 0.6667, 0.3333, 0]);
    expect(d.window.p).toBe(0);
    expect(d.window.trend).toBe("declining");
    expect(d.window.independentObs).toBe(6);
    expect(d.window.supportedObs).toBe(1);
    expect(d.window.accessBarrierCount).toBe(1);
    expect(d.window.nObs).toBe(8);
    expect(d.window.distinctSessions).toBe(8);
    expect(d.window.uncertainty).toBeNull();
    expect(d.window.evidenceSource).toBe("lesson_evidence");
    expect(d.evidenceIds.length).toBe(8);
  });

  it("a session's rows collapse to ONE session value", () => {
    const d = derive(
      rows([
        ...ind(2),
        { outcome: "emerging", sessionId: "same" },
        { outcome: "mastered_independent", sessionId: "same" },
        { outcome: "emerging", sessionId: "same" },
        { outcome: "emerging", sessionId: "same" },
      ]),
    );
    expect(d.sessionValues).toEqual([1, 1, 0.25]);
    expect(d.window.distinctSessions).toBe(3);
  });

  it("not_assessed rows only date the window", () => {
    const d = derive(rows([{ outcome: "not_assessed" }]));
    expect(d.window.nObs).toBe(0);
    expect(d.window.lastEvidenceAt).toBeInstanceOf(Date);
    expect(classifySkill(d.window, DEFAULT_THRESHOLDS, NOW).type).toBe("not_assessed");
  });

  it("no independent session ⇒ no published estimate", () => {
    const d = derive(rows(Array.from({ length: 5 }, () => ({ outcome: "access_barrier" }))));
    expect(d.window.independentSessions).toBe(0);
    expect(independentEstimate(d.window)).toBeNull();
    // A model window always publishes its posterior.
    expect(independentEstimate({ ...d.window, evidenceSource: "mastery_model", p: 0.4 })).toBe(0.4);
  });
});

describe("monitor rules over lesson-evidence windows (default thresholds)", () => {
  it("dominant access barrier → access_barrier", () => {
    expect(classify(rows([...ind(3), ...ind(3, "access_barrier")]))).toBe("access_barrier");
  });

  it("flat independent non-success → plateau", () => {
    expect(classify(rows(ind(5, "emerging")))).toBe("plateau");
  });

  it("≥ 2 prerequisite gaps with low independent success → prerequisite_gap", () => {
    expect(
      classify(rows([...ind(2, "emerging"), ...ind(3, "prerequisite_gap")])),
    ).toBe("prerequisite_gap");
  });

  it("sustained multi-session decline → sustained_regression", () => {
    expect(classify(rows([...ind(3), ...ind(3, "emerging")]))).toBe("sustained_regression");
  });

  it("a single bad session never classifies as regression, wherever it falls", () => {
    for (let before = 2; before <= 8; before += 1) {
      for (let after = 0; after <= 3; after += 1) {
        const r = rows([
          ...ind(before),
          { outcome: "emerging", sessionId: `bad-${before}-${after}` },
          { outcome: "emerging", sessionId: `bad-${before}-${after}` },
          { outcome: "prerequisite_gap", sessionId: `bad-${before}-${after}` },
          ...ind(after),
        ]);
        const w = derive(r).window;
        expect(w.trend, `before=${before} after=${after}`).not.toBe("declining");
        expect(classifySkill(w, DEFAULT_THRESHOLDS, NOW).type).not.toBe("sustained_regression");
      }
    }
  });

  it("supported misses after independent success are not a regression", () => {
    const r = rows([
      ...ind(3),
      { outcome: "emerging", supportLevel: 2 },
      { outcome: "emerging", supportLevel: 3 },
      { outcome: "emerging", hintsUsed: 1 },
    ]);
    const w = derive(r).window;
    expect(w.recentP).toEqual([1, 1, 1]);
    expect(classifySkill(w, DEFAULT_THRESHOLDS, NOW).type).not.toBe("sustained_regression");
  });

  it("supported successes are never independent mastery", () => {
    const type = classify(
      rows(Array.from({ length: 6 }, () => ({ outcome: "mastered_with_support", supportLevel: 2 }))),
    );
    expect(type).not.toBe("mastered_independent");
  });

  it("sustained independent success → mastered_independent", () => {
    expect(classify(rows(ind(5)))).toBe("mastered_independent");
  });
});
