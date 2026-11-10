import { describe, expect, it } from "vitest";
import { generateSortModel, sortModelSchema, sortStateSchema, deriveSort, sortAnswer, sortClaim, SORT_FOCUSES, SORT_SCENARIOS } from "../../src/teaching/domains/compass-sort.js";
import { COMPASS_GRADE_BANDS } from "../../src/teaching/domains/compass-schema.js";

describe("compass sort models", () => {
  for (const gradeBand of COMPASS_GRADE_BANDS) for (const focus of SORT_FOCUSES) for (const scenario of SORT_SCENARIOS) it(`${gradeBand} ${focus} ${scenario}`, () => {
    for (const variant of [0, 1]) {
      const spec = { focus, scenario, gradeBand }, model = generateSortModel(spec, "test", variant);
      expect(model).toEqual(generateSortModel(spec, "test", variant));
      expect(sortModelSchema.safeParse(model).success).toBe(true);
      const states = [...model.beats, ...model.misconception.reteach, model.guided, model.misconception, model.misconception.fresh, ...model.apply.options].map(b => b.state);
      for (const state of states) {
        expect(state.derived).toEqual(deriveSort(state));
        expect(state.title).not.toMatch(/fictional|bookmark|with support/i);
        if (scenario === "laundry") for (const item of state.items) {
          if (item.label.startsWith("Red")) expect(item.attrs.color).toBe("Red");
          if (item.label.startsWith("Blue")) expect(item.attrs.color).toBe("Blue");
          if (item.label.startsWith("White")) expect(item.attrs.color).toBe("White");
        }
      }
      for (const task of [model.guided, model.misconception.fresh]) {
        const answer = sortAnswer(task.state, task.ask), wrong = task.choices.filter((_, i) => i !== task.correct);
        expect(task.choices[task.correct]!.label).toBe(answer);
        expect(new Set(task.choices.map(c => c.label)).size).toBe(3);
        expect(new Set(wrong.map(c => c.misconception)).size).toBe(2);
        expect(task.prompt.toLowerCase()).not.toContain(answer.toLowerCase());
        for (const hint of task.hints) expect(hint.toLowerCase()).not.toContain(answer.toLowerCase());
        for (const choice of wrong) {
          expect(choice.misconception).toBeTruthy();
          expect(choice.feedback!.toLowerCase()).toContain(task.state.title.toLowerCase());
          expect(choice.feedback!.toLowerCase()).not.toContain(answer.toLowerCase());
        }
        expect(task.choices[task.correct]!.feedback).toBeUndefined();
        expect(task.choices[task.correct]!.misconception).toBeUndefined();
      }
      expect(model.beats.length).toBeGreaterThanOrEqual(3);
      expect(model.beats.length).toBeLessThanOrEqual(6);
      for (const beat of model.beats) {
        expect(beat.state).not.toEqual(model.guided.state);
        expect(beat.caption).not.toContain(sortAnswer(model.guided.state, focus));
        expect(beat.caption.length).toBeLessThanOrEqual(280);
      }
      for (const beat of model.misconception.reteach) expect(model.beats.map(b => b.caption)).not.toContain(beat.caption);
      expect(sortClaim(model.misconception.state, model.misconception.claim)).toBe(model.misconception.claimHolds);
      expect(model.guided.state).not.toEqual(model.misconception.fresh.state);
      expect(model.guided.state.title).not.toBe(model.misconception.fresh.state.title);
      expect(sortAnswer(model.guided.state, focus)).not.toBe(sortAnswer(model.misconception.fresh.state, focus));
      expect(JSON.stringify(model)).not.toMatch(/"(?:score|mastery|points|xp)"/i);
      expect(JSON.stringify(model)).not.toMatch(/\ba (8|11|18|8\d)\b/);
      expect(JSON.stringify(model.apply)).not.toContain('"correct"');
      expect(model.apply.options.length).toBeGreaterThanOrEqual(2);

      for (const [i, beat] of model.beats.entries()) {
        expect(beat.state.items.some(p => beat.caption.includes(p.label))).toBe(true);
        if (i) expect(beat.state).not.toEqual(model.beats[i-1]!.state);
      }

      const mutate = (fn: (m: any) => void) => { const changed = structuredClone(model); fn(changed); expect(sortModelSchema.safeParse(changed).success).toBe(false); };
      mutate(m => { m.beats[0].state.derived.movedItems = ["Invented card"]; });
      mutate(m => { m.guided.correct = (m.guided.correct + 1) % 3; });
      mutate(m => { m.misconception.claimHolds = !m.misconception.claimHolds; });
      mutate(m => { m.misconception.fresh = m.guided; });
      mutate(m => { m.beats.forEach((b: any) => { delete b.why; }); });
      mutate(m => { m.themes = [{ variant: "garden", label: "Garden", nouns: {} }]; });
      mutate(m => { m.apply.options[0].correct = true; });
      mutate(m => { m.family = "COM-L04"; });
      mutate(m => { m.guided.choices[m.guided.correct].feedback = "Answer"; });
      mutate(m => { m.beats[1].id = m.beats[0].id; });
      mutate(m => { const wrong = m.guided.choices.filter((_: unknown, i: number) => i !== m.guided.correct); wrong[1].misconception = wrong[0].misconception; });
      mutate(m => { m.guided.choices[(m.guided.correct + 1) % 3].feedback = m.guided.choices[m.guided.correct].label; });
    }
  });
  it("rejects unknown specs, questions and claim types", () => {
    expect(() => generateSortModel({ focus: "unknown", scenario: SORT_SCENARIOS[0], gradeBand: "35" }, "bad")).toThrow();
    expect(() => generateSortModel({ focus: SORT_FOCUSES[0], scenario: "unknown", gradeBand: "35" }, "bad")).toThrow();
    expect(() => generateSortModel({ focus: SORT_FOCUSES[0], scenario: SORT_SCENARIOS[0], gradeBand: "35" }, "bad", -1)).toThrow();
    const m = generateSortModel({ focus: SORT_FOCUSES[0], scenario: SORT_SCENARIOS[0], gradeBand: "35" }, "test");
    expect(() => sortAnswer(m.guided.state, "unknown")).toThrow();
    expect(() => sortClaim(m.guided.state, { type: "unknown", params: {} })).toThrow();
    const empty = { ...m.guided.state, items: [] };
    expect(sortStateSchema.safeParse(empty).success).toBe(false);
    expect(deriveSort(empty).movedItems).toEqual([]);
  });
  it("groups in listed order and tracks membership under a changed rule", () => {
    const raw = { title: "Sam sorts game cards", rule: "shape", switchedRule: "color", targetId: "b", items: [
      { id: "a", label: "First card", attrs: { shape: "Round", color: "Round" } },
      { id: "b", label: "Second card", attrs: { shape: "Round", color: "Blue" } },
      { id: "c", label: "Third card", attrs: { shape: "Square", color: "Blue" } },
    ] };
    const d = deriveSort(raw);
    expect(d.groups).toEqual({ Round: ["First card", "Second card"], Square: ["Third card"] });
    expect(d.switchedGroups).toEqual({ Round: ["First card"], Blue: ["Second card", "Third card"] });
    expect(d.groupOf.b).toBe("Round");
    expect(d.switchedGroupOf.b).toBe("Blue");
    expect(d.movedItems).toEqual(["Second card", "Third card"]);
    expect(sortAnswer({ ...raw, derived: d }, "after_switch")).toBe("Blue");
    expect(sortAnswer({ ...raw, items: [raw.items[0]!], targetId: "a", derived: d }, "moved_item")).toBe("No item changes group");
    expect(deriveSort(raw)).toEqual(d);
  });
  it("rejects missing attributes, targets, duplicate cards and equal rules", () => {
    const base = generateSortModel({ focus: "group_of", scenario: "lunchbox", gradeBand: "35" }, "edges").guided.state;
    for (const change of [
      (s: typeof base) => { delete s.items[0]!.attrs[s.rule]; },
      (s: typeof base) => { s.items[1]!.id = s.items[0]!.id; },
      (s: typeof base) => { s.items[1]!.label = s.items[0]!.label; },
      (s: typeof base) => { s.targetId = "missing"; },
      (s: typeof base) => { s.switchedRule = s.rule; },
    ]) {
      const state = structuredClone(base); change(state);
      expect(sortStateSchema.safeParse(state).success).toBe(false);
      expect(() => deriveSort(state)).toThrow();
    }
  });
});
