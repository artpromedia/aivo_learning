export * from "./muse-registration.js";
import { museTeachingDomain as museRegistrationDomain } from "./muse-registration.js";
import type { TeachingDomainModule } from "./types.js";
import { generateCompositionModel, COMPOSITION_FOCUSES, COMPOSITION_SCENARIOS } from "./muse-composition.js";
import { generateColorModel, COLOR_FOCUSES, COLOR_SCENARIOS } from "./muse-color.js";
import { generateDrawingModel, DRAWING_FOCUSES } from "./muse-drawing.js";
import { generatePaintModel, PAINT_FOCUSES } from "./muse-painting.js";
import { generateCollageModel, COLLAGE_FOCUSES } from "./muse-collage.js";
import { generatePrintModel, PRINT_FOCUSES } from "./muse-print.js";
import { generateFormModel, FORM_FOCUSES } from "./muse-form.js";
import { generateCraftModel, CRAFT_FOCUSES } from "./muse-craft.js";
import { generateFrameModel, FRAME_FOCUSES } from "./muse-frame.js";
import { generateLayoutModel, LAYOUT_FOCUSES } from "./muse-layout.js";
import { generatePlanModel, PLAN_FOCUSES } from "./muse-plan.js";
import { generateContextModel, CONTEXT_FOCUSES } from "./muse-context.js";
import { generateCritiqueModel, CRITIQUE_FOCUSES } from "./muse-critique.js";
import { generatePortfolioModel, PORTFOLIO_FOCUSES } from "./muse-portfolio.js";
import { MUSE_SCENES } from "./muse-scenes.js";
import { resolveMuseTopic, type MuseTopicRow } from "./muse-topic-map.js";
import { normalizeMuseAnswerToken, museScoredAnswerTokens } from "./muse-copy.js";
import type { MuseSpec, MuseKind } from "./muse-schema.js";
import type { Lesson } from "../../types.js";
import type { TeachingSegment } from "../../teaching-segment.js";

export interface MuseBoundSpec extends MuseSpec { kind: MuseKind }
export function structuredMuseSpec(lesson: Lesson): MuseBoundSpec | null {
  for (const step of lesson.steps) {
    const value = (step as unknown as { museSpec?: MuseBoundSpec }).museSpec;
    if (value && ["composition_canvas", "color_lab", "drawing_stages", "paint_layers", "collage_board", "print_matrix", "form_builder", "weave_loom", "frame_sequence", "layout_hierarchy", "plan_model", "artwork_context", "critique_board", "portfolio_curation"].includes(value.kind) && ["prek2", "35", "68", "912"].includes(value.gradeBand)) return value;
  }
  return null;
}
export function generateMuseSegment(row: MuseTopicRow | MuseBoundSpec, options: { segmentId: string; avoid?: ReadonlySet<string> }): TeachingSegment | null {
  if ("status" in row && row.status !== "mapped") return null;
  const spec = "status" in row ? row.spec : row;
  if (!["composition_canvas", "color_lab", "drawing_stages", "paint_layers", "collage_board", "print_matrix", "form_builder", "weave_loom", "frame_sequence", "layout_hierarchy", "plan_model", "artwork_context", "critique_board", "portfolio_curation"].includes(row.kind)) return null;
  const focuses: readonly string[] = row.kind === "composition_canvas" ? COMPOSITION_FOCUSES : row.kind === "color_lab" ? COLOR_FOCUSES : row.kind === "drawing_stages" ? DRAWING_FOCUSES : row.kind === "paint_layers" ? PAINT_FOCUSES : row.kind === "collage_board" ? COLLAGE_FOCUSES : row.kind === "print_matrix" ? PRINT_FOCUSES : row.kind === "form_builder" ? FORM_FOCUSES : row.kind === "weave_loom" ? CRAFT_FOCUSES : row.kind === "frame_sequence" ? FRAME_FOCUSES : row.kind === "layout_hierarchy" ? LAYOUT_FOCUSES : row.kind === "plan_model" ? PLAN_FOCUSES : row.kind === "artwork_context" ? CONTEXT_FOCUSES : row.kind === "critique_board" ? CRITIQUE_FOCUSES : PORTFOLIO_FOCUSES;
  const scenarios: readonly string[] = row.kind === "composition_canvas" ? COMPOSITION_SCENARIOS : row.kind === "color_lab" ? COLOR_SCENARIOS : MUSE_SCENES;
  if (!focuses.includes(spec.focus) || !scenarios.includes(spec.scenario)) return null;
  const avoid = new Set([...(options.avoid ?? [])].map(normalizeMuseAnswerToken));
  for (const scenario of [spec.scenario, ...scenarios.filter(s => s !== spec.scenario)]) for (const variant of [0, 1, 2]) {
    try {
      const generate = row.kind === "composition_canvas" ? generateCompositionModel : row.kind === "color_lab" ? generateColorModel : row.kind === "drawing_stages" ? generateDrawingModel : row.kind === "paint_layers" ? generatePaintModel : row.kind === "collage_board" ? generateCollageModel : row.kind === "print_matrix" ? generatePrintModel : row.kind === "form_builder" ? generateFormModel : row.kind === "weave_loom" ? generateCraftModel : row.kind === "frame_sequence" ? generateFrameModel : row.kind === "layout_hierarchy" ? generateLayoutModel : row.kind === "plan_model" ? generatePlanModel : row.kind === "artwork_context" ? generateContextModel : row.kind === "critique_board" ? generateCritiqueModel : generatePortfolioModel;
      const model = generate({ ...spec, scenario }, options.segmentId, variant);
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
  const index = lesson.steps.findIndex(s => s.stage === "learn" && s.kind === "teach" && !s.teaching && !("teachingModel" in s) && !s.id.includes("~reteach") && !/~a\d+(?:-|$)/.test(s.id));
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
export const museTeachingDomain: TeachingDomainModule = { ...museRegistrationDomain, attach: attachMuseTeachingSegments, resolveTopic: (ids) => resolveMuseTopic(ids) ?? null };
