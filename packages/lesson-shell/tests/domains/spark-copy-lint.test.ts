import { describe, expect, it } from "vitest";
import { SPARK_TOPIC_MAP } from "../../src/teaching/domains/spark-topic-map.js";
import { generateSparkSegment } from "../../src/teaching/domains/spark.js";
import type { FairTestModel, FairTestState } from "../../src/teaching/domains/spark-fair-test.js";
import { sparkChoicePosition } from "../../src/teaching/domains/spark-copy.js";

function stateCopy(s: FairTestState): string[] {
  return [s.title, s.outcome, s.targetFactor, s.claimText, ...s.setups.flatMap(x => [x.name, ...Object.keys(x.factors), ...Object.values(x.factors)]), ...s.statements.map(x => x.text), ...s.evidence.map(x => x.text), ...s.criteria.map(x => x.name)];
}
describe("SPARK learner copy", () => {
  it("uses counterexamples for at least eighty percent of each kind's claim checks", () => {
    const counts = new Map<string, { total: number; fails: number }>();
    for (const row of SPARK_TOPIC_MAP) {
      const segment = generateSparkSegment(row, { segmentId: `dump:${row.skillId}`.slice(0, 80) });
      if (!segment) continue;
      const m = segment.model as unknown as FairTestModel;
      const count = counts.get(m.kind) ?? { total: 0, fails: 0 };
      count.total++; if (!m.misconception.claimHolds) count.fails++;
      else expect(m.misconception.reteach.map(b => b.caption).join(" ")).toMatch(/\b(?:only|limit|when|boundary|not always)\b/i);
      counts.set(m.kind, count);
      const copy = [...m.beats.map(b => b.caption), m.guided.right, m.misconception.fresh.right, ...m.guided.choices.flatMap(c => c.feedback ? [c.feedback] : [])];
      for (const line of copy) expect(line).not.toMatch(/\b(\w+)\s+in\s+\1\b|\b(\w+)\s+in\s+(?:\w+\s+){1,4}in\s+\2\b/i);
    }
    for (const [kind, count] of counts) expect(count.fails / count.total, kind).toBeGreaterThanOrEqual(0.8);
  });
  it("keeps internal notation out of copy, with short captions and example-specific feedback", () => {
    const positions = new Set<number>();
    for (const row of SPARK_TOPIC_MAP) {
      if (row.kind !== "fair_test") continue;
      const segmentId = `dump:${row.skillId}`.slice(0, 80);
      const segment = generateSparkSegment(row, { segmentId });
      if (!segment) continue;
      const m = segment.model as unknown as FairTestModel;
      const beats = [...m.beats, ...m.misconception.reteach];
      const tasks = [m.guided, m.misconception.fresh];
      const copy = [m.construct, m.misconception.prompt, m.misconception.feedbackYes, m.misconception.feedbackNo, ...stateCopy(m.misconception.state),
        ...beats.flatMap(b => [b.caption, b.why ?? "", ...stateCopy(b.state)]),
        ...tasks.flatMap(t => [t.prompt, t.right, ...t.hints, ...t.choices.flatMap(c => [c.label, c.feedback ?? ""]), ...stateCopy(t.state)]),
        ...(m.themes ?? []).flatMap(t => [t.label, ...Object.values(t.nouns)])];
      for (const line of copy) {
        expect(line.replace(/\bmL\b/g, ""), row.skillId).not.toMatch(/\b(?:S\d\d|aivo\.|ngss\.|u\.science|undefined|NaN)\b|[a-z]_[a-z]|[a-z][A-Z]/);
        expect(line, row.skillId).not.toMatch(/\b1 (?:trials|results|designs|swings)\b|\b(?:2|3) trial\b|\bplants has\b|\.\./);
        if (row.spec?.gradeBand === "prek2") expect(line, row.skillId).not.toMatch(/\b(?:mean|range|inference|factor|trial)s?\b/i);
        expect(line).not.toMatch(/Every factor changed|One result explains every future test|^Not yet\.|^Right\./);
      }
      const focusAsk = { observations: "which_is_observation", questions: "testable_question", variables: "which_changed", reproducibility: "verdict", models: "which_supports", evidence: "which_supports", causation: "is_fair", uncertainty: "verdict", criteria: "best_design" } as const;
      expect(m.guided.ask, row.skillId).toBe(focusAsk[m.focus]);
      expect(m.misconception.claimHolds).toBe(false);
      expect(m.misconception.feedbackYes).toContain(String(m.misconception.state.setups[0].trials[0]));
      expect(m.misconception.feedbackNo).toContain("disagreed");
      for (const task of tasks) {
        for (const [name, info] of Object.entries(task.state.factorInfo)) {
          expect(info.nounPhrase).toBe(name.toLowerCase());
          for (const line of [task.right, ...task.choices.flatMap(c => c.feedback ? [c.feedback] : [])]) {
            for (const prefix of ["role of ", "Changing ", "set ", "only ", "just ", "and "]) expect(line).not.toContain(prefix + name);
          }
        }
        expect(task.correct).toBe(sparkChoicePosition(segmentId, task.id));
        positions.add(task.correct);
        const feedback = task.choices.flatMap(c => c.feedback ? [c.feedback] : []);
        expect(new Set(feedback).size).toBe(feedback.length);
        const sentences = [...feedback, ...task.hints, task.right].flatMap(s => s.split(/(?<=[.!?])\s+/).map(v => v.trim().toLowerCase()).filter(Boolean));
        expect(new Set(sentences).size, row.skillId).toBe(sentences.length);
        if (task.ask === "which_changed") expect(task.choices.map(c => c.label)).toContain(task.state.outcome);
        if (task.ask === "which_is_observation") expect(task.choices.some(c => c.label.startsWith("Next time"))).toBe(true);
      }
      for (const b of beats) expect(b.caption.length, row.skillId).toBeLessThanOrEqual(280);
      for (const t of tasks) for (const [i, c] of t.choices.entries()) {
        if (i === t.correct) { expect(c.feedback).toBeUndefined(); continue; }
        expect(c.feedback).toBeTruthy();
        const words = stateCopy(t.state).join(" ").match(/[A-Za-z]{4,}|\d+/g) ?? [];
        expect(words.some(w => c.feedback!.includes(w)), `${row.skillId}: ${c.feedback}`).toBe(true);
      }
    }
    expect([...positions].sort()).toEqual([0, 1, 2]);
  });
});
