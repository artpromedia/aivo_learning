import { expect, it } from "vitest";
import { SPARK_TOPIC_MAP } from "../../src/teaching/domains/spark-topic-map.js";
import { generateSparkSegment } from "../../src/teaching/domains/spark.js";
import type { ForceModel } from "../../src/teaching/domains/spark-forces.js";
import type { EnergyModel } from "../../src/teaching/domains/spark-energy.js";
import type { WaveModel } from "../../src/teaching/domains/spark-waves.js";
import type { CircuitModel } from "../../src/teaching/domains/spark-circuits.js";

it("uses sentence subjects, natural captions and age-appropriate physics copy", () => {
  for (const row of SPARK_TOPIC_MAP.filter(r => ["force_motion", "energy_bar", "wave_lab", "circuit_bench"].includes(r.kind))) {
    const segment = generateSparkSegment(row, { segmentId: `dump:${row.skillId}`.slice(0, 80) }); expect(segment, row.skillId).not.toBeNull();
    const m = segment!.model as unknown as ForceModel | EnergyModel | WaveModel | CircuitModel;
    const beats = [...m.beats, ...m.misconception.reteach], tasks = [m.guided, m.misconception.fresh], states = [...beats.map(b => b.state), ...tasks.map(t => t.state)];
    const copy = [m.construct, m.misconception.prompt, m.misconception.feedbackYes, m.misconception.feedbackNo, ...beats.flatMap(b => [b.caption, b.why ?? ""]), ...tasks.flatMap(t => [t.prompt, t.right, ...t.hints, ...t.choices.flatMap(c => [c.label, c.feedback ?? ""])]), ...states.flatMap(s => [...s.derived.display.givens, ...s.derived.display.results].flatMap(r => [r.label, r.value]))];
    for (const text of copy) {
      expect(text, `${row.skillId}: ${text}`).not.toMatch(/\(\s*-?\d+(?:\.\d+)?\s*,|\/\s*\(/);
      for (const s of states) {
        expect(s.subject, row.skillId).toBeTruthy();
        expect(text, `${row.skillId}: ${text}`).not.toContain(s.title.toLowerCase());
      }
      if (row.spec?.gradeBand === "35") expect(text, `${row.skillId}: ${text}`).not.toMatch(/m\/s²|\bmomentum\b|½|speed²|[½²×÷].{0,40}\bJ\b|\bJ\b.{0,40}[½²×÷]/i);
    }
    for (const b of m.misconception.reteach) {
      expect(b.why, row.skillId).toBeTruthy();
      expect(b.why, row.skillId).not.toMatch(/:\s*the separate|[.!?]\s+[A-Z]/);
    }
  }
});
