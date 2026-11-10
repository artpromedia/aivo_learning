import type { TeachingDomainModule } from "./types.js";
import { movementModelSchema, generateMovementModel, MOVEMENT_FOCUSES, MOVEMENT_SCENARIOS } from "./vigor-movement.js";
import { labelModelSchema, generateLabelModel, LABEL_FOCUSES, LABEL_SCENARIOS } from "./vigor-label.js";
import { decisionModelSchema, generateDecisionModel, DECISION_FOCUSES, DECISION_SCENARIOS } from "./vigor-decision.js";
import { resolveVigorTopic, type VigorTopicRow } from "./vigor-topic-map.js";
import { normalizeVigorAnswerToken, vigorScoredAnswerTokens } from "./vigor-copy.js";
import { VIGOR_KINDS, type VigorSpec, type VigorKind } from "./vigor-schema.js";
import type { Lesson } from "../../types.js";
import type { TeachingSegment } from "../../teaching-segment.js";

export interface VigorBoundSpec extends VigorSpec { kind: VigorKind }
export function structuredVigorSpec(lesson: Lesson): VigorBoundSpec | null {
  for (const step of lesson.steps) {
    const value = (step as unknown as { vigorSpec?: VigorBoundSpec }).vigorSpec;
    if (value && VIGOR_KINDS.includes(value.kind) && ["prek2", "35", "68", "912"].includes(value.gradeBand)) return value;
  }
  return null;
}
export function generateVigorSegment(row: VigorTopicRow | VigorBoundSpec, options: { segmentId: string; avoid?: ReadonlySet<string> }): TeachingSegment | null {
  if ("status" in row && row.status !== "mapped") return null;
  const spec = "status" in row ? row.spec : row;
  if (!["movement_pathway", "label_compare", "decision_scene"].includes(row.kind)) return null;
  const focuses: readonly string[] = row.kind === "movement_pathway" ? MOVEMENT_FOCUSES : row.kind === "label_compare" ? LABEL_FOCUSES : DECISION_FOCUSES;
  const scenarios: readonly string[] = row.kind === "movement_pathway" ? MOVEMENT_SCENARIOS : row.kind === "label_compare" ? LABEL_SCENARIOS : DECISION_SCENARIOS;
  if (!focuses.includes(spec.focus) || !scenarios.includes(spec.scenario)) return null;
  const avoid = new Set([...(options.avoid ?? [])].map(normalizeVigorAnswerToken));
  for (const scenario of row.kind === "decision_scene" ? [spec.scenario] : [spec.scenario, ...scenarios.filter(s => s !== spec.scenario)]) for (const variant of [0, 1, 2]) {
    try {
      const model = row.kind === "movement_pathway" ? generateMovementModel({ ...spec, scenario }, options.segmentId, variant) : row.kind === "label_compare" ? generateLabelModel({ ...spec, scenario }, options.segmentId, variant) : generateDecisionModel({ ...spec, scenario }, options.segmentId, variant);
      if ("family" in row) model.family = row.family;
      const schema = row.kind === "movement_pathway" ? movementModelSchema : row.kind === "label_compare" ? labelModelSchema : decisionModelSchema;
      if (!schema.safeParse(model).success) continue;
      const answers = [model.guided, model.misconception.fresh].map(t => t.choices[t.correct]!.label);
      const collect = (value: unknown): void => {
        if (typeof value === "string" || typeof value === "number") answers.push(String(value));
        else if (Array.isArray(value)) value.forEach(collect);
        else if (value && typeof value === "object") Object.values(value).forEach(collect);
      };
      [...model.beats, ...model.misconception.reteach].forEach(b => collect(b.state));
      if (answers.some(a => avoid.has(normalizeVigorAnswerToken(a)))) continue;
      return { version: "teaching-segment/v1", segmentId: options.segmentId, domain: "pe_health", model } as unknown as TeachingSegment;
    } catch { continue; }
  }
  return null;
}
const attachVigorTeachingSegments: NonNullable<TeachingDomainModule["attach"]> = (lesson, ctx) => {
  if (ctx.tutorSlug !== "vigor") return lesson;
  const index = lesson.steps.findIndex(s => s.stage === "learn" && s.kind === "teach" && !s.teaching && !s.id.includes("~reteach") && !/~a\d+(?:-|$)/.test(s.id));
  if (index < 0) return lesson;
  const explicit = lesson.steps.some(s => (s as unknown as { vigorSpec?: unknown }).vigorSpec !== undefined);
  const topic = structuredVigorSpec(lesson) ?? (explicit ? null : resolveVigorTopic([...(ctx.graphSkillIds ?? []), ...(ctx.skillCode ? [ctx.skillCode] : [])]));
  if (!topic) return lesson;
  const step = lesson.steps[index]!;
  const teaching = generateVigorSegment(topic, { segmentId: `${ctx.templateId}#${step.id}/auto`.slice(0, 80), avoid: vigorScoredAnswerTokens(lesson) });
  if (!teaching) return lesson;
  const steps = lesson.steps.slice(); steps[index] = { ...step, teaching };
  return { ...lesson, steps };
};
export const vigorTeachingDomain: TeachingDomainModule = { tutor: "vigor", modelSchemas: [movementModelSchema, labelModelSchema, decisionModelSchema], attach: attachVigorTeachingSegments };
