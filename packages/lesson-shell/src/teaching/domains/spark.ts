export * from "./spark-registration.js";
import { WAVE_SCENARIOS, generateWaveModel, type WaveSpec } from "./spark-waves.js";
import { CIRCUIT_SCENARIOS, generateCircuitModel, type CircuitSpec } from "./spark-circuits.js";
import { FORCE_SCENARIOS, generateForceModel, type ForceSpec } from "./spark-forces.js";
import { ENERGY_SCENARIOS, generateEnergyModel, type EnergySpec } from "./spark-energy.js";
import { sparkTeachingDomain as sparkRegistrationDomain } from "./spark-registration.js";
import type { TeachingDomainModule } from "./types.js";
import { sparkCopy } from "./spark-copy.js";
import type { SparkModel } from "./spark-schema.js";
import type { Lesson } from "../../types.js";
import type { TeachingSegment } from "../../teaching-segment.js";
import { normalizeSparkAnswerToken, sparkScoredAnswerTokens } from "./spark-answers.js";
import { FAIR_TEST_FOCUSES, FAIR_TEST_SCENARIOS, generateFairTestModel, fairTestAnswer, type FairTestSpec } from "./spark-fair-test.js";
import { resolveSparkTopic, type SparkTopicRow } from "./spark-topic-map.js";
import { MEASUREMENT_FOCUSES, MEASUREMENT_FOCUS_SCENARIOS, generateMeasurementModel, type MeasurementSpec } from "./spark-measurement.js";
import { MATTER_SCENARIOS, generateMatterModel, type MatterSpec } from "./spark-matter.js";
import { FIELD_KINDS, fieldKitFor, type FieldKindSpec } from "./spark-field.js";
import { REACTION_SCENARIOS, generateReactionModel, type ReactionSpec } from "./spark-reactions.js";

function contextualizeEarlierCopy(model: SparkModel<{ title: string }, string, string, string>, row?: SparkTopicRow): void {
  if (!row?.label || !row.spec || !["fair_test", "measurement_lab", ...FIELD_KINDS].includes(model.kind)) return;
  const copy = (text: string) => sparkCopy(text, row.spec!.gradeBand);
  model.construct = copy(row.label.replace(/[.!?]$/, "") + ".");
  for (const task of [model.guided, model.misconception.fresh]) task.hints = task.hints.map(h => copy(`For “${row.label}” in ${task.state.title.toLowerCase()}, ${h.charAt(0).toLowerCase()}${h.slice(1)}`));
  for (const beat of [...model.beats, ...model.misconception.reteach]) if (beat.why) beat.why = copy(`${row.label}: ${beat.why}`);
}
export function structuredSparkSpec(_lesson: Lesson): FairTestSpec | null {
  return null;
}

export function generateSparkSegment(rowOrSpec: SparkTopicRow | FieldKindSpec | FairTestSpec | MeasurementSpec | MatterSpec | ReactionSpec | ForceSpec | EnergySpec | WaveSpec | CircuitSpec, options: { segmentId: string; avoid?: ReadonlySet<string> }): TeachingSegment | null {
  try {
    if ("status" in rowOrSpec && (rowOrSpec.status !== "mapped" || !["fair_test", "measurement_lab", "particle_matter", "reaction_ledger", "force_motion", "energy_bar", "wave_lab", "circuit_bench", ...FIELD_KINDS].includes(rowOrSpec.kind ?? ""))) return null;
    const fieldKind = "status" in rowOrSpec || "kind" in rowOrSpec ? rowOrSpec.kind : null;
    const kit = fieldKind ? fieldKitFor(fieldKind) : null;
    if (kit) {
      const fieldSpec = "status" in rowOrSpec ? rowOrSpec.spec : rowOrSpec;
      if (!fieldSpec) return null;
      const model = kit.segmentModel({ focus: fieldSpec.focus, scenario: fieldSpec.scenario, gradeBand: fieldSpec.gradeBand }, options.segmentId, options.avoid);
      if (!model) return null;
      contextualizeEarlierCopy(model, "status" in rowOrSpec ? rowOrSpec : undefined);
      return { version: "teaching-segment/v1", segmentId: options.segmentId, domain: "science", model } as unknown as TeachingSegment;
    }
    const spec = "status" in rowOrSpec ? rowOrSpec.spec : rowOrSpec;
    const wave = spec && Object.hasOwn(WAVE_SCENARIOS, spec.focus) && WAVE_SCENARIOS[(spec as WaveSpec).focus].includes(spec.scenario) && (!("status" in rowOrSpec) || rowOrSpec.kind === "wave_lab");
    const circuit = spec && Object.hasOwn(CIRCUIT_SCENARIOS, spec.focus) && CIRCUIT_SCENARIOS[(spec as CircuitSpec).focus].includes(spec.scenario) && (!("status" in rowOrSpec) || rowOrSpec.kind === "circuit_bench");
    if (spec && (wave || circuit)) {
      const candidates = wave ? WAVE_SCENARIOS[(spec as WaveSpec).focus] : CIRCUIT_SCENARIOS[(spec as CircuitSpec).focus];
      const scenarios = [spec.scenario, ...candidates.filter(s => s !== spec.scenario)];
      const avoid = new Set([...(options.avoid ?? [])].map(normalizeSparkAnswerToken));
      for (const scenario of scenarios) for (const fresh of spec.gradeBand === "68" || spec.gradeBand === "912" ? [...candidates].reverse() : candidates) {
        if (scenario === fresh) continue;
        try {
          const model = wave ? generateWaveModel(spec as WaveSpec, scenario, fresh, options.segmentId) : generateCircuitModel(spec as CircuitSpec, scenario, fresh, options.segmentId);
          const answers = [model.guided, model.misconception.fresh].map(t => t.choices[t.correct]!.label);
          answers.push(...[...model.beats, ...model.misconception.reteach].flatMap(b => b.state.derived.display.results.map(r => r.value)));
          if (answers.some(a => avoid.has(normalizeSparkAnswerToken(a)))) continue;
          return { version: "teaching-segment/v1", segmentId: options.segmentId, domain: "science", model } as unknown as TeachingSegment;
        } catch { continue; }
      }
      return null;
    }
    const force = spec && Object.hasOwn(FORCE_SCENARIOS, spec.focus) && FORCE_SCENARIOS[(spec as ForceSpec).focus].includes(spec.scenario) && (!("status" in rowOrSpec) || rowOrSpec.kind === "force_motion");
    const energy = spec && Object.hasOwn(ENERGY_SCENARIOS, spec.focus) && ENERGY_SCENARIOS[(spec as EnergySpec).focus].includes(spec.scenario) && (!("status" in rowOrSpec) || rowOrSpec.kind === "energy_bar");
    if (spec && (force || energy)) {
      const candidates = force ? FORCE_SCENARIOS[(spec as ForceSpec).focus] : ENERGY_SCENARIOS[(spec as EnergySpec).focus];
      const scenarios = [spec.scenario, ...candidates.filter(s => s !== spec.scenario)];
      const avoid = new Set([...(options.avoid ?? [])].map(normalizeSparkAnswerToken));
      for (const offset of [0, 3, 7]) for (const scenario of scenarios) for (const fresh of [...candidates.slice(candidates.indexOf(scenario) + 1), ...candidates.slice(0, candidates.indexOf(scenario) + 1)]) {
        if (scenario === fresh) continue;
        try {
          const model = force ? generateForceModel(spec as ForceSpec, scenario, fresh, options.segmentId, offset) : generateEnergyModel(spec as EnergySpec, scenario, fresh, options.segmentId, offset);
          const answers = [model.guided, model.misconception.fresh].map(t => t.choices[t.correct]!.label);
          answers.push(...model.beats.flatMap(b => b.state.derived.display.results.map(r => r.value)));
          if (answers.some(a => avoid.has(normalizeSparkAnswerToken(a)))) continue;
          contextualizeEarlierCopy(model, "status" in rowOrSpec ? rowOrSpec : undefined);
          return { version: "teaching-segment/v1", segmentId: options.segmentId, domain: "science", model } as unknown as TeachingSegment;
        } catch { continue; }
      }
      return null;
    }
    const matter = spec && Object.hasOwn(MATTER_SCENARIOS, spec.focus) && MATTER_SCENARIOS[(spec as MatterSpec).focus].includes(spec.scenario) && (!("status" in rowOrSpec) || rowOrSpec.kind === "particle_matter");
    const reaction = spec && Object.hasOwn(REACTION_SCENARIOS, spec.focus) && REACTION_SCENARIOS[(spec as ReactionSpec).focus].includes(spec.scenario) && (!("status" in rowOrSpec) || rowOrSpec.kind === "reaction_ledger");
    if (spec && (matter || reaction)) {
      const candidates = matter ? MATTER_SCENARIOS[(spec as MatterSpec).focus] : REACTION_SCENARIOS[(spec as ReactionSpec).focus];
      if (!candidates.includes(spec.scenario)) return null;
      const scenarios = [spec.scenario, ...candidates.filter(s => s !== spec.scenario)];
      const avoid = new Set([...(options.avoid ?? [])].map(normalizeSparkAnswerToken));
      for (const offset of [0, 3, 7]) for (const scenario of scenarios) for (const fresh of scenarios) {
        if (scenario === fresh) continue;
        try {
          const model = matter ? generateMatterModel(spec as MatterSpec, scenario, fresh, options.segmentId, offset) : generateReactionModel(spec as ReactionSpec, scenario, fresh, options.segmentId, offset);
          const answers = [model.guided, model.misconception.fresh].map(t => t.choices[t.correct]!.label);
          answers.push(...model.beats.flatMap(b => b.state.derived.display.results.map(r => r.value)));
          if (answers.some(a => avoid.has(normalizeSparkAnswerToken(a)))) continue;
          contextualizeEarlierCopy(model, "status" in rowOrSpec ? rowOrSpec : undefined);
          return { version: "teaching-segment/v1", segmentId: options.segmentId, domain: "science", model } as unknown as TeachingSegment;
        } catch { continue; }
      }
      return null;
    }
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
          contextualizeEarlierCopy(model, "status" in rowOrSpec ? rowOrSpec : undefined);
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
      contextualizeEarlierCopy(model, "status" in rowOrSpec ? rowOrSpec : undefined);
      return { version: "teaching-segment/v1", segmentId: options.segmentId, domain: "science", model } as unknown as TeachingSegment;
    }
    return null;
  } catch { return null; }
}

const attachSparkTeachingSegments: NonNullable<TeachingDomainModule["attach"]> = (lesson, ctx) => {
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
};
/**
 * Side-effect-free (entry-points audit): the domain carries its generator
 * directly instead of registering it at import time, so tree-shaking can
 * never drop the registration and importing this module runs nothing.
 */
export const sparkTeachingDomain: TeachingDomainModule = { ...sparkRegistrationDomain, attach: attachSparkTeachingSegments, resolveTopic: (ids) => resolveSparkTopic(ids) ?? null };
