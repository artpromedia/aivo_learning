import { describe, expect, it } from "vitest";
import { SPARK_TOPIC_MAP } from "../../src/teaching/domains/spark-topic-map.js";
import { generateSparkSegment } from "../../src/teaching/domains/spark.js";
import type { MatterModel } from "../../src/teaching/domains/spark-matter.js";
import type { ReactionModel } from "../../src/teaching/domains/spark-reactions.js";
import { sparkChoicePosition } from "../../src/teaching/domains/spark-copy.js";

describe("SPARK matter and reaction copy", () => {
  it("keeps scripts specific, age-appropriate and free of repeated task sentences", () => {
    const positions = new Map<string, Set<number>>();
    for (const row of SPARK_TOPIC_MAP.filter(r => r.kind === "particle_matter" || r.kind === "reaction_ledger")) {
      const segmentId = `dump:${row.skillId}`.slice(0, 80);
      const segment = generateSparkSegment(row, { segmentId });
      expect(segment, row.skillId).not.toBeNull();
      const m = segment!.model as unknown as MatterModel | ReactionModel;
      const tasks = [m.guided, m.misconception.fresh], beats = [...m.beats, ...m.misconception.reteach];
      const copy = [m.construct, m.misconception.prompt, m.misconception.feedbackYes, m.misconception.feedbackNo, ...beats.flatMap(b => [b.caption, b.why ?? "", ...[...b.state.derived.display.givens, ...b.state.derived.display.results].flatMap(r => [r.label, r.value])]), ...tasks.flatMap(t => [t.prompt, t.right, ...t.hints, ...t.choices.flatMap(c => [c.label, c.feedback ?? ""])])];
      for (const line of copy) {
        expect(line, row.skillId).not.toMatch(/\b(?:S\d\d|aivo\.|ngss\.|undefined|NaN|null)\b|[a-z]_[a-z]/);
        if (row.spec?.gradeBand === "prek2") expect(line, row.skillId).not.toMatch(/\b(?:particle|atom|mean|range|inference|factor|trial)s?\b/i);
      }
      for (const task of tasks) {
        expect(task.correct).toBe(sparkChoicePosition(segmentId, task.id));
        const set = positions.get(m.kind) ?? new Set<number>(); set.add(task.correct); positions.set(m.kind, set);
        const feedback = task.choices.flatMap(c => c.feedback ? [c.feedback] : []);
        const sentences = [...feedback, ...task.hints, task.right].flatMap(s => s.split(/(?<=[.!?])\s+/).map(s => s.trim().toLowerCase()).filter(Boolean));
        expect(new Set(sentences).size, row.skillId).toBe(sentences.length);
        const display = task.state.derived.display;
        const nouns = [...[...display.givens, ...display.results].flatMap(r => `${r.label} ${r.value}`.split(/\W+/)), ...display.ledger.flatMap(r => [r.label, String(r.before), String(r.after)]), ...task.state.title.split(/\W+/)].filter(w => /^\d/.test(w) || w.length >= 4);
        for (const f of feedback) expect(nouns.some(noun => f.toLowerCase().includes(noun.toLowerCase())), `${row.skillId}: ${f}`).toBe(true);
      }
      for (const beat of beats) expect(beat.caption.length).toBeLessThanOrEqual(280);
    }
    for (const indices of positions.values()) expect([...indices].sort()).toEqual([0, 1, 2]);
  });
});
