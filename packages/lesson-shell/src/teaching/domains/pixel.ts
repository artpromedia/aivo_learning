import { generateDeviceBenchModel } from "./pixel-device-generator.js";
import { generateChangeReviewModel } from "./pixel-change-generator.js";
import { generateModelEvalModel } from "./pixel-eval-generator.js";
export * from "./pixel-registration.js";
import type { Lesson } from "../../types.js";
import type { TeachingSegment } from "../../teaching-segment.js";
import { pixelTeachingDomain as pixelRegistrationDomain } from "./pixel-registration.js";
import type { TeachingDomainModule } from "./types.js";
import { PIXEL_KINDS, type PixelKind } from "./pixel-schema.js";
import { resolvePixelTopic, type PixelSpec, type PixelTopicRow } from "./pixel-topic-map.js";
import { generateCommandGridModel, normalizePixelAnswer } from "./pixel-grid-generator.js";
import { generateBlockEventsModel } from "./pixel-event-generator.js";
import { generateTextTraceModel } from "./pixel-trace-generator.js";
import { generateDebugTestModel } from "./pixel-debug-generator.js";
import { generateDataStructureModel } from "./pixel-structure-generator.js";
import { generateUiEventFlowModel } from "./pixel-ui-generator.js";
import { generateAccessControlModel } from "./pixel-access-generator.js";
import { generateNetworkPathModel } from "./pixel-network-generator.js";
import { generateDataQueryModel } from "./pixel-query-generator.js";
import { generateModuleContractModel } from "./pixel-module-generator.js";
import { generateAlgorithmTraceModel } from "./pixel-algorithm-generator.js";

export const PENDING_KINDS: readonly PixelKind[] = PIXEL_KINDS.filter(kind => kind !== "command_grid" && kind !== "block_events" && kind !== "text_trace" && kind !== "debug_test" && kind !== "data_structure" && kind !== "algorithm_trace" && kind !== "module_contract" && kind !== "ui_event_flow" && kind !== "data_query" && kind !== "network_path" && kind !== "access_control" && kind !== "model_eval" && kind !== "change_review" && kind !== "device_bench");

export function generatePixelSegment(
  rowOrSpec: PixelTopicRow | PixelSpec,
  options: { segmentId: string; avoid?: ReadonlySet<string> },
): TeachingSegment | null {
  if ("status" in rowOrSpec && rowOrSpec.status !== "mapped") return null;
  const spec = "status" in rowOrSpec ? rowOrSpec.spec : rowOrSpec;
  if (PENDING_KINDS.includes(spec.kind)) return null;
  const model = spec.kind === "device_bench" ? generateDeviceBenchModel(spec, options.segmentId, options.avoid) : spec.kind === "change_review" ? generateChangeReviewModel(spec, options.segmentId, options.avoid) : spec.kind === "model_eval" ? generateModelEvalModel(spec, options.segmentId, options.avoid) : spec.kind === "access_control" ? generateAccessControlModel(spec, options.segmentId, options.avoid) : spec.kind === "network_path" ? generateNetworkPathModel(spec, options.segmentId, options.avoid) : spec.kind === "data_query" ? generateDataQueryModel(spec, options.segmentId, options.avoid) : spec.kind === "ui_event_flow" ? generateUiEventFlowModel(spec, options.segmentId, options.avoid) : spec.kind === "module_contract" ? generateModuleContractModel(spec, options.segmentId, options.avoid) : spec.kind === "algorithm_trace" ? generateAlgorithmTraceModel(spec, options.segmentId, options.avoid) : spec.kind === "data_structure" ? generateDataStructureModel(spec, options.segmentId, options.avoid) : spec.kind === "debug_test" ? generateDebugTestModel(spec, options.segmentId, options.avoid) : spec.kind === "text_trace" ? generateTextTraceModel(spec, options.segmentId, options.avoid) : spec.kind === "block_events" ? generateBlockEventsModel(spec, options.segmentId, options.avoid) : generateCommandGridModel(spec, options.segmentId, options.avoid);
  return model ? { version: "teaching-segment/v1", segmentId: options.segmentId, domain: "coding", model } as unknown as TeachingSegment : null;
}

export function structuredPixelSpec(_lesson: Lesson): PixelSpec | null {
  return null;
}

export function pixelScoredAnswers(lesson: Lesson): ReadonlySet<string> {
  const answers = new Set<string>();
  const collect = (value: unknown): void => {
    if (typeof value === "string" || typeof value === "number") answers.add(normalizePixelAnswer(value));
    else if (Array.isArray(value)) value.forEach(collect);
    else if (value && typeof value === "object") Object.values(value).forEach(collect);
  };
  const named = (value: unknown): void => {
    if (Array.isArray(value)) value.forEach(named);
    else if (value && typeof value === "object") for (const [key, child] of Object.entries(value)) {
      if (/^(target|expected|correct)$/i.test(key)) collect(child);
      else named(child);
    }
  };
  for (const step of lesson.steps) {
    if (step.stage === "learn" || step.kind === "teach" || /reteach/i.test(step.id)) continue;
    for (const choice of step.choices ?? []) if (choice.correct) collect(choice.t);
    if (step.scene?.answer) named(step.scene.answer);
  }
  return answers;
}

const attachPixelTeachingSegments: NonNullable<TeachingDomainModule["attach"]> = (lesson, context) => {
  if (context.tutorSlug !== "pixel") return lesson;
  const topic = structuredPixelSpec(lesson) ?? resolvePixelTopic([
    ...(context.graphSkillIds ?? []), ...(context.skillCode ? [context.skillCode] : []),
  ]);
  if (!topic) return lesson;
  const index = lesson.steps.findIndex(step => step.stage === "learn" && step.kind === "teach" && !step.teaching && !("teachingModel" in step) && !step.id.includes("~reteach") && !/~a\d+(?:-|$)/.test(step.id));
  if (index < 0) return lesson;
  const step = lesson.steps[index]!;
  const segment = generatePixelSegment(topic, { segmentId: `${context.templateId}#${step.id}/auto`.slice(0, 80), avoid: pixelScoredAnswers(lesson) });
  if (!segment) return lesson;
  const steps = lesson.steps.slice();
  steps[index] = { ...step, teaching: segment };
  return { ...lesson, steps };
};
/**
 * Side-effect-free (entry-points audit): the domain carries its generator
 * directly instead of registering it at import time, so tree-shaking can
 * never drop the registration and importing this module runs nothing.
 */
export const pixelTeachingDomain: TeachingDomainModule = { ...pixelRegistrationDomain, attach: attachPixelTeachingSegments, resolveTopic: (ids) => resolvePixelTopic(ids) ?? null };
