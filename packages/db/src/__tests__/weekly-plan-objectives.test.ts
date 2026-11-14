/**
 * Weekly-plan objective identity and plan precedence (SG07) — the rules
 * family-svc writes with and learning-svc reads with.
 */
import { describe, expect, it } from "vitest";
import {
  assignWeeklyObjectiveIds,
  compareWeeklyPlanPrecedence,
  normalizeWeeklyObjectiveText,
  weeklyObjectiveContentHash,
  weeklyPlanServableOn,
} from "../weekly-plan-objectives.js";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

/** Deterministic ids so the assertions name exact values. */
function counter() {
  let n = 0;
  return () => `00000000-0000-4000-8000-${String(++n).padStart(12, "0")}`;
}

describe("assignWeeklyObjectiveIds", () => {
  it("gives every objective of a first revision a fresh id and its position", () => {
    const out = assignWeeklyObjectiveIds([{ text: "A" }, { text: "B" }], null, 1);
    expect(out.map((o) => o.orderIndex)).toEqual([0, 1]);
    expect(out.map((o) => o.sinceRevision)).toEqual([1, 1]);
    for (const o of out) expect(o.id).toMatch(UUID_RE);
    expect(out[0].id).not.toBe(out[1].id);
  });

  it("keeps the id of unchanged wording wherever it moves, with or without an echoed id", () => {
    const rev1 = assignWeeklyObjectiveIds([{ text: "Add fractions" }, { text: "Compare fractions" }], null, 1, counter());
    const [a, b] = rev1;
    // Plain text resent in a new order (a client that knows nothing about ids).
    const moved = assignWeeklyObjectiveIds([{ text: "compare   FRACTIONS" }, { text: "Add fractions" }], rev1, 2);
    expect(moved.map((o) => [o.id, o.orderIndex, o.sinceRevision])).toEqual([
      [b.id, 0, 1],
      [a.id, 1, 1],
    ]);
    // Ids echoed back alongside unchanged wording.
    const echoed = assignWeeklyObjectiveIds([{ id: b.id, text: "Compare fractions" }, { id: a.id, text: "Add fractions" }], rev1, 2);
    expect(echoed.map((o) => o.id)).toEqual([b.id, a.id]);
  });

  it("mints a new id for reworded content and records what it replaced", () => {
    const rev1 = assignWeeklyObjectiveIds([{ text: "Add fractions" }, { text: "Compare fractions" }], null, 1, counter());
    const next = assignWeeklyObjectiveIds(
      [{ id: rev1[0].id, text: "Add fractions with unlike denominators" }, { text: "Compare fractions" }],
      rev1,
      2,
      () => "99999999-0000-4000-8000-000000000000",
    );
    expect(next[0]).toMatchObject({
      id: "99999999-0000-4000-8000-000000000000",
      sinceRevision: 2,
      supersedesId: rev1[0].id,
      orderIndex: 0,
    });
    expect(next[1]).toMatchObject({ id: rev1[1].id, sinceRevision: 1 });
    // The lineage survives a later revision that leaves the objective alone.
    const later = assignWeeklyObjectiveIds([{ text: "Compare fractions" }, { text: "Add fractions with unlike denominators" }], next, 3);
    expect(later[1]).toMatchObject({ id: next[0].id, sinceRevision: 2, supersedesId: rev1[0].id, orderIndex: 1 });
  });

  it("never adopts an id that is not an objective of the previous revision", () => {
    const rev1 = assignWeeklyObjectiveIds([{ text: "A" }], null, 1, counter());
    const foreign = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
    const next = assignWeeklyObjectiveIds([{ id: foreign, text: "B" }, { id: "not-a-uuid", text: "C" }], rev1, 2);
    expect(next.map((o) => o.id)).not.toContain(foreign);
    expect(next.map((o) => o.id)).not.toContain("not-a-uuid");
    expect(next.every((o) => !("supersedesId" in o))).toBe(true);
    // A previous objective without a usable id cannot be claimed either.
    const fromLegacy = assignWeeklyObjectiveIds([{ text: "A" }], [{ text: "A" }, { id: 7, text: "A" }], 2);
    expect(fromLegacy[0].id).toMatch(UUID_RE);
    expect(fromLegacy[0].sinceRevision).toBe(2);
  });

  it("hands one previous id to one objective only (duplicated wording stays distinct)", () => {
    const rev1 = assignWeeklyObjectiveIds([{ text: "Practice" }, { text: "Practice" }], null, 1, counter());
    const same = assignWeeklyObjectiveIds([{ text: "Practice" }, { text: "Practice" }, { text: "Practice" }], rev1, 2);
    expect(same[0].id).toBe(rev1[0].id);
    expect(same[1].id).toBe(rev1[1].id);
    expect(new Set(same.map((o) => o.id)).size).toBe(3);
    expect(same[2].sinceRevision).toBe(2);
    // The same id claimed twice is honoured once.
    const twice = assignWeeklyObjectiveIds([{ id: rev1[0].id, text: "Practice" }, { id: rev1[0].id, text: "Practice" }], rev1, 2);
    expect(twice[0].id).toBe(rev1[0].id);
    expect(twice[1].id).toBe(rev1[1].id);
  });

  it("does not invent a first revision for an objective that predates ids", () => {
    // What migration 0405 leaves behind: an id, no sinceRevision.
    const backfilled = [{ id: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb", orderIndex: 0, text: "Legacy" }];
    const next = assignWeeklyObjectiveIds([{ text: "Legacy" }, { text: "New" }], backfilled, 6);
    expect(next[0]).toMatchObject({ id: backfilled[0].id, sinceRevision: null });
    expect(next[1].sinceRevision).toBe(6);
  });

  it("keeps the caller's other fields", () => {
    const [o] = assignWeeklyObjectiveIds([{ text: "A", skillRefs: ["s1"], sourceAnchor: { line: 3 } }], null, 1);
    expect(o).toMatchObject({ text: "A", skillRefs: ["s1"], sourceAnchor: { line: 3 }, orderIndex: 0 });
  });
});

describe("wording equivalence", () => {
  it("ignores case, surrounding/inner whitespace and compatibility forms only", () => {
    expect(normalizeWeeklyObjectiveText("  Add\tFractions \n")).toBe("add fractions");
    expect(weeklyObjectiveContentHash("Add fractions")).toBe(weeklyObjectiveContentHash(" add  FRACTIONS "));
    expect(weeklyObjectiveContentHash("Ｆractions")).toBe(weeklyObjectiveContentHash("Fractions"));
    expect(weeklyObjectiveContentHash("Add fractions")).not.toBe(weeklyObjectiveContentHash("Add fraction"));
    expect(weeklyObjectiveContentHash("Add fractions")).toMatch(/^[0-9a-f]{32}$/);
  });
});

describe("plan precedence and servability", () => {
  const plan = (scopeType: string, weekStart: string, revision: number) => ({ scopeType, weekStart, revision });

  it("orders LEARNER before CLASSROOM, then the later week, then the later revision", () => {
    const plans = [
      plan("CLASSROOM", "2026-11-09", 9),
      plan("LEARNER", "2026-11-02", 1),
      plan("LEARNER", "2026-11-09", 2),
      plan("LEARNER", "2026-11-09", 5),
    ];
    expect([...plans].sort(compareWeeklyPlanPrecedence)).toEqual([
      plan("LEARNER", "2026-11-09", 5),
      plan("LEARNER", "2026-11-09", 2),
      plan("LEARNER", "2026-11-02", 1),
      plan("CLASSROOM", "2026-11-09", 9),
    ]);
  });

  it("serves only a READY plan, inside its week, that has a worded objective", () => {
    const base = { state: "READY", weekStart: "2026-11-09", weekEnd: "2026-11-15", objectives: [{ text: "A" }] };
    expect(weeklyPlanServableOn(base, "2026-11-10")).toBe(true);
    expect(weeklyPlanServableOn(base, "2026-11-09")).toBe(true);
    expect(weeklyPlanServableOn(base, "2026-11-15")).toBe(true);
    expect(weeklyPlanServableOn(base, "2026-11-08")).toBe(false);
    expect(weeklyPlanServableOn(base, "2026-11-16")).toBe(false);
    for (const state of ["PROCESSING", "NEEDS_CORRECTION", "CONFLICT", "SUPERSEDED", "WITHDRAWN", "SOMETHING_NEW"]) {
      expect(weeklyPlanServableOn({ ...base, state }, "2026-11-10"), state).toBe(false);
    }
    expect(weeklyPlanServableOn({ ...base, objectives: [] }, "2026-11-10")).toBe(false);
    expect(weeklyPlanServableOn({ ...base, objectives: [{ text: "" }] }, "2026-11-10")).toBe(false);
    expect(weeklyPlanServableOn({ ...base, weekStart: null }, "2026-11-10")).toBe(false);
  });
});
