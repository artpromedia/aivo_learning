import { describe, expect, it } from "vitest";
import { FIELD_KINDS, fieldKitFor, type FieldModel } from "../../src/teaching/domains/spark-field.js";
import { generateSparkSegment } from "../../src/teaching/domains/spark.js";
import { SPARK_TOPIC_MAP } from "../../src/teaching/domains/spark-topic-map.js";
import { teachingSegmentSchema } from "../../src/teaching-segment.js";
import type { SparkGradeBand } from "../../src/teaching/domains/spark-schema.js";

const BANDS: SparkGradeBand[] = ["prek2", "35", "68", "912"];
const kits = FIELD_KINDS.map(kind => fieldKitFor(kind)!);

describe("SPARK life and Earth/space engines (S09–S14)", () => {
  it("gives every focus at least three engine-checked scenarios", () => {
    for (const kit of kits) for (const [focus, def] of Object.entries(kit.focuses)) {
      expect(Object.keys(def.scenarios).length, `${kit.kind}/${focus}`).toBeGreaterThanOrEqual(3);
      for (const [scenario, sc] of Object.entries(def.scenarios)) for (const gradeBand of sc.bands ?? BANDS) {
        const state = kit.scenarioState({ focus, scenario, gradeBand }, scenario);
        expect(kit.stateSchema.safeParse(state).success, `${focus}/${scenario}`).toBe(true);
        expect(state.derived).toEqual(kit.derive(state));
        expect(state.title, scenario).not.toMatch(/\d\s*$/);
      }
    }
  });
  it("generates every focus deterministically with false counterexample claims and engine answers", () => {
    for (const kit of kits) for (const [focus, def] of Object.entries(kit.focuses)) for (const [scenario, sc] of Object.entries(def.scenarios)) for (const gradeBand of sc.bands ?? BANDS) {
      const spec = { focus, scenario, gradeBand }, id = `field:${kit.kind}:${scenario}:${gradeBand}`;
      const model = kit.segmentModel(spec, id);
      if (!model) { expect(Object.values(def.scenarios).filter(x => !x.bands || x.bands.includes(gradeBand)).length, `${focus}/${scenario}/${gradeBand}`).toBeLessThan(2); continue; }
      expect(kit.segmentModel(spec, id)).toEqual(model);
      expect(kit.modelSchema.safeParse(model).success).toBe(true);
      expect(model.misconception.claimHolds).toBe(false);
      for (const task of [model.guided, model.misconception.fresh]) {
        expect(task.choices[task.correct]!.label).toBe(kit.answer(task.state, task.ask));
        expect(new Set(task.choices.map(c => c.label)).size).toBe(3);
        expect(task.choices.filter(c => c.feedback).length).toBe(2);
      }
      expect(JSON.stringify(model)).not.toMatch(/undefined|NaN|"(?:score|mastery)"/);
    }
  });
  it("rejects tampered facts, inputs, claims and answers", () => {
    for (const kit of kits) for (const focus of Object.keys(kit.focuses)) {
      const def = kit.focuses[focus]!, [scenario, sc] = Object.entries(def.scenarios)[0]!, gradeBand = sc.bands?.[0] ?? "68";
      const model = kit.segmentModel({ focus, scenario, gradeBand }, `tamper:${focus}`)!;
      expect(model, focus).not.toBeNull();
      const derived = structuredClone(model); derived.guided.state.derived.answer = "Tampered"; expect(kit.modelSchema.safeParse(derived).success, focus).toBe(false);
      const inputs = structuredClone(model); inputs.guided.state.inputs = { tampered: true }; expect(kit.modelSchema.safeParse(inputs).success, focus).toBe(false);
      const claim = structuredClone(model); claim.misconception.claim.type = Object.values(kit.focuses).find(d => d.claim !== def.claim)!.claim; expect(kit.modelSchema.safeParse(claim).success, focus).toBe(false);
      const answer = structuredClone(model); answer.guided.correct = (answer.guided.correct + 1) % 3; expect(kit.modelSchema.safeParse(answer).success, focus).toBe(false);
    }
  });
  it("hides computed results and secret diagram cells only in task states", () => {
    const life = fieldKitFor("life_process")!.segmentModel({ focus: "body_systems", scenario: "light-signal-from-eye-to-brain", gradeBand: "35" }, "secret")!;
    expect(life.guided.state.derived.display.nodes.find(n => n.secret)?.label).toBe(life.guided.choices[life.guided.correct]!.label);
    const cross = fieldKitFor("inheritance_lab")!.segmentModel({ focus: "punnett", scenario: "two-heterozygous-model-pea-parents", gradeBand: "912" }, "grid")!;
    expect(cross.beats[0]!.state.derived.display.grid).toEqual({ rowLabels: ["A", "a"], colLabels: ["A", "a"], cells: [["AA", "Aa"], ["Aa", "aa"]], secret: true });
  });
  it("regenerates around scored answers and declines when every answer collides", () => {
    const spec = { kind: "sky_model" as const, focus: "orbit", scenario: "two-circular-orbits-around-the-sun", gradeBand: "912" as const };
    const first = generateSparkSegment(spec, { segmentId: "avoid" })!.model as unknown as FieldModel;
    const fresh = first.misconception.fresh.choices[first.misconception.fresh.correct]!.label;
    const next = generateSparkSegment(spec, { segmentId: "avoid", avoid: new Set([fresh]) })!.model as unknown as FieldModel;
    for (const t of [next.guided, next.misconception.fresh]) expect(t.choices[t.correct]!.label).not.toBe(fresh);
    expect(generateSparkSegment(spec, { segmentId: "blocked", avoid: new Set(["8 years", "27 years", "64 years"]) })).toBeNull();
    expect(generateSparkSegment({ ...spec, scenario: "not-real" }, { segmentId: "bad" })).toBeNull();
  });
  it("teaches every mapped S09–S14 row with its catalogue label", () => {
    const rows = SPARK_TOPIC_MAP.filter(r => (FIELD_KINDS as readonly string[]).includes(r.kind ?? ""));
    expect(rows).toHaveLength(122);
    for (const row of rows) {
      const segment = generateSparkSegment(row, { segmentId: `label:${row.skillId}`.slice(0, 80) });
      expect(segment, row.skillId).not.toBeNull();
      expect(teachingSegmentSchema.safeParse(segment).success, row.skillId).toBe(true);
      expect((segment!.model as unknown as FieldModel).construct, row.skillId).toContain(row.label!.replace(/[.!?]$/, ""));
    }
  });
});
