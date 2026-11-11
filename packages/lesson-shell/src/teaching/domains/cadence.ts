import { generateEnsembleModel, ensembleModelSchema, ENSEMBLE_FOCUSES, ENSEMBLE_SCENARIOS } from "./cadence-ensemble.js";
import { generateContextModel, contextModelSchema, CONTEXT_FOCUSES, CONTEXT_SCENARIOS } from "./cadence-context.js";
import { generateTrackModel, trackModelSchema, TRACK_FOCUSES, TRACK_SCENARIOS } from "./cadence-track.js";
import { generateRehearsalModel, rehearsalModelSchema, REHEARSAL_FOCUSES, REHEARSAL_SCENARIOS } from "./cadence-rehearsal.js";
import { generatePracticeModel, practiceModelSchema, PRACTICE_FOCUSES, PRACTICE_SCENARIOS } from "./cadence-practice.js";
import { generateVocalModel, vocalModelSchema, VOCAL_FOCUSES, VOCAL_SCENARIOS } from "./cadence-vocal.js";
import { generateExpressionModel, expressionModelSchema, EXPRESSION_FOCUSES, EXPRESSION_SCENARIOS } from "./cadence-expression.js";
import { generateListeningModel, listeningModelSchema, LISTENING_FOCUSES, LISTENING_SCENARIOS } from "./cadence-listening.js";
import { generateMotifModel, motifModelSchema, MOTIF_FOCUSES, MOTIF_SCENARIOS } from "./cadence-motif.js";
import { generatePitchModel, pitchModelSchema, PITCH_FOCUSES, PITCH_SCENARIOS } from "./cadence-pitch.js";
import { generateChordModel, chordModelSchema, CHORD_FOCUSES, CHORD_SCENARIOS } from "./cadence-chord.js";
import { generateFormModel, formModelSchema, FORM_FOCUSES, FORM_SCENARIOS } from "./cadence-form.js";
import type { TeachingDomainModule } from "./types.js";
import { generatePulseModel, pulseModelSchema, PULSE_FOCUSES, PULSE_SCENARIOS } from "./cadence-pulse.js";
import { generateRhythmModel, rhythmModelSchema, RHYTHM_FOCUSES, RHYTHM_SCENARIOS } from "./cadence-rhythm.js";
import { generateStaffModel, staffModelSchema, STAFF_FOCUSES, STAFF_SCENARIOS } from "./cadence-staff.js";
import { resolveCadenceTopic, type CadenceTopicRow } from "./cadence-topic-map.js";
import { normalizeCadenceAnswerToken, cadenceScoredAnswerTokens } from "./cadence-copy.js";
import { CADENCE_KINDS, type CadenceSpec, type CadenceKind } from "./cadence-schema.js";
import type { Lesson } from "../../types.js";
import type { TeachingSegment } from "../../teaching-segment.js";

export interface CadenceBoundSpec extends CadenceSpec { kind: CadenceKind }
export function structuredCadenceSpec(lesson: Lesson): CadenceBoundSpec | null {
  for (const step of lesson.steps) {
    if (step.teachingModel) continue;
    const value = (step as unknown as { cadenceSpec?: CadenceBoundSpec }).cadenceSpec;
    if (value && CADENCE_KINDS.includes(value.kind) && ["prek2", "35", "68", "912"].includes(value.gradeBand)) return value;
  }
  return null;
}
export function generateCadenceSegment(row: CadenceTopicRow | CadenceBoundSpec, options: { segmentId: string; avoid?: ReadonlySet<string> }): TeachingSegment | null {
  if (!options.segmentId || options.segmentId.length > 80) return null;
  if ("status" in row && row.status !== "mapped") return null;
  const spec = "status" in row ? row.spec : row;
  if (!CADENCE_KINDS.includes(row.kind) || !["prek2", "35", "68", "912"].includes(spec.gradeBand)) return null;
  const focuses: readonly string[] = row.kind === "pulse_grid" ? PULSE_FOCUSES : row.kind === "rhythm_grid" ? RHYTHM_FOCUSES : row.kind === "staff_reader" ? STAFF_FOCUSES : row.kind === "pitch_contour" ? PITCH_FOCUSES : row.kind === "chord_stack" ? CHORD_FOCUSES : row.kind === "expression_compare" ? EXPRESSION_FOCUSES : row.kind === "listening_map" ? LISTENING_FOCUSES : row.kind === "motif_workshop" ? MOTIF_FOCUSES : row.kind === "ensemble_parts" ? ENSEMBLE_FOCUSES : row.kind === "context_listening" ? CONTEXT_FOCUSES : row.kind === "track_mixer" ? TRACK_FOCUSES : row.kind === "rehearsal_log" ? REHEARSAL_FOCUSES : row.kind === "practice_loop" ? PRACTICE_FOCUSES : row.kind === "vocal_phrase" ? VOCAL_FOCUSES : FORM_FOCUSES;
  const scenarios: readonly string[] = row.kind === "pulse_grid" ? PULSE_SCENARIOS : row.kind === "rhythm_grid" ? RHYTHM_SCENARIOS : row.kind === "staff_reader" ? STAFF_SCENARIOS : row.kind === "pitch_contour" ? PITCH_SCENARIOS : row.kind === "chord_stack" ? CHORD_SCENARIOS : row.kind === "expression_compare" ? EXPRESSION_SCENARIOS : row.kind === "listening_map" ? LISTENING_SCENARIOS : row.kind === "motif_workshop" ? MOTIF_SCENARIOS : row.kind === "ensemble_parts" ? ENSEMBLE_SCENARIOS : row.kind === "context_listening" ? CONTEXT_SCENARIOS : row.kind === "track_mixer" ? TRACK_SCENARIOS : row.kind === "rehearsal_log" ? REHEARSAL_SCENARIOS : row.kind === "practice_loop" ? PRACTICE_SCENARIOS : row.kind === "vocal_phrase" ? VOCAL_SCENARIOS : FORM_SCENARIOS;
  if (!focuses.includes(spec.focus) || !scenarios.includes(spec.scenario)) return null;
  const avoid = new Set([...(options.avoid ?? [])].map(normalizeCadenceAnswerToken));
  for (const scenario of [spec.scenario, ...scenarios.filter(s => s !== spec.scenario)]) for (const variant of [0, 1, 2]) {
    try {
      const model = row.kind === "pulse_grid" ? generatePulseModel({ ...spec, scenario }, options.segmentId, variant) : row.kind === "rhythm_grid" ? generateRhythmModel({ ...spec, scenario }, options.segmentId, variant) : row.kind === "staff_reader" ? generateStaffModel({ ...spec, scenario }, options.segmentId, variant) : row.kind === "pitch_contour" ? generatePitchModel({ ...spec, scenario }, options.segmentId) : row.kind === "chord_stack" ? generateChordModel({ ...spec, scenario }, options.segmentId) : row.kind === "expression_compare" ? generateExpressionModel({ ...spec, scenario }, options.segmentId) : row.kind === "listening_map" ? generateListeningModel({ ...spec, scenario }, options.segmentId) : row.kind === "motif_workshop" ? generateMotifModel({ ...spec, scenario }, options.segmentId) : row.kind === "ensemble_parts" ? generateEnsembleModel({ ...spec, scenario }, options.segmentId) : row.kind === "context_listening" ? generateContextModel({ ...spec, scenario }, options.segmentId) : row.kind === "track_mixer" ? generateTrackModel({ ...spec, scenario }, options.segmentId) : row.kind === "rehearsal_log" ? generateRehearsalModel({ ...spec, scenario }, options.segmentId) : row.kind === "practice_loop" ? generatePracticeModel({ ...spec, scenario }, options.segmentId) : row.kind === "vocal_phrase" ? generateVocalModel({ ...spec, scenario }, options.segmentId) : generateFormModel({ ...spec, scenario }, options.segmentId);
      const answers = [model.guided, model.misconception.fresh].map(t => t.choices[t.correct]!.label);
      const collect = (value: unknown): void => {
        if (typeof value === "string" || typeof value === "number") answers.push(String(value));
        else if (Array.isArray(value)) value.forEach(collect);
        else if (value && typeof value === "object") Object.values(value).forEach(collect);
      };
      [...model.beats, ...model.misconception.reteach, model.guided, model.misconception.fresh, ...model.create.options].forEach(b => collect(b.state.derived));
      if (answers.some(a => avoid.has(normalizeCadenceAnswerToken(a)))) continue;
      return { version: "teaching-segment/v1", segmentId: options.segmentId, domain: "music", model } as unknown as TeachingSegment;
    } catch { continue; }
  }
  return null;
}
const attachCadenceTeachingSegments: NonNullable<TeachingDomainModule["attach"]> = (lesson, ctx) => {
  if (ctx.tutorSlug !== "cadence") return lesson;
  const index = lesson.steps.findIndex(s => s.stage === "learn" && s.kind === "teach" && !s.teachingModel && !s.teaching && !s.id.includes("~reteach") && !/~a\d+(?:-|$)/.test(s.id));
  if (index < 0) return lesson;
  const structured = structuredCadenceSpec(lesson);
  if (!structured && lesson.steps.some(s => !s.teachingModel && "cadenceSpec" in s)) return lesson;
  const topic = structured ?? resolveCadenceTopic([...(ctx.graphSkillIds ?? []), ...(ctx.skillCode ? [ctx.skillCode] : [])]);
  if (!topic) return lesson;
  const step = lesson.steps[index]!;
  const teaching = generateCadenceSegment(topic, { segmentId: `${ctx.templateId}#${step.id}/auto`.slice(0, 80), avoid: cadenceScoredAnswerTokens(lesson) });
  if (!teaching) return lesson;
  const steps = lesson.steps.slice(); steps[index] = { ...step, teaching };
  return { ...lesson, steps };
};
export const cadenceTeachingDomain: TeachingDomainModule = { tutor: "cadence", modelSchemas: [pulseModelSchema, rhythmModelSchema, staffModelSchema, pitchModelSchema, chordModelSchema, formModelSchema, expressionModelSchema, listeningModelSchema, motifModelSchema, ensembleModelSchema, contextModelSchema, trackModelSchema, rehearsalModelSchema, practiceModelSchema, vocalModelSchema], attach: attachCadenceTeachingSegments, resolveTopic: (ids) => resolveCadenceTopic(ids) ?? null };
