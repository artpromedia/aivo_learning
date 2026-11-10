export * from "./muse-registration.js";
import { museTeachingDomain as museRegistrationDomain } from "./muse-registration.js";
import type { TeachingDomainModule } from "./types.js";
import { generateCompositionModel, COMPOSITION_FOCUSES, COMPOSITION_SCENARIOS } from "./muse-composition.js";
import { generateColorModel, COLOR_FOCUSES, COLOR_SCENARIOS } from "./muse-color.js";
import { resolveMuseTopic, type MuseTopicRow } from "./muse-topic-map.js";
import { normalizeMuseAnswerToken, museScoredAnswerTokens } from "./muse-copy.js";
import type { MuseSpec, MuseKind } from "./muse-schema.js";
import type { Lesson } from "../../types.js";
import type { TeachingSegment } from "../../teaching-segment.js";

export interface MuseBoundSpec extends MuseSpec { kind: MuseKind }
export function structuredMuseSpec(lesson: Lesson): MuseBoundSpec | null {
  for (const step of lesson.steps) {
    const value = (step as unknown as { museSpec?: MuseBoundSpec }).museSpec;
    if (value && ["composition_canvas", "color_lab"].includes(value.kind) && ["prek2", "35", "68", "912"].includes(value.gradeBand)) return value;
  }
  return null;
}
export function generateMuseSegment(row: MuseTopicRow | MuseBoundSpec, options: { segmentId: string; avoid?: ReadonlySet<string> }): TeachingSegment | null {
  if ("status" in row && row.status !== "mapped") return null;
  const spec = "status" in row ? row.spec : row;
  if (!["composition_canvas", "color_lab"].includes(row.kind)) return null;
  const focuses: readonly string[] = row.kind === "composition_canvas" ? COMPOSITION_FOCUSES : COLOR_FOCUSES;
  const scenarios: readonly string[] = row.kind === "composition_canvas" ? COMPOSITION_SCENARIOS : COLOR_SCENARIOS;
  if (!focuses.includes(spec.focus) || !scenarios.includes(spec.scenario)) return null;
  const avoid = new Set([...(options.avoid ?? [])].map(normalizeMuseAnswerToken));
  for (const scenario of [spec.scenario, ...scenarios.filter(s => s !== spec.scenario)]) for (const variant of [0, 1, 2]) {
    try {
      const model = row.kind === "composition_canvas" ? generateCompositionModel({ ...spec, scenario }, options.segmentId, variant) : generateColorModel({ ...spec, scenario }, options.segmentId, variant);
      const answers = [model.guided, model.misconception.fresh].map(t => t.choices[t.correct]!.label);
      const collect = (value: unknown): void => {
        if (typeof value === "string" || typeof value === "number") answers.push(String(value));
        else if (Array.isArray(value)) value.forEach(collect);
        else if (value && typeof value === "object") Object.values(value).forEach(collect);
      };
      [...model.beats, ...model.misconception.reteach].forEach(b => collect(b.state.derived));
      if (answers.some(a => avoid.has(normalizeMuseAnswerToken(a)))) continue;
      return { version: "teaching-segment/v1", segmentId: options.segmentId, domain: "art", model } as unknown as TeachingSegment;
    } catch { continue; }
  }
  return null;
}
const attachMuseTeachingSegments: NonNullable<TeachingDomainModule["attach"]> = (lesson, ctx) => {
  if (ctx.tutorSlug !== "muse") return lesson;
  const index = lesson.steps.findIndex(s => s.stage === "learn" && s.kind === "teach" && !s.teaching && !s.id.includes("~reteach") && !/~a\d+(?:-|$)/.test(s.id));
  if (index < 0) return lesson;
  const topic = structuredMuseSpec(lesson) ?? resolveMuseTopic([...(ctx.graphSkillIds ?? []), ...(ctx.skillCode ? [ctx.skillCode] : [])]);
  if (!topic) return lesson;
  const step = lesson.steps[index]!;
  const teaching = generateMuseSegment(topic, { segmentId: `${ctx.templateId}#${step.id}/auto`.slice(0, 80), avoid: museScoredAnswerTokens(lesson) });
  if (!teaching) return lesson;
  const steps = lesson.steps.slice(); steps[index] = { ...step, teaching };
  return { ...lesson, steps };
};
/**
 * Side-effect-free (entry-points audit): the domain carries its generator
 * directly instead of registering it at import time, so tree-shaking can
 * never drop the registration and importing this module runs nothing.
 */
export const museTeachingDomain: TeachingDomainModule = { ...museRegistrationDomain, attach: attachMuseTeachingSegments };
