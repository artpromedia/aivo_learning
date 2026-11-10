import { z } from "zod";
import { linguaClaimHolds, linguaChoiceSatisfies, linguaDisplay, LISTENING_MISCONCEPTIONS, REGISTER_MISCONCEPTIONS } from "./lingua-engine.js";

const text = z.string().min(1).max(600);
export const linguaStateSchema = z.object({
  lines: z.array(z.object({ speaker: text, text, purpose: text }).strict()).min(1).max(12),
  options: z.array(z.object({ message: text, detail: text, value: text, evidence: z.number().int().nonnegative().nullable() }).strict()).min(2).max(4),
  selected: z.number().int().nonnegative().nullable(),
  goal: z.object({ detail: text, value: text }).strict(),
  register: z.enum(["tú", "usted", "not_applicable"]),
  display: z.object({ message: text, evidence: text, register: text }).strict(),
}).strict().superRefine((state, ctx) => {
  if (state.options.some(o => o.evidence !== null && o.evidence >= state.lines.length) || (state.selected !== null && state.selected >= state.options.length)) ctx.addIssue({ code: "custom", message: "Invalid transcript reference" });
  if (JSON.stringify(linguaDisplay(state)) !== JSON.stringify(state.display)) ctx.addIssue({ code: "custom", message: "Display must match engine" });
});
export function linguaSceneSchemaForKind<K extends "lingua_listening_timeline" | "lingua_register_roleplay">(kind: K) {
  const misconceptions = kind === "lingua_listening_timeline" ? LISTENING_MISCONCEPTIONS : REGISTER_MISCONCEPTIONS;
  const beat = z.object({ id: text, caption: text, why: text.optional(), state: linguaStateSchema }).strict();
  const guided = z.object({
    id: text, prompt: text, state: linguaStateSchema,
    choices: z.array(z.object({ label: text, state: linguaStateSchema, misconception: z.enum(misconceptions).optional() }).strict()).min(2).max(4),
    correct: z.number().int().nonnegative(), hints: z.array(text).min(1).max(3), right: text,
  }).strict().superRefine((task, ctx) => {
    const hits = task.choices.flatMap((c, i) => linguaChoiceSatisfies(c.state) ? [i] : []);
    if (hits.length !== 1 || hits[0] !== task.correct) ctx.addIssue({ code: "custom", message: "Exactly one choice must satisfy engine" });
    for (const [i, choice] of task.choices.entries()) {
      if (choice.label !== choice.state.display.message || ((i === task.correct) === !!choice.misconception)) ctx.addIssue({ code: "custom", message: "Unmarked engine labels and named distractors required" });
      if (JSON.stringify({ ...choice.state, selected: null, display: null }) !== JSON.stringify({ ...task.state, selected: null, display: null })) ctx.addIssue({ code: "custom", message: "Choices must share the task context" });
    }
  });
  return z.object({
    kind: z.literal(kind), family: z.literal(kind === "lingua_listening_timeline" ? "lingua-03" : "lingua-09"), construct: text,
    beats: z.array(beat).min(2).max(8), guided,
    misconception: z.object({ id: z.enum(misconceptions), prompt: text, state: linguaStateSchema, claimHolds: z.boolean(), feedbackYes: text, feedbackNo: text, reteach: z.array(beat).min(1).max(4), fresh: guided }).strict(),
    bridges: z.array(z.object({ interest: z.enum(["trains", "space", "dinosaurs"]), caption: text }).strict()).max(3).optional(),
  }).strict().superRefine((model, ctx) => {
    const fail = (message: string) => ctx.addIssue({ code: "custom", message });
    if (!model.beats.some(b => b.why)) fail("Key beat needs a reason");
    if (model.misconception.claimHolds !== linguaClaimHolds(model.misconception.state)) fail("Claim must match engine");
    const states = [...model.beats, ...model.misconception.reteach].map(b => b.state).concat(model.guided.state, model.misconception.state, model.misconception.fresh.state, model.guided.choices.map(c => c.state), model.misconception.fresh.choices.map(c => c.state));
    if (states.some(s => kind === "lingua_listening_timeline" ? s.register !== "not_applicable" : s.register === "not_applicable")) fail("Register must fit the workspace");
    const target = model.guided.choices[model.guided.correct]?.label;
    const fresh = model.misconception.fresh.choices[model.misconception.fresh.correct]?.label;
    if (target === fresh || model.guided.prompt === model.misconception.fresh.prompt) fail("Fresh content must differ");
    if (model.beats.some(b => [target, fresh].includes(b.state.display.message))) fail("Demo must not repeat task answer");
  });
}
export const listeningTimelineModelSchema = linguaSceneSchemaForKind("lingua_listening_timeline");
export const registerRoleplayModelSchema = linguaSceneSchemaForKind("lingua_register_roleplay");
export const LINGUA_MODEL_SCHEMAS = [listeningTimelineModelSchema, registerRoleplayModelSchema] as const;
export const linguaModelSchema = z.union(LINGUA_MODEL_SCHEMAS);
export const linguaTeachingSegmentSchema = z.object({ version: z.literal("teaching-segment/v1"), segmentId: z.string().min(1).max(80), domain: z.literal("world_languages"), model: linguaModelSchema }).strict();
export type LinguaModel = z.infer<typeof linguaModelSchema>;
export type LinguaSegment = z.infer<typeof linguaTeachingSegmentSchema>;
