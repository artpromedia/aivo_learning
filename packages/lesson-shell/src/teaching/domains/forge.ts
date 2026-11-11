import type { Lesson } from "../../types.js";
import type { TeachingSegment } from "../../teaching-segment.js";
import { DESIGN_FOCUSES, designModelSchema } from "./forge-design.js";
import { STRUCTURE_FOCUSES, structureModelSchema } from "./forge-structures.js";
import { MECHANISM_FOCUSES, mechanismModelSchema } from "./forge-mechanisms.js";
import { CIRCUIT_FOCUSES, circuitModelSchema } from "./forge-circuits.js";
import { buildForgeModel, type ForgeFamily, type ForgeFocusTable, type ForgeGradeBand, type ForgeKind, type ForgeModel } from "./forge-schema.js";
import { resolveForgeTopic, type ForgeTopicRow } from "./forge-topic-map.js";
import type { TeachingAttachContext, TeachingDomainModule } from "./types.js";

export interface ForgeSpec { focus: string; scenario: string; gradeBand: ForgeGradeBand }
/** Kinds with an implemented engine; rows of other kinds stay pending (null segment), never guessed. */
export const FORGE_ENGINES: Partial<Record<ForgeKind, { table: ForgeFocusTable; family: ForgeFamily }>> = {
  forge_design_cycle: { table: DESIGN_FOCUSES, family: "E01" },
  forge_structure: { table: STRUCTURE_FOCUSES, family: "E02" },
  forge_mechanism: { table: MECHANISM_FOCUSES, family: "E03" },
  forge_circuit: { table: CIRCUIT_FOCUSES, family: "E04" },
};
export const FORGE_IMPLEMENTED_KINDS = Object.keys(FORGE_ENGINES) as ForgeKind[];

export function normalizeForgeToken(value: string | number): string {
  return String(value).normalize("NFKC").replace(/[−–]/g, "-").trim().toLowerCase().replace(/,/g, "").replace(/\s+/g, "").replace(/[.!?;:]+$/g, "");
}
export function forgeScoredAnswerTokens(lesson: Lesson): ReadonlySet<string> {
  const tokens = new Set<string>();
  for (const step of lesson.steps) {
    if (step.stage === "learn" || step.kind === "teach" || /reteach/i.test(step.id)) continue;
    for (const choice of step.choices ?? []) if (choice.correct) tokens.add(normalizeForgeToken(choice.t));
  }
  return tokens;
}

export function forgeKindForFocus(focus: string): ForgeKind | null {
  for (const [kind, engine] of Object.entries(FORGE_ENGINES)) if (Object.hasOwn(engine!.table, focus)) return kind as ForgeKind;
  return null;
}

export function generateForgeModel(rowOrSpec: ForgeTopicRow | ForgeSpec, options: { segmentId: string; avoid?: ReadonlySet<string> }): ForgeModel | null {
  const row = "status" in rowOrSpec ? rowOrSpec : null;
  if (row && (row.status !== "mapped" || !row.spec)) return null;
  const spec = row ? row.spec! : rowOrSpec as ForgeSpec;
  const kind = forgeKindForFocus(spec.focus);
  if (!kind || (row && row.kind !== kind)) return null;
  const engine = FORGE_ENGINES[kind]!, focus = engine.table[spec.focus]!;
  const ids = Object.keys(focus.scenarios);
  if (!ids.includes(spec.scenario)) return null;
  const avoid = new Set([...(options.avoid ?? [])].map(normalizeForgeToken));
  const others = ids.filter(id => id !== spec.scenario);
  for (const b of others) for (const c of others) {
    if (b === c) continue;
    try {
      const model = buildForgeModel(kind, row?.family ?? engine.family, engine.table, spec.focus, spec.gradeBand, [spec.scenario, b, c], options.segmentId);
      const answers = [model.guided, model.misconception.fresh].map(t => t.choices[t.correct]!.label);
      if (answers.some(a => avoid.has(normalizeForgeToken(a)))) continue;
      return model;
    } catch { continue; }
  }
  return null;
}

export function generateForgeSegment(rowOrSpec: ForgeTopicRow | ForgeSpec, options: { segmentId: string; avoid?: ReadonlySet<string> }): TeachingSegment | null {
  const model = generateForgeModel(rowOrSpec, options);
  return model ? { version: "teaching-segment/v1", segmentId: options.segmentId, domain: "engineering", model } as unknown as TeachingSegment : null;
}

/** A lesson may carry its own engineering spec in a teach step's structured response; it wins over the topic map. */
export function structuredForgeSpec(lesson: Lesson): ForgeSpec | null {
  for (const step of lesson.steps) {
    const value = (step as { structured?: { schema?: string; value?: unknown } }).structured;
    if (value?.schema !== "forge.teaching-spec/v1" || !value.value || typeof value.value !== "object") continue;
    const v = value.value as Record<string, unknown>;
    if (typeof v.focus === "string" && typeof v.scenario === "string" && ["prek2", "35", "68", "912"].includes(String(v.gradeBand))) return { focus: v.focus, scenario: v.scenario, gradeBand: v.gradeBand as ForgeGradeBand };
  }
  return null;
}

export function attachForgeTeachingSegments(lesson: Lesson, ctx: TeachingAttachContext): Lesson {
  if (ctx.tutorSlug !== "forge") return lesson;
  try {
    const index = lesson.steps.findIndex(s => s.stage === "learn" && s.kind === "teach" && !s.teaching && !s.id.includes("~reteach") && !/~a\d+(?:-|$)/.test(s.id));
    if (index < 0) return lesson;
    const topic = structuredForgeSpec(lesson) ?? resolveForgeTopic([...(ctx.graphSkillIds ?? []), ...(ctx.skillCode ? [ctx.skillCode] : [])]);
    if (!topic) return lesson;
    const step = lesson.steps[index]!;
    const segment = generateForgeSegment(topic, { segmentId: `${ctx.templateId}#${step.id}/auto`.slice(0, 80), avoid: forgeScoredAnswerTokens(lesson) });
    if (!segment) return lesson;
    const steps = lesson.steps.slice();
    steps[index] = { ...step, teaching: segment };
    return { ...lesson, steps };
  } catch { return lesson; }
}

export const forgeTeachingDomain: TeachingDomainModule = {
  tutor: "forge",
  resolveTopic: (ids) => resolveForgeTopic(ids) ?? null,
  modelSchemas: [designModelSchema, structureModelSchema, mechanismModelSchema, circuitModelSchema],
  attach: attachForgeTeachingSegments,
};
