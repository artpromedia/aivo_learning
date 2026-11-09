export * from "./pixel-registration.js";
import type { Lesson } from "../../types.js";
import type { TeachingSegment } from "../../teaching-segment.js";
import { pixelTeachingDomain as pixelRegistrationDomain } from "./pixel-registration.js";
import type { TeachingDomainModule } from "./types.js";
import { PIXEL_KINDS, type PixelKind } from "./pixel-schema.js";
import { resolvePixelTopic, type PixelSpec, type PixelTopicRow } from "./pixel-topic-map.js";

export const PENDING_KINDS: readonly PixelKind[] = PIXEL_KINDS;

export function generatePixelSegment(
  rowOrSpec: PixelTopicRow | PixelSpec,
  _options: { segmentId: string; avoid?: ReadonlySet<string> },
): TeachingSegment | null {
  if ("status" in rowOrSpec && rowOrSpec.status !== "mapped") return null;
  const spec = "status" in rowOrSpec ? rowOrSpec.spec : rowOrSpec;
  if (PENDING_KINDS.includes(spec.kind)) return null;
  return null;
}

export function structuredPixelSpec(_lesson: Lesson): PixelSpec | null {
  return null;
}

const attachPixelTeachingSegments: NonNullable<TeachingDomainModule["attach"]> = (lesson, context) => {
  if (context.tutorSlug !== "pixel") return lesson;
  const topic = structuredPixelSpec(lesson) ?? resolvePixelTopic([
    ...(context.graphSkillIds ?? []), ...(context.skillCode ? [context.skillCode] : []),
  ]);
  if (!topic) return lesson;
  const index = lesson.steps.findIndex(step => step.stage === "learn" && step.kind === "teach" && !step.teaching && !step.id.includes("~reteach") && !/~a\d+(?:-|$)/.test(step.id));
  if (index < 0) return lesson;
  const step = lesson.steps[index]!;
  const segment = generatePixelSegment(topic, { segmentId: `${context.templateId}#${step.id}/auto`.slice(0, 80) });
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
export const pixelTeachingDomain: TeachingDomainModule = { ...pixelRegistrationDomain, attach: attachPixelTeachingSegments };
