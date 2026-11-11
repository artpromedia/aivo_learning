import type { TeachingDomainModule } from "./types.js";
import type { TeachingSegment } from "../../teaching-segment.js";
import { LINGUA_MODEL_SCHEMAS, linguaTeachingSegmentSchema } from "./lingua-model.js";
import { generateLinguaTeachingSegment } from "./lingua-generator.js";
import { resolveLinguaTopic } from "./lingua-topic-map.js";

export * from "./lingua-engine.js";
export * from "./lingua-model.js";
export * from "./lingua-specs.js";
export * from "./lingua-generator.js";
export * from "./lingua-topic-map.js";
export * from "./lingua-reading-engine.js";
export * from "./lingua-speech-engine.js";
export * from "./lingua-entry-engine.js";
export * from "./lingua-form-engine.js";
export * from "./lingua-lexical-engine.js";
export * from "./lingua-script-engine.js";
export * from "./lingua-composer-engine.js";

export const linguaTeachingDomain: TeachingDomainModule = {
  tutor: "lingua",
  resolveTopic: (ids) => resolveLinguaTopic(ids) ?? null,
  modelSchemas: LINGUA_MODEL_SCHEMAS,
  attach(lesson, ctx) {
    if (ctx.tutorSlug !== "lingua") return lesson;
    const index = lesson.steps.findIndex(step => step.stage === "learn" && step.kind === "teach" && !step.id.includes("~reteach") && !/~a\d+(?:-|$)/.test(step.id));
    if (index < 0) return lesson;
    const step = lesson.steps[index]!;
    if (step.teaching || step.teachingModel || step.scene) return lesson;
    try {
      const row = resolveLinguaTopic([...(ctx.graphSkillIds ?? []), ...(ctx.skillCode ? [ctx.skillCode] : [])]);
      if (row?.binding !== "mapped" || !row.spec) return lesson;
      const avoid: string[] = [];
      const collect = (value: unknown): void => {
        if (typeof value === "string" || typeof value === "number") avoid.push(String(value));
        else if (Array.isArray(value)) value.forEach(collect);
        else if (value && typeof value === "object") Object.values(value).forEach(collect);
      };
      for (const other of lesson.steps) {
        if (other.stage === "learn" || other.kind === "teach") continue;
        for (const choice of other.choices ?? []) if (choice.correct) collect(choice.t);
        if (other.scene?.answer) collect(other.scene.answer);
      }
      const segment = generateLinguaTeachingSegment(row.spec.kind, row.spec, { segmentId: `${ctx.templateId}#${step.id}/lingua`.slice(0, 80), avoid });
      if (!segment || !linguaTeachingSegmentSchema.safeParse(segment).success) return lesson;
      const steps = lesson.steps.slice();
      steps[index] = { ...step, teaching: segment as unknown as TeachingSegment };
      return { ...lesson, steps };
    } catch { return lesson; }
  },
};

export * from "./lingua-mediation-engine.js";
