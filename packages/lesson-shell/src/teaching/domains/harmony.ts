import type { TeachingDomainModule } from "./types.js";
import type { TeachingSegment } from "../../teaching-segment.js";
import { HARMONY_MODEL_SCHEMAS, harmonyTeachingSegmentSchema } from "./harmony-model.js";
import { generateHarmonyTeachingSegment } from "./harmony-generator.js";
import { resolveHarmonyTopic } from "./harmony-topic-map.js";

export * from "./harmony-engine.js";
export * from "./harmony-model.js";
export * from "./harmony-generator.js";
export * from "./harmony-topic-map.js";
export * from "./harmony-feeling-specs.js";
export * from "./harmony-development-engine.js";
export * from "./harmony-development-state.js";
export * from "./harmony-development-generator.js";
export * from "./harmony-support-specs.js";
export * from "./harmony-strength-specs.js";
export * from "./harmony-goal-specs.js";
export * from "./harmony-interaction-engine.js";
export * from "./harmony-interaction-state.js";
export * from "./harmony-interaction-generator.js";
export * from "./harmony-interaction-specs.js";
export * from "./harmony-choice-engine.js";
export * from "./harmony-choice-state.js";
export * from "./harmony-choice-generator.js";
export * from "./harmony-choice-specs.js";
export * from "./harmony-copy.js";

export const harmonyTeachingDomain: TeachingDomainModule = {
  tutor: "harmony",
  resolveTopic: (ids) => resolveHarmonyTopic(ids) ?? null,
  modelSchemas: HARMONY_MODEL_SCHEMAS,
  attach(lesson, ctx) {
    if (ctx.tutorSlug !== "harmony") return lesson;
    if (lesson.steps.some(s => s.teaching)) return lesson;
    const index = lesson.steps.findIndex(s => s.stage === "learn" && s.kind === "teach" && !s.teaching && !("teachingModel" in s) && !s.id.includes("~reteach") && !/~a\d+(?:-|$)/.test(s.id));
    if (index < 0) return lesson;
    try {
      const row = resolveHarmonyTopic([...(ctx.graphSkillIds ?? []), ...(ctx.skillCode ? [ctx.skillCode] : [])]);
      if (row?.binding !== "mapped" || !row.spec) return lesson;
      const avoid: string[] = [];
      const collect = (value: unknown): void => {
        if (typeof value === "string" || typeof value === "number") avoid.push(String(value));
        else if (Array.isArray(value)) value.forEach(collect);
        else if (value && typeof value === "object") Object.values(value).forEach(collect);
      };
      for (const step of lesson.steps) {
        if (step.stage === "learn" || step.kind === "teach") continue;
        for (const choice of step.choices ?? []) if (choice.correct) collect(choice.t);
        if (step.scene?.answer) collect(step.scene.answer);
      }
      const step = lesson.steps[index]!;
      const segment = generateHarmonyTeachingSegment(row.kind, row.spec, { segmentId: `${ctx.templateId}#${step.id}/harmony`.slice(0, 80), avoid });
      if (!segment || !harmonyTeachingSegmentSchema.safeParse(segment).success) return lesson;
      const steps = lesson.steps.slice();
      steps[index] = { ...step, teaching: segment as unknown as TeachingSegment };
      return { ...lesson, steps };
    } catch { return lesson; }
  },
};
