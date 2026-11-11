import type { TeachingDomainModule } from "./types.js";
import type { TeachingSegment } from "../../teaching-segment.js";
import { ECHO_MODEL_SCHEMAS, echoTeachingSegmentSchema } from "./echo-model.js";
import { generateEchoTeachingSegment } from "./echo-generator.js";
import { resolveEchoTopic } from "./echo-topic-map.js";

export * from "./echo-engine.js";
export * from "./echo-model.js";
export * from "./echo-generator.js";
export * from "./echo-topic-map.js";
export * from "./echo-language-engine.js";
export * from "./echo-language-state.js";
export * from "./echo-language-specs.js";
export * from "./echo-discourse-engine.js";
export * from "./echo-discourse-state.js";
export * from "./echo-conversation-specs.js";
export * from "./echo-story-specs.js";
export * from "./echo-awareness-engine.js";
export * from "./echo-awareness-state.js";
export * from "./echo-sound-specs.js";
export * from "./echo-contour-specs.js";
export * from "./echo-composer-specs.js";

export const echoTeachingDomain: TeachingDomainModule = {
  tutor: "echo",
  resolveTopic: (ids) => resolveEchoTopic(ids) ?? null,
  modelSchemas: ECHO_MODEL_SCHEMAS,
  attach(lesson, ctx) {
    if (ctx.tutorSlug !== "echo") return lesson;
    const index = lesson.steps.findIndex(s => s.stage === "learn" && s.kind === "teach" && !s.teaching && !s.id.includes("~reteach") && !/~a\d+(?:-|$)/.test(s.id));
    if (index < 0) return lesson;
    try {
      const row = resolveEchoTopic([...(ctx.graphSkillIds ?? []), ...(ctx.skillCode ? [ctx.skillCode] : [])]);
      if (row?.binding !== "mapped" || !row.kind || !row.spec) return lesson;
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
      const segment = generateEchoTeachingSegment(row.kind, row.spec, { segmentId: `${ctx.templateId}#${step.id}/echo`.slice(0, 80), avoid });
      if (!segment || !echoTeachingSegmentSchema.safeParse(segment).success) return lesson;
      const steps = lesson.steps.slice();
      steps[index] = { ...step, teaching: segment as unknown as TeachingSegment };
      return { ...lesson, steps };
    } catch {
      return lesson;
    }
  },
};
