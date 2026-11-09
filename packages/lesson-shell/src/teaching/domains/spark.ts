export * from "./spark-registration.js";
import { registerSparkAttach } from "./spark-registration.js";
import type { Lesson } from "../../types.js";
import type { TeachingSegment } from "../../teaching-segment.js";
import { normalizeSparkAnswerToken, sparkScoredAnswerTokens } from "./spark-answers.js";
import { FAIR_TEST_FOCUSES, FAIR_TEST_SCENARIOS, generateFairTestModel, fairTestAnswer, type FairTestSpec } from "./spark-fair-test.js";
import { resolveSparkTopic, type SparkTopicRow } from "./spark-topic-map.js";
import { MEASUREMENT_FOCUSES, MEASUREMENT_FOCUS_SCENARIOS, generateMeasurementModel, type MeasurementSpec } from "./spark-measurement.js";

export function structuredSparkSpec(_lesson: Lesson): FairTestSpec | null {
  return null;
}

export function generateSparkSegment(rowOrSpec: SparkTopicRow | FairTestSpec | MeasurementSpec, options: { segmentId: string; avoid?: ReadonlySet<string> }): TeachingSegment | null {
  try {
    if ("status" in rowOrSpec && (rowOrSpec.status !== "mapped" || !["fair_test", "measurement_lab"].includes(rowOrSpec.kind ?? ""))) return null;
    const spec = "status" in rowOrSpec ? rowOrSpec.spec : rowOrSpec;
    if (spec && MEASUREMENT_FOCUSES.includes(spec.focus as MeasurementSpec["focus"])) {
      const measurement = spec as MeasurementSpec, candidates = MEASUREMENT_FOCUS_SCENARIOS[measurement.focus];
      if (!candidates.includes(measurement.scenario)) return null;
      const scenarios = [measurement.scenario, ...candidates.filter(id => id !== measurement.scenario)];
      const avoid = new Set([...(options.avoid ?? [])].map(normalizeSparkAnswerToken));
      for (const offset of [0, 3, 7]) for (const scenario of scenarios) for (const fresh of scenarios) {
        if (scenario === fresh) continue;
        try {
          const model = generateMeasurementModel(measurement, scenario, fresh, options.segmentId, offset);
          const answers = [model.guided, model.misconception.fresh].map(t => t.choices[t.correct]!.label);
          answers.push(model.beats.at(-1)!.state.derived.reading, ...model.beats.flatMap(b => b.state.derived.rows.map(r => String(r.mean))));
          if (answers.some(answer => avoid.has(normalizeSparkAnswerToken(answer)))) continue;
          return { version: "teaching-segment/v1", segmentId: options.segmentId, domain: "science", model } as unknown as TeachingSegment;
        } catch { continue; }
      }
      return null;
    }
    if (!spec || !FAIR_TEST_FOCUSES.includes(spec.focus as FairTestSpec["focus"]) || !FAIR_TEST_SCENARIOS.includes(spec.scenario as typeof FAIR_TEST_SCENARIOS[number])) return null;
    const normalize = normalizeSparkAnswerToken;
    const avoid = new Set([...(options.avoid ?? [])].map(normalize));
    const scenarios = [spec.scenario, ...FAIR_TEST_SCENARIOS.filter(s => s !== spec.scenario)].filter(s => spec.focus !== "criteria" || s.startsWith("shade-"));
    for (const offset of [0, 3, 7, 11]) for (const scenario of scenarios) for (const freshScenario of scenarios) {
      if (scenario === freshScenario) continue;
      let model;
      try { model = generateFairTestModel(spec as FairTestSpec, scenario, freshScenario, offset, options.segmentId); } catch { continue; }
      const tasks = [model.guided, model.misconception.fresh];
      const final = model.beats[model.beats.length - 1]!.state;
      const answers = [...tasks.map(t => t.choices[t.correct]!.label), fairTestAnswer(final, model.guided.ask), fairTestAnswer(final, "verdict"), ...model.beats.flatMap(b => b.state.derived.means.map(String))];
      if (answers.some(answer => avoid.has(normalize(answer)))) continue;
      return { version: "teaching-segment/v1", segmentId: options.segmentId, domain: "science", model } as unknown as TeachingSegment;
    }
    return null;
  } catch { return null; }
}

registerSparkAttach((lesson, ctx) => {
    if (ctx.tutorSlug !== "spark") return lesson;
    try {
      const index = lesson.steps.findIndex(s => s.stage === "learn" && s.kind === "teach" && !s.teaching && !s.id.includes("~reteach") && !/~a\d+(?:-|$)/.test(s.id));
      if (index < 0) return lesson;
      const topic = structuredSparkSpec(lesson) ?? resolveSparkTopic([...(ctx.graphSkillIds ?? []), ...(ctx.skillCode ? [ctx.skillCode] : [])]);
      if (!topic) return lesson;
      const step = lesson.steps[index]!;
      const segment = generateSparkSegment(topic, { segmentId: `${ctx.templateId}#${step.id}/auto`.slice(0, 80), avoid: sparkScoredAnswerTokens(lesson) });
      if (!segment) return lesson;
      const steps = lesson.steps.slice();
      steps[index] = { ...step, teaching: segment };
      return { ...lesson, steps };
    } catch { return lesson; }
});
