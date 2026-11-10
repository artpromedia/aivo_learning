import { describe, expect, it } from "vitest";
import { SPARK_TOPIC_MAP } from "../../src/teaching/domains/spark-topic-map.js";
import { generateSparkSegment } from "../../src/teaching/domains/spark.js";
import type { SparkModel } from "../../src/teaching/domains/spark-schema.js";
import { generateMatterModel, MATTER_SCENARIOS } from "../../src/teaching/domains/spark-matter.js";

describe("SPARK teaching copy across the dump", () => {
  it("limits hint, construct and why reuse to three topic rows", () => {
    const uses = new Map<string, Set<string>>(), positions = new Map<string, Set<number>>();
    for (const row of SPARK_TOPIC_MAP) {
      const segment = generateSparkSegment(row, { segmentId: `dump:${row.skillId}`.slice(0, 80) }); if (!segment) continue;
      const m = segment.model as unknown as SparkModel<{ title: string; gradeBand: string }>;
      const strings = [m.construct, ...m.guided.hints, ...m.misconception.fresh.hints, ...[...m.beats, ...m.misconception.reteach].flatMap(b => b.why ? [b.why] : [])];
      for (const s of strings) {
        expect(s).not.toMatch(/Use the labeled values, not the apparent size|Look at the given quantities|Use the given evidence\. Explain what stays|Compare the labeled quantities/);
        const rows = uses.get(s) ?? new Set(); rows.add(row.skillId); uses.set(s, rows);
      }
      const p = positions.get(m.kind) ?? new Set<number>(); p.add(m.guided.correct); p.add(m.misconception.fresh.correct); positions.set(m.kind, p);
      expect(m.misconception.claimHolds, row.skillId).toBe(false);
      if (row.spec?.gradeBand === "prek2") expect(strings.join(" ")).not.toMatch(/\b(?:mean|range|inference|factor|trial|particle|kinetic|efficiency)\b/i);
    }
    for (const [copy, rows] of uses) expect(rows.size, `${copy}\n${[...rows].join(", ")}`).toBeLessThanOrEqual(3);
    for (const [kind, p] of positions) expect([...p].sort(), kind).toEqual([0, 1, 2]);
  });
  it("describes the actual liquid rather than an imaginary solid ethanol distractor", () => {
    const spec = { focus: "particle_model" as const, scenario: MATTER_SCENARIOS.particle_model[1]!, gradeBand: "68" as const };
    const t = generateMatterModel(spec, spec.scenario, MATTER_SCENARIOS.particle_model[0]!, "feedback-check").guided, s = t.state;
    expect(s.derived.phase).toBe("liquid");
    const feedback = t.choices.find(c => c.label === "Particles stop moving completely")!.feedback!;
    expect(feedback).toContain("20 °C"); expect(feedback).toContain("moving past one another"); expect(feedback).not.toContain("Even solid ethanol");
  });
});
