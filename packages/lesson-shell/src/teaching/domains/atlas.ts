import type { TeachingDomainModule } from "./types.js";
import { atlasModelSchemas } from "./atlas-schemas.js";
import { atlasSpecFromModel, generateAtlasTeachingSegment } from "./atlas-generators.js";
import { resolveAtlasTopic } from "./atlas-topic-map.js";
import type { Lesson } from "../../types.js";
import type { TeachingAttachContext } from "./types.js";
import type { TeachingSegment } from "../../teaching-segment.js";

export * from "./atlas-engines.js";
export * from "./atlas-schemas.js";
export * from "./atlas-generators.js";
export * from "./atlas-topic-map.js";
export * from "./atlas-examples.js";
export * from "./atlas-reasoning.js";
export * from "./atlas-scenarios.js";
export * from "./atlas-lessons.js";
export * from "./atlas-misconceptions.js";
export * from "./atlas-place-sort.js";
export * from "./atlas-place-sort-examples.js";
export * from "./atlas-place-sort-misconceptions.js";
export * from "./atlas-positioning.js";
export * from "./atlas-public-geography.js";
export * from "./atlas-flow-analysis.js";
export * from "./atlas-input-labels.js";
export * from "./atlas-global-patterns.js";

export function atlasScoredAnswerTokens(lesson: Lesson): ReadonlySet<string> {
  const tokens = new Set<string>();
  const collect = (value: unknown): void => {
    if (Array.isArray(value)) value.forEach(collect);
    else if (value && typeof value === "object") Object.values(value).forEach(collect);
    else if (typeof value === "string" || typeof value === "number") {
      const text = String(value).normalize("NFKC").replace(/[−–]/g, "-").toLowerCase();
      tokens.add(text.replace(/,/g, "").replace(/\s+/g, "").replace(/[.!?;:]+$/g, ""));
      const numbers = [...text.matchAll(/-?\d+(?:\.\d+)?(?:\/\d+)?/g)];
      if (numbers.length <= 1) {
        // One quantity ("12 square units"): the number is the answer.
        for (const match of numbers) tokens.add(match[0]);
      } else {
        // Several counted things ("7 continents and 5 oceans"): each count
        // is an answer WITH what it counts. The bare digits are not: the
        // guard matches substrings of the serialized model, so "7" and "5"
        // matched a grid column, a cell key or a population of 70 and
        // refused every data model for this lesson.
        for (const match of text.matchAll(/(-?\d+(?:\.\d+)?(?:\/\d+)?)\s*([\p{L}]+)/gu)) tokens.add(`${match[1]}${match[2]}`);
      }
    }
  };
  for (const step of lesson.steps) {
    if (step.stage === "learn" || step.kind === "teach" || /reteach/i.test(step.id)) continue;
    for (const choice of step.choices ?? []) if (choice.correct) collect(choice.t);
    if (step.scene?.answer) collect(step.scene.answer);
  }
  return tokens;
}

export function attachAtlasTeachingSegments(lesson: Lesson, ctx: TeachingAttachContext): Lesson {
  if (ctx.tutorSlug !== "atlas") return lesson;
  const index = lesson.steps.findIndex(s => s.stage === "learn" && s.kind === "teach" && !s.teaching && !s.id.includes("~reteach") && !/~a\d+(?:-|$)/.test(s.id));
  if (index < 0) return lesson;
  try {
    const step = lesson.steps[index]!;
    const structured = (step as unknown as { scene?: unknown; visual?: unknown });
    const spec = atlasSpecFromModel(structured.scene) ?? atlasSpecFromModel(structured.visual) ?? resolveAtlasTopic([...(ctx.graphSkillIds ?? []), ...(ctx.skillCode ? [ctx.skillCode] : [])])?.spec;
    if (!spec) return lesson;
    const segment = generateAtlasTeachingSegment(spec, { segmentId: `${ctx.templateId}#${step.id}/auto`.slice(0, 80), avoid: atlasScoredAnswerTokens(lesson) });
    if (!segment) return lesson;
    const steps = lesson.steps.slice();
    steps[index] = { ...step, teaching: segment as unknown as TeachingSegment };
    return { ...lesson, steps };
  } catch { return lesson; }
}

export const atlasTeachingDomain: TeachingDomainModule = {
  tutor: "atlas",
  resolveTopic: (ids) => resolveAtlasTopic(ids) ?? null,
  modelSchemas: atlasModelSchemas,
  attach: attachAtlasTeachingSegments,
};
