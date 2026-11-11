import { objectModelSchema, generateObjectModel, OBJECT_FOCUSES, OBJECT_SCENARIOS } from "./vigor-object.js";
import { tacticsModelSchema, generateTacticsModel, TACTICS_FOCUSES, TACTICS_SCENARIOS } from "./vigor-tactics.js";
import { effortModelSchema, generateEffortModel, EFFORT_FOCUSES, EFFORT_SCENARIOS } from "./vigor-effort.js";
import { balanceModelSchema, generateBalanceModel, BALANCE_FOCUSES, BALANCE_SCENARIOS } from "./vigor-balance.js";
import { rhythmModelSchema, generateRhythmModel, RHYTHM_FOCUSES, RHYTHM_SCENARIOS } from "./vigor-rhythm.js";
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
  const engines = {
    object_trajectory: { focuses: OBJECT_FOCUSES, scenarios: OBJECT_SCENARIOS, generate: generateObjectModel, schema: objectModelSchema },
    tactics_board: { focuses: TACTICS_FOCUSES, scenarios: TACTICS_SCENARIOS, generate: generateTacticsModel, schema: tacticsModelSchema },
    effort_planner: { focuses: EFFORT_FOCUSES, scenarios: EFFORT_SCENARIOS, generate: generateEffortModel, schema: effortModelSchema },
    movement_pathway: { focuses: MOVEMENT_FOCUSES, scenarios: MOVEMENT_SCENARIOS, generate: generateMovementModel, schema: movementModelSchema },
    label_compare: { focuses: LABEL_FOCUSES, scenarios: LABEL_SCENARIOS, generate: generateLabelModel, schema: labelModelSchema },
    decision_scene: { focuses: DECISION_FOCUSES, scenarios: DECISION_SCENARIOS, generate: generateDecisionModel, schema: decisionModelSchema },
    rhythm_sequence: { focuses: RHYTHM_FOCUSES, scenarios: RHYTHM_SCENARIOS, generate: generateRhythmModel, schema: rhythmModelSchema },
    balance_base: { focuses: BALANCE_FOCUSES, scenarios: BALANCE_SCENARIOS, generate: generateBalanceModel, schema: balanceModelSchema },
  };
  if (!Object.hasOwn(engines, row.kind)) return null;
  const engine = engines[row.kind as keyof typeof engines];
  const focuses: readonly string[] = engine.focuses, scenarios: readonly string[] = engine.scenarios;
  if (!focuses.includes(spec.focus) || !scenarios.includes(spec.scenario)) return null;
  const avoid = new Set([...(options.avoid ?? [])].map(normalizeVigorAnswerToken));
  for (const scenario of ["movement_pathway", "label_compare"].includes(row.kind) ? [spec.scenario, ...scenarios.filter(s => s !== spec.scenario)] : [spec.scenario]) for (const variant of [0, 1, 2]) {
    try {
      const model = engine.generate({ ...spec, scenario }, options.segmentId, variant);
      if ("family" in row) model.family = row.family;
      if (!engine.schema.safeParse(model).success) continue;
      const answers = [model.guided, model.misconception.fresh].map(t => t.choices[t.correct]!.label);
      const collect = (value: unknown): void => {
        if (typeof value === "string" || typeof value === "number") answers.push(String(value));
        else if (Array.isArray(value)) value.forEach(collect);
        else if (value && typeof value === "object") {
          // A grid position ({ x, y }) says WHERE something is; it is not a
          // quantity the model works out. Collecting its coordinates refused
          // the movement pathway for a lesson that scores five jumps because
          // a cone stood at x = 5. A position still contributes its label,
          // and counts the model derives (steps, turns) are still compared.
          const record = value as Record<string, unknown>;
          const position = typeof record.x === "number" && typeof record.y === "number";
          for (const [key, item] of Object.entries(record)) if (!(position && (key === "x" || key === "y"))) collect(item);
        }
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
  const index = lesson.steps.findIndex(s => s.stage === "learn" && s.kind === "teach" && !s.teaching && !s.teachingModel && !s.id.includes("~reteach") && !/~a\d+(?:-|$)/.test(s.id));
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
export const vigorTeachingDomain: TeachingDomainModule = { tutor: "vigor", modelSchemas: [movementModelSchema, labelModelSchema, decisionModelSchema, rhythmModelSchema, balanceModelSchema, objectModelSchema, tacticsModelSchema, effortModelSchema], attach: attachVigorTeachingSegments, resolveTopic: (ids) => resolveVigorTopic(ids) ?? null };
