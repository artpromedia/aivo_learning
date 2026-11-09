import { z } from "zod";
import { DIRECTION_MISCONCEPTIONS, SEMANTIC_MISCONCEPTIONS, SENTENCE_MISCONCEPTIONS, LISTENING_MISCONCEPTIONS } from "./echo-language-engine.js";
import { directionStateSchema, semanticStateSchema, sentenceStateSchema, listeningStateSchema } from "./echo-language-state.js";
import { conversationStateSchema, storyStateSchema } from "./echo-discourse-state.js";
import { CONVERSATION_MISCONCEPTIONS, STORY_MISCONCEPTIONS } from "./echo-discourse-engine.js";
import { soundStateSchema, contourStateSchema, composerStateSchema } from "./echo-awareness-state.js";
import { SOUND_MISCONCEPTIONS, CONTOUR_MISCONCEPTIONS, COMPOSER_MISCONCEPTIONS } from "./echo-awareness-engine.js";
import { AAC_MISCONCEPTIONS, echoMessage, echoChoiceSatisfies, echoClaimHolds, type EchoFamilyId, type EchoModelKind } from "./echo-engine.js";

const text = (max: number) => z.string().min(1).max(max);
export const aacStateSchema = z.object({
  cells: z.array(z.object({ id: text(40), word: text(60), category: z.enum(["core", "fringe", "social", "question"]) }).strict()).min(2).max(40),
  selected: z.array(text(40)).max(12),
  situation: text(200),
  goal: z.object({ function: z.enum(["request", "refuse", "comment", "question", "greeting", "repair"]), words: z.array(text(60)).min(1).max(12) }).strict(),
}).strict().superRefine((s, ctx) => {
  if (new Set(s.cells.map(c => c.id)).size !== s.cells.length || s.selected.some(id => !s.cells.some(c => c.id === id))) ctx.addIssue({ code: "custom", message: "Invalid board references" });
});
export const ECHO_INTERESTS = ["trains", "space", "dinosaurs"] as const;
export type EchoInterest = typeof ECHO_INTERESTS[number];
export function echoSceneSchemaForKind<K extends EchoModelKind, F extends EchoFamilyId, S extends z.ZodTypeAny, M extends readonly [string, ...string[]]>(kind: K, family: F, stateSchema: S, misconceptions: M) {
  const beat = z.object({ id: text(40), caption: text(280), why: text(200).optional(), state: stateSchema }).strict();
  const choice = z.object({ label: text(60), state: stateSchema, misconception: z.enum(misconceptions).optional() }).strict();
  const guided = z.object({ id: text(40), prompt: text(200), state: stateSchema, choices: z.array(choice).min(2).max(4), correct: z.number().int().nonnegative(), hints: z.array(text(200)).min(1).max(3), right: text(200) }).strict().superRefine((g, ctx) => {
    if (!stateSchema.safeParse(g.state).success || g.choices.some(c => !stateSchema.safeParse(c.state).success)) return;
    const hits = g.choices.map((c, i) => echoChoiceSatisfies(kind, g.state, c) ? i : -1).filter(i => i >= 0);
    if (hits.length !== 1 || hits[0] !== g.correct) ctx.addIssue({ code: "custom", message: "Choice must match engine" });
    g.choices.forEach((c, i) => {
      if ((i === g.correct) === !!c.misconception) ctx.addIssue({ code: "custom", message: "Distractors require named misconceptions; target must not carry one" });
      if (c.label !== echoMessage(kind, c.state) || /✓|correct|right answer/i.test(JSON.stringify(c))) ctx.addIssue({ code: "custom", message: "Choice label must be an unmarked engine message" });
    });
  });
  return z.object({
    kind: z.literal(kind), family: z.literal(family), construct: text(60), beats: z.array(beat).min(2).max(8), guided,
    misconception: z.object({ id: z.enum(misconceptions), prompt: text(200), state: stateSchema, claimHolds: z.boolean(), feedbackYes: text(200), feedbackNo: text(200), reteach: z.array(beat).min(1).max(4), fresh: guided }).strict(),
    practice: z.object({ prompt: text(200), modes: z.array(z.enum(["aac", "typed", "spoken"])).min(1).max(3) }).strict().optional(),
    bridges: z.array(z.object({ interest: z.enum(ECHO_INTERESTS), caption: text(200) }).strict()).max(3).optional(),
  }).strict().superRefine((m, ctx) => {
    const fail = (message: string) => ctx.addIssue({ code: "custom", message });
    if (!m.guided || !m.misconception || !m.misconception.fresh) { fail("Guided, misconception and fresh tasks are required"); return; }
    if ([...m.beats.map(b => b.state), m.misconception.state].some(state => !stateSchema.safeParse(state).success)) return;
    if (!m.beats.some(b => b.why)) fail("A key beat needs why");
    if (new Set(m.beats.map(b => b.id)).size !== m.beats.length) fail("Duplicate beat id");
    if (m.misconception.claimHolds !== echoClaimHolds(kind, m.misconception.state)) fail("Claim must match engine");
    const fresh = m.misconception.fresh;
    const target = m.guided.choices[m.guided.correct]?.label;
    const freshTarget = fresh.choices[fresh.correct]?.label;
    if (fresh.prompt === m.guided.prompt || freshTarget === target) fail("Fresh task must change content");
    if (m.beats.some(b => [target, freshTarget].includes(echoMessage(kind, b.state)))) fail("Demo must not reuse task answer");
    if (m.practice?.modes.every(mode => mode === "spoken")) fail("Speech cannot be the only practice path");
  });
}
export const aacBoardModelSchema = echoSceneSchemaForKind("aac_board", "echo-01", aacStateSchema, AAC_MISCONCEPTIONS);
export const directionSceneModelSchema = echoSceneSchemaForKind("direction_scene", "echo-02", directionStateSchema, DIRECTION_MISCONCEPTIONS);
export const semanticMapModelSchema = echoSceneSchemaForKind("semantic_map", "echo-03", semanticStateSchema, SEMANTIC_MISCONCEPTIONS);
export const sentenceBuilderModelSchema = echoSceneSchemaForKind("sentence_builder", "echo-04", sentenceStateSchema, SENTENCE_MISCONCEPTIONS);
export const listeningTimelineModelSchema = echoSceneSchemaForKind("listening_timeline", "echo-05", listeningStateSchema, LISTENING_MISCONCEPTIONS);
export const conversationMapModelSchema = echoSceneSchemaForKind("conversation_map", "echo-06", conversationStateSchema, CONVERSATION_MISCONCEPTIONS);
export const storySequenceModelSchema = echoSceneSchemaForKind("story_sequence", "echo-07", storyStateSchema, STORY_MISCONCEPTIONS);
export const soundContrastModelSchema = echoSceneSchemaForKind("sound_contrast", "echo-08", soundStateSchema, SOUND_MISCONCEPTIONS);
export const phraseContourModelSchema = echoSceneSchemaForKind("phrase_contour", "echo-09", contourStateSchema, CONTOUR_MISCONCEPTIONS);
export const messageComposerModelSchema = echoSceneSchemaForKind("message_composer", "echo-10", composerStateSchema, COMPOSER_MISCONCEPTIONS);
export const ECHO_MODEL_SCHEMAS = [aacBoardModelSchema, directionSceneModelSchema, semanticMapModelSchema, sentenceBuilderModelSchema, listeningTimelineModelSchema, conversationMapModelSchema, storySequenceModelSchema, soundContrastModelSchema, phraseContourModelSchema, messageComposerModelSchema] as const;
export const echoModelSchema = z.union(ECHO_MODEL_SCHEMAS);
export const echoTeachingSegmentSchema = z.object({ version: z.literal("teaching-segment/v1"), segmentId: text(80), domain: z.literal("communication"), model: echoModelSchema }).strict();
export type EchoSceneModel = z.infer<typeof echoModelSchema>;
export type EchoTeachingSegment = { version: "teaching-segment/v1"; segmentId: string; domain: "communication"; model: EchoSceneModel };
