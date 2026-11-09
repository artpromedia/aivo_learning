import type { TeachingDomainModule } from "./types.js";
import { SAGE_MODEL_SCHEMAS } from "./sage-schema.js";
import { generateSageSegment } from "./sage-generators.js";
import { resolveSageTopic } from "./sage-topic-map.js";

export const sageTeachingDomain: TeachingDomainModule = {
  tutor: "sage",
  modelSchemas: SAGE_MODEL_SCHEMAS,
  attach(lesson, ctx) {
    if (ctx.tutorSlug !== "sage") return lesson;
    const index = lesson.steps.findIndex((step) => step.stage === "learn" && step.kind === "teach" && !step.teaching && !step.id.includes("~reteach") && !/~a\d+(?:-|$)/.test(step.id));
    if (index < 0) return lesson;
    try {
      if (lesson.steps.some((step) => step.visual?.type === "passage")) return lesson;
      const topic = resolveSageTopic([...(ctx.graphSkillIds ?? []), ...(ctx.skillCode ? [ctx.skillCode] : [])]);
      if (!topic) return lesson;
      const avoid: string[] = [];
      for (const step of lesson.steps) {
        if (step.stage === "learn" || step.kind === "teach" || /reteach/i.test(step.id)) continue;
        for (const choice of step.choices ?? []) if (choice.correct) avoid.push(choice.t);
        if (step.scene?.answer) {
          const collect = (value: unknown): void => {
            if (typeof value === "string" || typeof value === "number") avoid.push(String(value));
            else if (Array.isArray(value)) value.forEach(collect);
            else if (value && typeof value === "object") Object.values(value).forEach(collect);
          };
          collect(step.scene.answer);
        }
      }
      const step = lesson.steps[index]!;
      const teaching = generateSageSegment(topic.spec, { segmentId: `${ctx.templateId}#${step.id}/auto`.slice(0, 80), avoid });
      if (!teaching) return lesson;
      const steps = lesson.steps.slice();
      steps[index] = { ...step, teaching };
      return { ...lesson, steps };
    } catch { return lesson; }
  },
};
