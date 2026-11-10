import { z } from "zod";
import { SAGE_KINDS, sageAnswer, sageClaimHolds, sageUnits, sageWord, type SageKind, type SageState } from "./sage-engine.js";
import { readingPassages, readingQuestion, SAGE_READING_MODES } from "./sage-reading-engine.js";
import { writingBoard, writingContentBand, writingDraftSeed, SAGE_WRITING_MODES } from "./sage-writing-engine.js";
import { writingGradeBand } from "./sage-content-writing-bands.js";

const families = ["READ-01", "READ-02", "READ-03", "READ-04", "READ-05", "READ-06", "READ-07", "READ-08", "READ-09", "READ-10", "READ-11", "READ-12", "WRITE-01", "WRITE-02", "WRITE-03", "WRITE-04", "WRITE-05", "WRITE-06", "WRITE-07", "WRITE-08", "WRITE-09", "WRITE-10", "WRITE-11", "WRITE-12"] as const;
const soundModes = ["rhyme", "syllables", "onset_rime", "phoneme_segment", "phoneme_blend", "phoneme_substitute", "cvc_blend", "digraph", "blend_cluster", "silent_e", "vowel_team", "r_controlled", "decodable_sentence", "encode_cvc", "encode_pattern", "spelling_rule"] as const;
const stateBase = { content: z.string().min(1).max(200), oral: z.boolean().optional(), reveal: z.boolean().optional(), claim: z.string().min(1).max(100).optional(), units: z.array(z.string().min(1).max(100)).min(1).max(40), sounds: z.array(z.string().min(1).max(20)).max(30).optional(), focusIndex: z.number().int().min(0).optional(), visibleUnits: z.number().int().min(0).optional() };
const readingBase = {
  content: z.string().min(1).max(200), oral: z.boolean().optional(), reveal: z.boolean().optional(), claim: z.string().min(1).max(200).optional(),
  units: z.array(z.string().min(1).max(200)).min(1).max(20),
  passages: z.array(z.object({ title: z.string().min(1).max(160), sentences: z.array(z.string().min(1).max(280)).min(1).max(20) }).strict()).min(1).max(2),
  highlights: z.array(z.object({ passage: z.number().int().min(0), sentence: z.number().int().min(0), words: z.array(z.number().int().min(0)).optional() }).strict()).max(4),
  authored: z.boolean().optional(),
  query: z.object({ sentence: z.number().int().min(0), words: z.array(z.number().int().min(0)).min(1), target: z.array(z.number().int().min(0)).optional() }).strict().optional(),
  sentenceNumbers: z.array(z.number().int().min(1)).optional(),
  phraseIndex: z.number().int().min(0).optional(),
  readingMove: z.string().max(40).optional(), genre: z.enum(["literary", "informational"]).optional(),
};
export const sageStateSchemas = {
  sound_boxes: z.object({ ...stateBase, mode: z.enum(soundModes) }).strict(),
  print_tracker: z.object({ ...stateBase, mode: z.enum(["letter_names", "upper_lower", "word_boundaries", "directionality", "book_parts", "punctuation"]) }).strict(),
  morpheme_builder: z.object({ ...stateBase, mode: z.enum(["prefix", "suffix", "root_family", "compound", "syllable_division"]) }).strict(),
  phrase_reader: z.object({ ...readingBase, mode: z.enum(SAGE_READING_MODES.phrase_reader) }).strict(),
  word_meaning: z.object({ ...readingBase, mode: z.enum(SAGE_READING_MODES.word_meaning) }).strict(),
  text_evidence: z.object({ ...readingBase, mode: z.enum(SAGE_READING_MODES.text_evidence) }).strict(),
  letter_formation: writingStateSchema(SAGE_WRITING_MODES.letter_formation, false, true),
  sentence_builder: writingStateSchema(SAGE_WRITING_MODES.sentence_builder),
  writing_planner: writingStateSchema(SAGE_WRITING_MODES.writing_planner, true),
  revision_lab: writingStateSchema(SAGE_WRITING_MODES.revision_lab),
};

function writingStateSchema<T extends readonly [string, ...string[]]>(modes: T, planner = false, letter = false) {
  const point = z.tuple([z.number().min(0).max(60), z.number().min(0).max(60)]);
  const schema = z.object({
    content: z.string().min(1).max(100), mode: z.enum(modes), reveal: z.boolean().optional(), claim: z.string().min(1).max(200).optional(),
    units: z.array(z.string().min(1).max(200)).min(1).max(8),
    board: z.object({ heading: z.string().min(1).max(100), goal: z.string().min(1).max(200), rows: z.array(z.object({ label: z.string().min(1).max(40), text: z.string().min(1).max(200) }).strict()).min(1).max(8),
      checklist: z.array(z.string().min(1).max(280)).min(1).max(8), before: z.string().max(2000).optional(), after: z.string().max(2000).optional(),
      strokes: z.array(z.object({ start: point, points: z.array(point).min(2).max(8), direction: z.string().min(1).max(100) }).strict()).min(1).max(8).optional(),
      tokens: z.array(z.object({ text: z.string().min(1).max(200), role: z.enum(["subject", "predicate", "detail"]), number: z.enum(["singular", "plural"]).optional(), finite: z.boolean().optional() }).strict()).min(1).max(20).optional(),
      source: z.object({ title: z.string().min(1).max(100), quote: z.string().min(1).max(280) }).strict().optional(),
      changes: z.array(z.object({ from: z.string().max(2000), to: z.string().max(2000) }).strict()).max(8).optional(),
    }).strict(),
  }).strict();
  return planner ? schema.extend({ slotIndex: z.number().int().min(0).max(3).optional() }).strict() : letter ? schema.extend({ letterCase: z.enum(["upper", "lower"]).optional() }).strict() : schema;
}

export function sageSceneSchemaForKind(kind: SageKind) {
  const stateSchema: z.ZodType<SageState> = sageStateSchemas[kind];
  const state = stateSchema.superRefine((value, ctx) => {
    try {
      sageAnswer(kind, value);
      if (Object.hasOwn(SAGE_WRITING_MODES, kind)) {
        const expected = writingBoard(kind, value);
        const entries = (board: SageState["board"]) => Object.entries(board ?? {}).sort(([a], [b]) => a.localeCompare(b));
        if (JSON.stringify(entries(value.board)) !== JSON.stringify(entries(expected))) ctx.addIssue({ code: "custom", message: "Writing facts, slots, draft and diff must match the engine" });
      }
      if (value.units && JSON.stringify(value.units) !== JSON.stringify(sageUnits(kind, value))) ctx.addIssue({ code: "custom", message: "Units must match engine" });
      if (value.sounds && (kind !== "sound_boxes" || JSON.stringify(value.sounds) !== JSON.stringify(sageWord(value.content).phonemes))) ctx.addIssue({ code: "custom", message: "Sounds must match engine" });
      const size = sageUnits(kind, value).length;
      if (value.focusIndex !== undefined && value.focusIndex >= size || value.visibleUnits !== undefined && value.visibleUnits > size) ctx.addIssue({ code: "custom", message: "Spotlight must stay within the engine units" });
      if (["phrase_reader", "word_meaning", "text_evidence"].includes(kind)) {
        if (JSON.stringify(value.passages) !== JSON.stringify(readingPassages(kind, value))) ctx.addIssue({ code: "custom", message: "Quoted text must match its immutable source" });
        const expected = value.reveal ? readingQuestion(kind, value).evidence : [];
        if (JSON.stringify(value.highlights) !== JSON.stringify(expected)) ctx.addIssue({ code: "custom", message: "Evidence highlight must match the engine's exact source span" });
        if (value.authored && (!value.content.startsWith("authored:") || !["authored_clue", "authored_locate"].includes(value.mode))) ctx.addIssue({ code: "custom", message: "Authored sources need an extractive operation" });
      }
    } catch { ctx.addIssue({ code: "custom", message: "Content must exist in the English content table" }); }
  });
  const copy = z.string().min(1).max(280);
  const beat = z.object({ id: z.string().min(1).max(40), caption: copy, why: copy.optional(), state }).strict();
  const guided = z.object({
    id: z.string().min(1).max(40), prompt: copy, state,
    choices: z.array(z.object({ label: z.string().min(1).max(200), state: state.optional() }).strict()).min(2).max(4),
    correct: z.number().int().min(0), hints: z.array(copy).max(3), right: copy, action: z.enum(["choose", "draft"]).optional(), draftSeed: z.string().max(2000).optional(),
  }).strict().superRefine((task, ctx) => {
    try {
      if (task.choices[task.correct]?.label !== sageAnswer(kind, task.state)) ctx.addIssue({ code: "custom", message: "Choice must match engine answer" });
      if (new Set(task.choices.map((choice) => choice.label)).size !== task.choices.length) ctx.addIssue({ code: "custom", message: "Duplicate choice" });
      if (task.action === "draft" && (!Object.hasOwn(SAGE_WRITING_MODES, kind) || task.draftSeed !== writingDraftSeed(kind, task.state))) ctx.addIssue({ code: "custom", message: "Draft must start from the engine's plan or revision copy" });
    } catch { /* state refinement reports invalid content */ }
  });
  return z.object({
    kind: z.literal(kind), family: z.enum(families), mode: z.string().min(1).max(40), grade: z.string().max(20).optional(), construct: z.string().min(1).max(100), textLocked: z.boolean(),
    beats: z.array(beat).min(2).max(8), guided,
    themes: z.array(z.object({ interest: z.string().regex(/^[a-z]+(?:-[a-z]+)*$/), topic: copy, state, seed: z.string().max(2000), checklist: z.array(copy).min(1).max(8) }).strict()).min(2).max(8).optional(),
    misconception: z.object({ id: z.string().min(1).max(40), prompt: copy, state, claimHolds: z.boolean(), feedbackYes: copy, feedbackNo: copy, reteach: z.array(beat).min(1).max(4), fresh: guided }).strict(),
  }).strict().superRefine((model, ctx) => {
    const issue = (message: string) => ctx.addIssue({ code: "custom", message });
    const m = model.misconception;
    const familyKinds: Record<string, string> = { "READ-01": "sound_boxes", "READ-02": "print_tracker", "READ-03": "sound_boxes", "READ-04": "morpheme_builder", "WRITE-02": "sound_boxes", "READ-05": "phrase_reader", "READ-06": "word_meaning", ...Object.fromEntries(["READ-07", "READ-08", "READ-09", "READ-10", "READ-11", "READ-12"].map((family) => [family, "text_evidence"])) };
    Object.assign(familyKinds, { "WRITE-01": "letter_formation", "WRITE-03": "sentence_builder", "WRITE-12": "revision_lab" }, Object.fromEntries(["WRITE-04", "WRITE-05", "WRITE-06", "WRITE-07", "WRITE-08", "WRITE-09", "WRITE-10", "WRITE-11"].map((family) => [family, "writing_planner"])));
    if (familyKinds[model.family] !== kind) issue("Kind must match family");
    if (kind === "writing_planner") {
      const modes: Record<string, string[]> = { "WRITE-04": ["plan"], "WRITE-05": ["narrative"], "WRITE-06": ["informational", "procedural"], "WRITE-07": ["opinion", "argument"], "WRITE-08": ["poetry", "script"], "WRITE-09": ["source_use", "source_quote", "source_paraphrase", "source_citation"], "WRITE-10": ["functional"], "WRITE-11": ["multimodal"] };
      if (!modes[model.family]?.includes(model.mode)) issue("Organizer must match the writing family");
      if (!model.themes?.some((theme) => theme.interest === "plain" && theme.state.content === m.fresh.state.content)) issue("Writing themes need a plain fresh draft");
    } else if (model.themes) issue("Themes belong only to fresh writing topics");
    if (model.themes && kind === "writing_planner") {
      if (new Set(model.themes.map((theme) => theme.interest)).size !== model.themes.length) issue("Duplicate theme");
      for (const theme of model.themes) try {
        if (theme.topic !== theme.state.board?.heading || theme.seed !== writingDraftSeed(kind, theme.state) || JSON.stringify(theme.checklist) !== JSON.stringify(theme.state.board?.checklist) || model.beats.some((item) => item.state.content === theme.state.content) || theme.state.content === model.guided.state.content) issue("Theme must use its own fresh plan and derived checklist");
      } catch { issue("Theme needs a known writing example"); }
    }
    if (Object.hasOwn(SAGE_WRITING_MODES, kind) && m.fresh.action !== "draft") issue("Writing transfer needs an unscored draft action");
    if (model.family === "READ-11" && model.beats.some((item) => item.state.passages?.length !== 2)) issue("Comparison requires two passages");
    if (kind === "sound_boxes") {
      const modes = model.family === "READ-01" ? soundModes.slice(0, 6) : model.family === "READ-03" ? soundModes.slice(6, 13) : soundModes.slice(13);
      if (!(modes as readonly string[]).includes(model.mode)) issue("Mode must match family");
    }
    if (!model.textLocked) issue("English source text must stay locked");
    try { if (m.claimHolds !== sageClaimHolds(kind, m.state)) issue("Claim must match engine"); } catch { /* state refinement reports invalid content */ }
    if (!m.state.claim) issue("Misconception must state its claim");
    if (!model.beats.some((item) => item.why)) issue("A key beat needs a reason");
    const ids = [...model.beats.map((item) => item.id), model.guided.id, m.id, ...m.reteach.map((item) => item.id), m.fresh.id];
    if (new Set(ids).size !== ids.length) issue("Duplicate id");
    if (model.guided.state.content === m.fresh.state.content || model.beats.some((item) => item.state.content === m.fresh.state.content || item.state.content === model.guided.state.content)) issue("Demonstration, guided and fresh content must differ");
    const states = [...model.beats.map((item) => item.state), model.guided.state, m.state, ...m.reteach.map((item) => item.state), m.fresh.state, ...(model.themes?.map((theme) => theme.state) ?? []), ...[...model.guided.choices, ...m.fresh.choices].flatMap((choice) => choice.state ? [choice.state] : [])];
    if (["sentence_builder", "writing_planner", "revision_lab"].includes(kind)) try {
      if (states.some((value) => writingContentBand(value) !== writingGradeBand(model.grade))) issue("Writing examples must match the grade band");
    } catch { issue("Writing grade must be supported"); }
    const transferMode = model.mode === "authored_clue" ? "context_clue" : model.mode === "authored_locate" ? "story_map" : model.mode;
    if (states.some((value) => value.mode !== (value.authored ? model.mode : transferMode) || Boolean(value.oral) !== (model.family === "READ-01"))) issue("State mode and oral presentation must match the family");
  });
}
export const SAGE_MODEL_SCHEMAS = SAGE_KINDS.map(sageSceneSchemaForKind);
export type SageModel = z.infer<ReturnType<typeof sageSceneSchemaForKind>>;
