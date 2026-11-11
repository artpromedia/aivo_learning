import type { TeachingDomainModule } from "./types.js";
import type { Lesson } from "../../types.js";
import type { TeachingSegment } from "../../teaching-segment.js";
import { COMPASS_KINDS, compassFamiliesForKind, type CompassKind, type CompassFamily, type CompassModel } from "./compass-schema.js";
import { routineModelSchema, generateRoutineModel, ROUTINE_SCENARIOS } from "./compass-routine.js";
import { timelineModelSchema, generateTimelineModel, TIMELINE_SCENARIOS } from "./compass-timeline.js";
import { moneyModelSchema, generateMoneyModel, MONEY_SCENARIOS } from "./compass-money.js";
import { checkModelSchema, generateCheckModel, CHECK_SCENARIOS } from "./compass-check.js";
import { sortModelSchema, generateSortModel, SORT_SCENARIOS } from "./compass-sort.js";
import { safeModelSchema, generateSafeModel, SAFE_SCENARIOS } from "./compass-safe.js";
import { resolveCompassTopic, type CompassTopicRow, type CompassTopicSpec } from "./compass-topic-map.js";
import { compassCopyContainsAnswer, compassLearnerCopy, compassScoredAnswerTokens } from "./compass-copy.js";

export type CompassBoundSpec = CompassTopicSpec & { kind: CompassKind; family?: CompassFamily };
export type CompassSegment = Omit<TeachingSegment, "model"> & { model: CompassModel<unknown> };
function authoredSpec(lesson: Lesson): unknown {
  const own = (lesson as unknown as { compassSpec?: unknown }).compassSpec;
  if (own !== undefined) return own;
  for (const step of lesson.steps) {
    const value = (step as unknown as { compassSpec?: unknown }).compassSpec;
    if (value !== undefined) return value;
  }
  return undefined;
}
export function structuredCompassSpec(lesson: Lesson): CompassBoundSpec | null {
  const value = authoredSpec(lesson) as Partial<CompassBoundSpec> | null;
  if (!value || typeof value !== "object" || !COMPASS_KINDS.includes(value.kind as CompassKind) || typeof value.focus !== "string" || typeof value.scenario !== "string") return null;
  if (value.family !== undefined && !compassFamiliesForKind(value.kind!).includes(value.family)) return null;
  if (value.gradeBand === "ADULT") {
    if (!("contentBand" in value) || value.contentBand !== "912") return null;
  } else if (!["prek2", "35", "68", "912"].includes(value.gradeBand ?? "")) return null;
  return value as CompassBoundSpec;
}
export function generateCompassSegment(row: CompassTopicRow | CompassBoundSpec, options: { segmentId: string; avoid?: ReadonlySet<string> }): CompassSegment | null {
  if ("status" in row && row.status !== "mapped") return null;
  const spec = "status" in row ? row.spec : row;
  if (!COMPASS_KINDS.includes(row.kind) || !options.segmentId || options.segmentId.length > 80) return null;
  const adult = spec.gradeBand === "ADULT";
  if (adult && spec.contentBand !== "912") return null;
  const base = { focus: spec.focus, scenario: spec.scenario, gradeBand: adult ? "912" as const : spec.gradeBand };
  const scenarios: readonly string[] = ({
    compass_routine_sequence: ROUTINE_SCENARIOS, compass_plan_timeline: TIMELINE_SCENARIOS,
    compass_money_ledger: MONEY_SCENARIOS, compass_check_revise: CHECK_SCENARIOS,
    compass_sort_rules: SORT_SCENARIOS, compass_safe_choice: SAFE_SCENARIOS,
  })[row.kind];
  if (!scenarios.includes(spec.scenario)) return null;
  let family = row.family;
  for (const scenario of [spec.scenario, ...scenarios.filter(s => s !== spec.scenario)]) for (const variant of [0, 1, 2]) {
    try {
      const current = { ...base, scenario };
      let model: CompassModel<unknown>;
      switch (row.kind) {
        case "compass_routine_sequence": model = generateRoutineModel(current, options.segmentId, variant); break;
        case "compass_plan_timeline": model = generateTimelineModel(current, options.segmentId, variant); break;
        case "compass_money_ledger": model = generateMoneyModel(current, options.segmentId, variant); break;
        case "compass_check_revise": model = generateCheckModel(current, options.segmentId, variant); break;
        case "compass_sort_rules": model = generateSortModel(current, options.segmentId, variant); break;
        case "compass_safe_choice": model = generateSafeModel(current, options.segmentId, variant); break;
      }
      if (scenario === spec.scenario && variant === 0 && family && family !== model.family) return null;
      family ??= model.family;
      if (model.family !== family || adult && model.family.startsWith("COM-E")) continue;
      if (adult) model = { ...model, construct: `Explore an adult transition option. ${model.construct}` };
      if (compassCopyContainsAnswer(compassLearnerCopy(model), options.avoid ?? new Set())) continue;
      if (!compassTeachingDomain.modelSchemas.some(schema => schema.safeParse(model).success)) continue;
      return { version: "teaching-segment/v1", segmentId: options.segmentId, domain: model.family.startsWith("COM-E") ? "executive_function" : "life_skills", model };
    } catch { continue; }
  }
  return null;
}
const attachCompassTeachingSegments: NonNullable<TeachingDomainModule["attach"]> = (lesson, ctx) => {
  if (ctx.tutorSlug !== "compass") return lesson;
  const index = lesson.steps.findIndex(s => s.stage === "learn" && s.kind === "teach" && !s.teaching && !(s as unknown as { teachingModel?: unknown }).teachingModel && !s.id.includes("~reteach") && !/~a\d+(?:-|$)/.test(s.id));
  if (index < 0) return lesson;
  const structured = authoredSpec(lesson);
  const topic = structured !== undefined ? structuredCompassSpec(lesson) : resolveCompassTopic([...(ctx.graphSkillIds ?? []), ...(ctx.skillCode ? [ctx.skillCode] : []), lesson.skillCode]);
  if (!topic) return null;
  const step = lesson.steps[index]!;
  const teaching = generateCompassSegment(topic, { segmentId: `${ctx.templateId}#${step.id}/auto`.slice(0, 80), avoid: compassScoredAnswerTokens(lesson) });
  if (!teaching) return null;
  const steps = lesson.steps.slice(); steps[index] = { ...step, teaching: teaching as unknown as TeachingSegment };
  return { ...lesson, steps };
};

export const compassTeachingDomain: TeachingDomainModule = {
  tutor: "compass",
  resolveTopic: (ids) => resolveCompassTopic(ids) ?? null,
  modelSchemas: [routineModelSchema, timelineModelSchema, moneyModelSchema, checkModelSchema, sortModelSchema, safeModelSchema],
  attach: attachCompassTeachingSegments,
};
