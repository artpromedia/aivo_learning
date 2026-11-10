import { z } from "zod";
import { linguaClaimHolds, linguaChoiceSatisfies, linguaDisplay, linguaMoveSatisfies, LISTENING_MISCONCEPTIONS, REGISTER_MISCONCEPTIONS } from "./lingua-engine.js";

const text = z.string().min(1).max(600);
const address = z.enum(["tú", "usted", "vosotros", "ustedes"]);
const move = z.object({ address, function: z.enum(["greet", "share", "ask", "repair", "decline", "access", "negotiate", "explain", "close"]), key: text, value: text, repairOf: z.number().int().nonnegative().nullable(), scope: z.enum(["contextual", "universal"]) }).strict();
const knowledge = z.array(z.object({ key: text, value: text }).strict()).min(1).max(8);
const interaction = z.object({ simulation: z.literal(true), context: text, relationship: text, addresses: z.array(address).min(1).max(4), functions: z.array(move.shape.function).min(1).max(4), selfKnowledge: knowledge, partnerKnowledge: knowledge, gap: z.object({ key: text, mode: z.enum(["supply", "ask", "respond"]) }).strict(), misunderstanding: z.object({ line: z.number().int().nonnegative(), heard: text }).strict().nullable(), alternative: z.object({ message: text, move }).strict() }).strict();
export const linguaStateSchema = z.object({
  lines: z.array(z.object({ speaker: text, text, purpose: text, misunderstanding: z.boolean().optional() }).strict()).min(1).max(12),
  options: z.array(z.object({ message: text, detail: text, value: text, evidence: z.number().int().nonnegative().nullable(), move: move.optional() }).strict()).min(2).max(4),
  selected: z.number().int().nonnegative().nullable(),
  goal: z.object({ detail: text, value: text }).strict(),
  register: z.enum(["tú", "usted", "vosotros", "ustedes", "not_applicable"]),
  interaction: interaction.optional(),
  display: z.object({ message: text, evidence: text, register: text, interaction: z.object({ simulation: text, context: text, relationship: text, knowledge: z.array(text).min(1).max(17), repair: text }).strict().optional() }).strict(),
}).strict().superRefine((state, ctx) => {
  if (state.options.some(o => o.evidence !== null && o.evidence >= state.lines.length) || (state.selected !== null && state.selected >= state.options.length)) ctx.addIssue({ code: "custom", message: "Invalid transcript reference" });
  if (JSON.stringify(linguaDisplay(state)) !== JSON.stringify(state.display)) ctx.addIssue({ code: "custom", message: "Display must match engine" });
  if (state.interaction) {
    const scene = state.interaction;
    const expected = scene.gap.mode === "ask" ? "?" : scene.selfKnowledge.find(k => k.key === scene.gap.key)?.value;
    if (state.goal.detail !== scene.gap.key || state.goal.value !== expected || state.options.some(o => o.move && (o.value !== o.move.value || o.detail !== o.move.key))) ctx.addIssue({ code: "custom", message: "Interaction facts and goals must match semantic moves" });
    if (!scene.addresses.includes(state.register as z.infer<typeof address>) || state.options.some(o => !o.move)) ctx.addIssue({ code: "custom", message: "Interaction needs address and semantic moves" });
    if (!linguaMoveSatisfies(scene, scene.alternative.move) || !state.options.some(o => o.message !== scene.alternative.message && !!o.move && linguaMoveSatisfies(scene, o.move))) ctx.addIssue({ code: "custom", message: "Two distinct context-appropriate replies required" });
    for (const list of [scene.selfKnowledge, scene.partnerKnowledge]) if (new Set(list.map(k => k.key)).size !== list.length) ctx.addIssue({ code: "custom", message: "Knowledge keys must be unique per role" });
    if (state.lines.some((line, i) => !!line.misunderstanding !== (scene.misunderstanding?.line === i)) || (scene.misunderstanding && state.lines[scene.misunderstanding.line]?.text !== scene.misunderstanding.heard)) ctx.addIssue({ code: "custom", message: "Misunderstanding must identify the flagged partner line" });
    if (/https?:\/\/|www\.|[\w.+-]+@[\w.-]+\.[a-z]{2,}|(?:\d[ ()+.-]*){7,}/i.test(JSON.stringify(state))) ctx.addIssue({ code: "custom", message: "No contact details or payment identifiers in simulations" });
  }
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
    if (states.some(s => kind === "lingua_register_roleplay" ? !s.interaction : !!s.interaction)) fail("Simulation state must fit the workspace");
    if (kind === "lingua_register_roleplay") {
      if (!model.beats.some(b => b.state.interaction && b.caption.includes(b.state.interaction.alternative.message))) fail("Model must demonstrate another valid reply");
      if (!model.misconception.reteach.some(b => b.state.interaction && b.caption.includes(b.state.interaction.alternative.message))) fail("Reteach must demonstrate another valid reply");
    }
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
