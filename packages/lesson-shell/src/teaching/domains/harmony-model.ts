import { z } from "zod";
import { FEELING_MISCONCEPTIONS, harmonyMessage, harmonyChoiceSatisfies, harmonyClaimHolds, plausibleFeelings, type HarmonyModelKind, type HarmonyFamilyId } from "./harmony-engine.js";
import { SUPPORT_MISCONCEPTIONS, STRENGTH_MISCONCEPTIONS, GOAL_MISCONCEPTIONS } from "./harmony-development-engine.js";
import { supportStateSchema, strengthStateSchema, goalStateSchema } from "./harmony-development-state.js";
import { CONSENT_MISCONCEPTIONS, CONVERSATION_MISCONCEPTIONS, PERSPECTIVE_MISCONCEPTIONS, NEGOTIATION_MISCONCEPTIONS } from "./harmony-interaction-engine.js";
import { consentStateSchema, conversationStateSchema, perspectiveStateSchema, negotiationStateSchema } from "./harmony-interaction-state.js";
import { DECISION_MISCONCEPTIONS, REQUEST_MISCONCEPTIONS, SHARE_MISCONCEPTIONS, SETTING_MISCONCEPTIONS } from "./harmony-choice-engine.js";
import { decisionStateSchema, requestStateSchema, shareStateSchema, settingStateSchema } from "./harmony-choice-state.js";

const text = (max: number) => z.string().trim().min(1).max(max);
export const feelingStateSchema = z.object({
  scene: text(500),
  clues: z.array(z.object({ id: text(40), text: text(240) }).strict()).min(1).max(12),
  candidates: z.array(z.object({ word: text(60), supportedBy: z.array(text(40)).max(12), contradictedBy: z.array(text(40)).max(12) }).strict()).min(2).max(8),
  plausibleWords: z.array(text(60)).min(1).max(8),
  clarifyingQuestion: text(200), goal: z.enum(["feelings", "question"]),
  selected: z.union([z.object({ type: z.literal("feelings"), words: z.array(text(60)).max(8) }).strict(), z.object({ type: z.literal("question"), text: text(200) }).strict()]),
  intensity: z.enum(["small", "medium", "big", "skip"]).optional(),
}).strict().superRefine((s, ctx) => {
  const fail = (message: string) => ctx.addIssue({ code: "custom", message });
  const ids = s.clues.map(c => c.id), words = s.candidates.map(c => c.word);
  if (new Set(ids).size !== ids.length || new Set(words).size !== words.length) fail("Duplicate vocabulary or clue id");
  if (s.candidates.some(c => [...c.supportedBy, ...c.contradictedBy].some(id => !ids.includes(id)) || new Set(c.supportedBy).size !== c.supportedBy.length || new Set(c.contradictedBy).size !== c.contradictedBy.length || c.supportedBy.some(id => c.contradictedBy.includes(id)))) fail("Invalid evidence references");
  if (JSON.stringify(s.plausibleWords) !== JSON.stringify(plausibleFeelings(s))) fail("Displayed plausible feelings must match engine");
  if (s.selected.type === "feelings" && (new Set(s.selected.words).size !== s.selected.words.length || s.selected.words.some(w => !words.includes(w)))) fail("Invalid selected vocabulary");
});
export const HARMONY_INTERESTS = ["trains", "space", "dinosaurs", "apple", "apples", "orange", "oranges"] as const;
export function harmonySceneSchemaForKind<K extends HarmonyModelKind, F extends HarmonyFamilyId, S extends z.ZodTypeAny, M extends readonly [string, ...string[]]>(kind: K, family: F, stateSchema: S, misconceptions: M) {
  const beat = z.object({ id: text(40), caption: text(800), why: text(500).optional(), state: stateSchema }).strict();
  const guided = z.object({
    id: text(40), prompt: text(800), state: stateSchema,
    choices: z.array(z.object({ label: text(200), state: stateSchema, misconception: z.enum(misconceptions).optional() }).strict()).min(2).max(4),
    correct: z.number().int().nonnegative(), hints: z.array(text(500)).min(1).max(3), right: text(800),
  }).strict().superRefine((g, ctx) => {
    if (!stateSchema.safeParse(g.state).success || g.choices.some(c => !stateSchema.safeParse(c.state).success)) return;
    const fail = (message: string) => ctx.addIssue({ code: "custom", message });
    const hits = g.choices.flatMap((c, i) => harmonyChoiceSatisfies(kind, g.state, c) ? [i] : []);
    if (hits.length !== 1 || hits[0] !== g.correct) fail("Exactly one choice must satisfy the engine and be correct");
    g.choices.forEach((c, i) => {
      if ((i === g.correct) === !!c.misconception) fail("Only distractors require a named misconception");
      if (c.label !== harmonyMessage(kind, c.state) || /[✓✔✅]|\bcorrect (answer|option)\b|right answer|\(\s*correct\s*\)/i.test(JSON.stringify(c)) || /\bcorrect\s*$/i.test(c.label)) fail("Choice must be an unmarked engine message");
    });
  });
  return z.object({
    kind: z.literal(kind), family: z.literal(family), construct: text(120), beats: z.array(beat).min(2).max(6), guided,
    misconception: z.object({ id: z.enum(misconceptions), prompt: text(600), state: stateSchema, claimHolds: z.boolean(), feedbackYes: text(800), feedbackNo: text(800), reteach: z.array(beat).min(1).max(4), fresh: guided }).strict(),
    practice: z.object({ prompt: text(300), modes: z.array(z.enum(["choose", "typed", "symbols"])).min(1).max(3), skippable: z.literal(true) }).strict().optional(),
    bridges: z.array(z.object({ interest: z.enum(HARMONY_INTERESTS), caption: text(300) }).strict()).max(7).optional(),
    support: text(300).optional(),
  }).strict().superRefine((m, ctx) => {
    const fail = (message: string) => ctx.addIssue({ code: "custom", message });
    if (!m.guided || !m.misconception || !m.misconception.fresh) { fail("Guided, misconception and fresh tasks are required"); return; }
    if (kind === "support_menu" && [...m.beats.map(b => b.state), m.guided.state, ...m.guided.choices.map(c => c.state), m.misconception.state, ...m.misconception.reteach.map(b => b.state), m.misconception.fresh.state, ...m.misconception.fresh.choices.map(c => c.state)].some(s => (s as { immediateDanger?: boolean }).immediateDanger) && !/trusted adult/i.test(m.support ?? "")) fail("Immediate danger requires a trusted-adult support caption");
    if (["consent_check", "negotiation_table", "perspective_board", "request_composer", "share_check"].includes(kind)) {
      const states = [...m.beats.map(b => b.state), m.guided.state, ...m.guided.choices.map(c => c.state), m.misconception.state, ...m.misconception.reteach.map(b => b.state), m.misconception.fresh.state, ...m.misconception.fresh.choices.map(c => c.state)] as { harm?: boolean; pressure?: boolean; unsafe?: boolean; powerImbalance?: boolean; safetyConcern?: boolean; harmful?: boolean }[];
      if (states.some(s => s.harm || s.pressure || s.unsafe || s.powerImbalance || s.safetyConcern || s.harmful) && !/trusted adult/i.test(m.support ?? "")) fail("Safety concerns require a trusted-adult support caption");
    }
    if ([...m.beats, ...m.misconception.reteach].some(b => !stateSchema.safeParse(b.state).success) || !stateSchema.safeParse(m.misconception.state).success) return;
    if (!m.beats.some(b => b.why)) fail("A key beat needs why");
    if (new Set(m.beats.map(b => b.id)).size !== m.beats.length) fail("Duplicate beat id");
    if (m.misconception.claimHolds !== harmonyClaimHolds(kind, m.misconception.state)) fail("Claim must match engine");
    const fresh = m.misconception.fresh, target = m.guided.choices[m.guided.correct]?.label, freshTarget = fresh.choices[fresh.correct]?.label;
    if (fresh.prompt === m.guided.prompt || freshTarget === target) fail("Fresh task must change prompt and target");
    if (m.beats.some(b => [target, freshTarget].includes(harmonyMessage(kind, b.state)))) fail("Demo must not reuse a task answer");
  });
}
export const feelingExplorerModelSchema = harmonySceneSchemaForKind("feeling_explorer", "har-01", feelingStateSchema, FEELING_MISCONCEPTIONS);
export const supportMenuModelSchema = harmonySceneSchemaForKind("support_menu", "har-02", supportStateSchema, SUPPORT_MISCONCEPTIONS);
export const strengthEvidenceModelSchema = harmonySceneSchemaForKind("strength_evidence", "har-03", strengthStateSchema, STRENGTH_MISCONCEPTIONS);
export const goalPlanModelSchema = harmonySceneSchemaForKind("goal_plan", "har-03", goalStateSchema, GOAL_MISCONCEPTIONS);
export const consentCheckModelSchema = harmonySceneSchemaForKind("consent_check", "har-04", consentStateSchema, CONSENT_MISCONCEPTIONS);
export const conversationRepairModelSchema = harmonySceneSchemaForKind("conversation_repair", "har-05", conversationStateSchema, CONVERSATION_MISCONCEPTIONS);
export const perspectiveBoardModelSchema = harmonySceneSchemaForKind("perspective_board", "har-06", perspectiveStateSchema, PERSPECTIVE_MISCONCEPTIONS);
export const negotiationTableModelSchema = harmonySceneSchemaForKind("negotiation_table", "har-07", negotiationStateSchema, NEGOTIATION_MISCONCEPTIONS);
export const decisionBoardModelSchema = harmonySceneSchemaForKind("decision_board", "har-08", decisionStateSchema, DECISION_MISCONCEPTIONS);
export const requestComposerModelSchema = harmonySceneSchemaForKind("request_composer", "har-09", requestStateSchema, REQUEST_MISCONCEPTIONS);
export const shareCheckModelSchema = harmonySceneSchemaForKind("share_check", "har-10", shareStateSchema, SHARE_MISCONCEPTIONS);
export const settingGuideModelSchema = harmonySceneSchemaForKind("setting_guide", "har-10", settingStateSchema, SETTING_MISCONCEPTIONS);
export const HARMONY_MODEL_SCHEMAS = [feelingExplorerModelSchema, supportMenuModelSchema, strengthEvidenceModelSchema, goalPlanModelSchema, consentCheckModelSchema, conversationRepairModelSchema, perspectiveBoardModelSchema, negotiationTableModelSchema, decisionBoardModelSchema, requestComposerModelSchema, shareCheckModelSchema, settingGuideModelSchema] as const;
export const harmonyModelSchema = z.union(HARMONY_MODEL_SCHEMAS);
export const harmonyTeachingSegmentSchema = z.object({ version: z.literal("teaching-segment/v1"), segmentId: text(80), domain: z.literal("sel"), model: harmonyModelSchema }).strict();
export type HarmonySceneModel = z.infer<typeof harmonyModelSchema>;
export type HarmonyTeachingSegment = z.infer<typeof harmonyTeachingSegmentSchema>;
