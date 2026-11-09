import type { TeachingSegment } from "../../teaching-segment.js";
import type { SageKind, SageState } from "./sage-engine.js";
import type { SageSpec } from "./sage-generators.js";
import { sageSceneSchemaForKind } from "./sage-schema.js";
import { SAGE_WRITING_MODES, writingBoard, writingDraftSeed, writingQuestion, writingReasoning, writingUnits } from "./sage-writing-engine.js";
import { writingGradeBand } from "./sage-content-writing-bands.js";

export function generateSageWritingSegment(spec: SageSpec, options: { segmentId: string; avoid?: readonly string[] }): TeachingSegment | null {
  const kind = spec.kind as SageKind;
  if (!Object.hasOwn(SAGE_WRITING_MODES, kind)) return null;
  try {
    const state = (index: number, reveal = false): SageState => {
      const value: SageState = { content: `${kind === "letter_formation" ? "" : writingGradeBand(spec.grade) + ":"}${spec.mode}:${index}`, mode: spec.mode, reveal, ...(kind === "writing_planner" && spec.slotIndex !== undefined ? { slotIndex: spec.slotIndex } : {}), ...(kind === "letter_formation" && spec.letterCase ? { letterCase: spec.letterCase } : {}) };
      value.units = writingUnits(kind, value);
      value.board = writingBoard(kind, value);
      return value;
    };
    const safe = (value: unknown) => !(options.avoid ?? []).some((token) => token && JSON.stringify(value).toLowerCase().includes(token.toLowerCase()));
    const pool = [0, 1, 2].map((index) => (index + (spec.variant ?? 0)) % 3).map((index) => state(index));
    const demo = pool.find((value) => safe(value) && safe(writingReasoning(kind, value)));
    if (!demo) return null;
    const [guidedState, freshState] = pool.filter((value) => value.content !== demo.content) as [SageState, SageState];
    const q = writingQuestion(kind, demo);
    const beats = writingReasoning(kind, demo).map((caption, i) => ({ id: ["notice", "make", "reread"][i]!, caption, ...(i === 1 ? { why: q.why } : {}), state: i ? { ...demo, reveal: true } : demo }));
    const task = (value: SageState, id: string, draft = false) => {
      const question = writingQuestion(kind, value);
      const labels = [...question.alternatives];
      const correct = [...`${options.segmentId}:${id}`].reduce((sum, char) => sum + char.charCodeAt(0), 0) % (labels.length + 1);
      labels.splice(correct, 0, question.answer);
      return { id, prompt: draft ? kind === "revision_lab" ? "Revise this copy using the displayed request. Keep your own wording and reread with the checklist." : kind === "writing_planner" ? "Use this plan to write your own draft. Keep the ideas in order, then reread with the checklist." : "Use the writing model as a starting point. Try your own version, then reread with the checklist." : question.prompt, state: value, choices: labels.map((label) => ({ label })), correct, hints: [question.why], right: question.why, action: draft ? "draft" as const : "choose" as const, ...(draft ? { draftSeed: writingDraftSeed(kind, value) } : {}) };
    };
    const claim = q.alternatives[0]!;
    const model = { kind, family: spec.family, mode: spec.mode, grade: spec.grade, construct: "Plan, compose and reread English writing", textLocked: true,
      beats, guided: task(guidedState, "guided"),
      misconception: { id: q.misconception, prompt: `A writer suggests “${claim}”. Does it meet the displayed goal?`, state: { ...demo, claim }, claimHolds: false, feedbackYes: q.why, feedbackNo: q.why, reteach: [{ id: "repair", caption: writingReasoning(kind, demo)[1], why: q.why, state: { ...demo, reveal: true } }], fresh: task(freshState, "fresh", true) },
      ...(kind === "writing_planner" ? { themes: [{ interest: "plain", topic: freshState.board!.heading, state: freshState, seed: writingDraftSeed(kind, freshState), checklist: freshState.board!.checklist }, { interest: "space", topic: state(3).board!.heading, state: state(3), seed: writingDraftSeed(kind, state(3)), checklist: state(3).board!.checklist }] } : {}),
    };
    if (!safe([...model.beats, ...model.misconception.reteach])) return null;
    const parsed = sageSceneSchemaForKind(kind).safeParse(model);
    if (!parsed.success) return null;
    return { version: "teaching-segment/v1", segmentId: options.segmentId, domain: "writing", model: parsed.data as unknown as TeachingSegment["model"] };
  } catch { return null; }
}
