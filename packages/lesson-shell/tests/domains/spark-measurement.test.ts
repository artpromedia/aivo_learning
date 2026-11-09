import { describe, expect, it } from "vitest";
import { generateSparkSegment } from "../../src/teaching/domains/spark.js";
import { MEASUREMENT_ASKS, MEASUREMENT_CLAIMS, MEASUREMENT_FOCUSES, MEASUREMENT_FOCUS_SCENARIOS, MEASUREMENT_FOCUS_ASK, deriveMeasurement, measurementAnswer, measurementClaim, measurementModelSchema, measurementScenario, measurementStateSchema, generateMeasurementModel, type MeasurementModel, type MeasurementSpec } from "../../src/teaching/domains/spark-measurement.js";
import { normalizeSparkAnswerToken, sparkScoredAnswerTokens } from "../../src/teaching/domains/spark-answers.js";
import { sparkChoicePosition } from "../../src/teaching/domains/spark-copy.js";
import { SPARK_TOPIC_MAP } from "../../src/teaching/domains/spark-topic-map.js";
const spec = { focus: "read_cylinder", scenario: "water-volume-in-a-cylinder", gradeBand: "68" } as const;
const make = () => generateSparkSegment(spec, { segmentId: "measurement" })!.model as unknown as MeasurementModel;
describe("SPARK measurement laboratory", () => {
  it("derives tick precision, signed readings, ruler starts, conversion ratios and robust table statistics", () => {
    const cylinder = measurementScenario(spec, spec.scenario);
    expect(cylinder.derived).toMatchObject({ minorStep: 2, reading: "26 mL", tickReading: "2 mL", pointer: 26 / 60 });
    const ruler = measurementScenario({ ...spec, focus: "read_ruler" }, "ribbon-at-8-cm");
    expect(ruler.derived.reading).toBe("8 cm");
    const thermometer = measurementScenario({ ...spec, focus: "read_thermometer" }, "thermometer-0");
    expect(thermometer.derived.reading).toBe("-4 °C");
    const scale = measurementScenario({ ...spec, focus: "read_balance" }, "one-shifted-balance-reading");
    expect(scale.derived.reading).toBe("12.5 g");
    const quarter = structuredClone(ruler);
    quarter.instrument = { ...quarter.instrument, min: 0, max: 2, majorStep: 1, minorPerMajor: 4, start: 0, value: 1.25 };
    expect(deriveMeasurement(quarter).reading).toBe("1.25 cm");
    const table = measurementScenario({ ...spec, focus: "outlier" }, "one-shifted-balance-reading");
    expect(table.derived.rows[0]).toMatchObject({ median: 10.5, mad: 0.5, outliers: [3], mean: 15.25, range: 20 });
    table.datasets[0]!.values = [0, null, 2];
    expect(deriveMeasurement(table).rows[0]).toMatchObject({ count: 2, mean: 1, range: 2, outliers: [] });
    for (const [scenario, answer] of [["metric-conversion-0", "25 mm"], ["metric-conversion-1", "750 mL"], ["metric-conversion-2", "1.5 kg"]]) {
      expect(measurementAnswer(measurementScenario({ ...spec, focus: "convert" }, scenario!), "convert")).toBe(answer);
    }
    const tiny = measurementScenario({ ...spec, focus: "convert" }, "metric-conversion-0");
    tiny.conversion.value = 1e-10;
    expect(deriveMeasurement(tiny).converted).toBe(1e-9);
    table.datasets[0]!.values = [0, 1, 2, 3, 4];
    expect(deriveMeasurement(table).rows[0]!.outliers).toEqual([]);
    expect(measurementClaim(cylinder, { type: "tick_is_one_unit" })).toBe(false);
    expect(measurementClaim(ruler, { type: "tick_is_one_unit" })).toBe(true);
    expect(measurementClaim(ruler, { type: "more_digits_more_accurate" })).toBe(false);
    expect(measurementClaim(table, { type: "outlier_keep_silently" })).toBe(false);
    expect(sparkScoredAnswerTokens({ steps: [] } as never).size).toBe(0);
  });
  it("rejects forged derived fields, off-tick/out-of-scale readings, invalid units, missing-only rows and leaked answers", () => {
    for (const mutate of [
      (m: MeasurementModel) => { m.guided.state.derived.reading = "99 mL"; },
      (m: MeasurementModel) => { m.guided.correct = (m.guided.correct + 1) % 3; },
      (m: MeasurementModel) => { m.guided.choices[m.guided.correct]!.feedback = "Leaked feedback"; },
      (m: MeasurementModel) => { m.misconception.claimHolds = !m.misconception.claimHolds; },
      (m: MeasurementModel) => { m.guided.state.instrument.value = 27; },
      (m: MeasurementModel) => { m.guided.state.instrument.max = 20; },
      (m: MeasurementModel) => { m.guided.state.instrument.unit = "g"; },
      (m: MeasurementModel) => { m.guided.state.datasets[0]!.values = [null]; },
      (m: MeasurementModel) => { m.misconception.fresh = structuredClone(m.guided); },
    ]) { const model = structuredClone(make()); mutate(model); expect(measurementModelSchema.safeParse(model).success).toBe(false); }
    const converted = measurementScenario({ ...spec, focus: "convert" }, "metric-conversion-0");
    converted.conversion.to = "g";
    converted.derived = deriveMeasurement(converted);
    expect(measurementStateSchema.safeParse(converted).success).toBe(false);
    const empty = measurementScenario(spec, spec.scenario);
    empty.datasets = [];
    expect(measurementStateSchema.safeParse(empty).success).toBe(false);
  });
  it("has three valid distinct scenarios for every focus and checks every ask and claim against the engine", () => {
    const positions = new Set<number>();
    for (const focus of MEASUREMENT_FOCUSES) {
      const scenarios = MEASUREMENT_FOCUS_SCENARIOS[focus];
      expect(new Set(scenarios).size, focus).toBeGreaterThanOrEqual(3);
      for (const scenario of scenarios) {
        let generated: MeasurementModel | undefined;
        for (const fresh of scenarios) {
          if (fresh === scenario) continue;
          try { generated = generateMeasurementModel({ ...spec, focus }, scenario, fresh, `dump:${focus}:${scenario}`); break; } catch { /* pairs may share a correct answer */ }
        }
        expect(generated, `${focus}:${scenario}`).toBeDefined();
        const m = generated!;
        expect(m.guided.ask).toBe(MEASUREMENT_FOCUS_ASK[focus]);
        for (const task of [m.guided, m.misconception.fresh]) {
          expect(task.state.derived).toEqual(deriveMeasurement(task.state));
          expect(task.choices[task.correct]!.label).toBe(measurementAnswer(task.state, task.ask));
          expect(task.correct).toBe(sparkChoicePosition(`dump:${focus}:${scenario}`, task.id));
          positions.add(task.correct);
          const feedback = task.choices.flatMap(c => c.feedback ? [c.feedback] : []);
          const sentences = [...feedback, ...task.hints, task.right].flatMap(s => s.split(/(?<=[.!?])\s+/).map(v => v.trim().toLowerCase()).filter(Boolean));
          expect(new Set(sentences).size, `${focus}:${scenario}`).toBe(sentences.length);
          if (task.state.gradeBand === "prek2") expect([...feedback, ...task.hints, task.right, task.prompt].join(" ")).not.toMatch(/\b(?:mean|range|inference|factor|trial)s?\b/i);
        }
        for (const ask of MEASUREMENT_ASKS) expect(measurementAnswer(m.guided.state, ask)).toBe(measurementAnswer(m.guided.state, ask));
        for (const type of MEASUREMENT_CLAIMS) expect(typeof measurementClaim(m.guided.state, { type })).toBe("boolean");
      }
    }
    expect([...positions].sort()).toEqual([0, 1, 2]);
  });
  it("is deterministic, avoids scored/final answers, fails closed and stays unscored", () => {
    expect(make()).toEqual(make());
    const avoided = new Set([make().guided.choices[make().guided.correct]!.label]);
    const segment = generateSparkSegment(spec, { segmentId: "avoid-measurement", avoid: avoided });
    expect(segment).not.toBeNull();
    const model = segment!.model as unknown as MeasurementModel;
    for (const task of [model.guided, model.misconception.fresh]) expect([...avoided].map(normalizeSparkAnswerToken)).not.toContain(normalizeSparkAnswerToken(task.choices[task.correct]!.label));
    expect(generateSparkSegment({ ...spec, scenario: "missing" }, { segmentId: "missing" })).toBeNull();
    expect(generateSparkSegment(spec, { segmentId: "exhausted", avoid: new Set(["26 mL", "34 mL", "42 mL"]) })).toBeNull();
    expect(JSON.stringify(model)).not.toMatch(/"(?:score|mastery|onClick|html|script)"/i);
    expect(measurementModelSchema.safeParse({ ...model, score: 1 }).success).toBe(false);
  });
  it("keeps catalogue scripts age-appropriate and free of internal notation or repeated feedback", () => {
    const positions = new Set<number>();
    for (const row of SPARK_TOPIC_MAP.filter(row => row.kind === "measurement_lab")) {
      const segmentId = `dump:${row.skillId}`.slice(0, 80);
      const segment = generateSparkSegment(row, { segmentId });
      expect(segment, row.skillId).not.toBeNull();
      const model = segment!.model as unknown as MeasurementModel;
      const tasks = [model.guided, model.misconception.fresh];
      const beats = [...model.beats, ...model.misconception.reteach];
      const copy = [model.construct, model.misconception.prompt, model.misconception.feedbackYes, model.misconception.feedbackNo,
        ...beats.flatMap(b => [b.caption, b.why ?? "", b.state.title, b.state.quantity, ...b.state.datasets.map(d => d.name)]),
        ...tasks.flatMap(t => [t.prompt, t.right, ...t.hints, ...t.choices.flatMap(c => [c.label, c.feedback ?? ""])])];
      for (const line of copy) {
        expect(line.replace(/\bmL\b/g, ""), row.skillId).not.toMatch(/\b(?:S\d\d|aivo\.|ngss\.|undefined|NaN)\b|[a-z]_[a-z]|[a-z][A-Z]/);
        if (row.spec?.gradeBand === "prek2") expect(line, row.skillId).not.toMatch(/\b(?:mean|range|inference|factor|trial)s?\b/i);
      }
      for (const task of tasks) {
        positions.add(task.correct);
        const sentences = [...task.choices.flatMap(c => c.feedback ? [c.feedback] : []), ...task.hints, task.right].flatMap(s => s.split(/(?<=[.!?])\s+/).map(s => s.trim().toLowerCase()).filter(Boolean));
        expect(new Set(sentences).size, row.skillId).toBe(sentences.length);
      }
      for (const beat of beats) expect(beat.caption.length).toBeLessThanOrEqual(280);
    }
    expect([...positions].sort()).toEqual([0, 1, 2]);
  });
});
