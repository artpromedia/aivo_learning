import { z } from "zod";
import { linguaClaimHolds, linguaChoiceSatisfies, linguaDisplay, linguaMoveSatisfies, LISTENING_MISCONCEPTIONS, REGISTER_MISCONCEPTIONS } from "./lingua-engine.js";
import { READING_MISCONCEPTIONS } from "./lingua-reading-engine.js";
import { readingExample } from "./lingua-reading-specs.js";
import type { LinguaState } from "./lingua-engine.js";
import type { ReadingMisconception } from "./lingua-reading-engine.js";
import { SPEECH_MISCONCEPTIONS, type SpeechMisconception } from "./lingua-speech-engine.js";
import { speechExample } from "./lingua-speech-specs.js";
import { ENTRY_MISCONCEPTIONS, type EntryMisconception } from "./lingua-entry-engine.js";
import { entryExample } from "./lingua-entry-specs.js";
import { FORM_MISCONCEPTIONS, type FormMisconception } from "./lingua-form-engine.js";
import { formExample } from "./lingua-form-specs.js";
import { LEXICAL_MISCONCEPTIONS, lexicalLabel, type LexicalMisconception } from "./lingua-lexical-engine.js";
import { lexicalExample } from "./lingua-lexical-specs.js";
import { SCRIPT_MISCONCEPTIONS, scriptSampleValid, scriptDictionaryOrder, type ScriptMisconception } from "./lingua-script-engine.js";
import { scriptExample } from "./lingua-script-specs.js";
import { COMPOSER_EFFECTS, COMPOSER_MISCONCEPTIONS, composerSpan, composerRevise, composerLabel, composerSatisfies, composerPlanning, type ComposerMisconception } from "./lingua-composer-engine.js";
import { composerExample } from "./lingua-composer-specs.js";
import { MEDIATION_RELATIONS, MEDIATION_MISCONCEPTIONS, mediationReferencesValid, mediationSatisfies, type MediationMisconception } from "./lingua-mediation-engine.js";
import { mediationExample } from "./lingua-mediation-specs.js";
type Misconception = MediationMisconception | ComposerMisconception | ScriptMisconception | LexicalMisconception | FormMisconception | EntryMisconception | typeof LISTENING_MISCONCEPTIONS[number] | typeof REGISTER_MISCONCEPTIONS[number] | ReadingMisconception | SpeechMisconception;
interface Beat { id: string; caption: string; why?: string; state: LinguaState }
interface Task { id: string; prompt: string; state: LinguaState; choices: { label: string; state: LinguaState; misconception?: Misconception }[]; correct: number; hints: string[]; right: string }
interface Scene<K> { kind: K; family: "lingua-10" | "lingua-08" | "lingua-02" | "lingua-04" | "lingua-05" | "lingua-01" | "lingua-03" | "lingua-06" | "lingua-07" | "lingua-09"; construct: string; beats: Beat[]; guided: Task; misconception: { id: Misconception; prompt: string; state: LinguaState; claimHolds: boolean; feedbackYes: string; feedbackNo: string; reteach: Beat[]; fresh: Task }; bridges?: { interest: "trains" | "space" | "dinosaurs"; caption: string }[] }

const text = z.string().min(1).max(600);
const mediationReference = z.object({ card: z.number().int().nonnegative(), span: z.number().int().nonnegative() }).strict();
const mediationReferences = z.array(mediationReference).max(8);
const mediationCard = z.object({ title: text, who: text, where: text, when: text, text, spans: z.array(z.object({ start: z.number().int().nonnegative(), end: z.number().int().positive(), text }).strict()).min(1).max(8) }).strict();
const mediation = z.object({ id: text, cards: z.array(mediationCard).min(1).max(2), audience: z.object({ label: text, language: z.enum(["en", "es"]), purpose: text }).strict(), required: mediationReferences.min(1), relay: text, reason: text }).strict();
const mediationChoice = z.object({ text, language: z.enum(["en", "es"]), relation: z.enum(MEDIATION_RELATIONS), audience: text, attribution: z.boolean(), citations: mediationReferences, reason: text }).strict();
const mediationLabels = z.object({ notice: text, audience: text, purpose: text, language: z.enum(["en", "es"]), cards: z.array(mediationCard.omit({ spans: true }).strict()).min(1).max(2), selected: z.string().max(600), selectedLanguage: z.enum(["en", "es"]), citations: z.array(z.object({ label: text, text }).strict()).max(8), relation: z.string().max(600), reason: z.string().max(600) }).strict();
const composerSpanSchema = z.object({ start: z.number().int().nonnegative(), end: z.number().int().positive(), text }).strict();
const composerChoice = z.object({ effect: z.enum(COMPOSER_EFFECTS), goal: text, span: composerSpanSchema, replacement: text, reason: text }).strict();
const composerSources = z.array(z.object({ label: text, excerpt: text }).strict()).max(4);
const composer = z.object({ id: text, plan: z.object({ purpose: text, audience: text, register: text, voice: text, goal: text }).strict(), draft: text, meaning: z.object({ span: composerSpanSchema, replacement: text, reason: text }).strict(), form: z.object({ before: text, after: text, reason: text }).strict(), sources: composerSources }).strict();
const optionalComposerText = z.string().max(1200);
const composerLabels = z.object({ notice: text, plan: z.array(text).length(5), original: text, meaningTitle: text, from: text, to: optionalComposerText, selection: optionalComposerText, effect: optionalComposerText, reason: optionalComposerText, meaningDraft: optionalComposerText, formTitle: optionalComposerText, formBefore: optionalComposerText, formAfter: optionalComposerText, formReason: optionalComposerText, finalDraft: optionalComposerText, sources: composerSources }).strict();
const scriptSample = z.object({ word: text, unit: text, syllables: z.array(text).max(12) }).strict();
const script = z.object({ id: text, text, samples: z.array(scriptSample).min(1).max(8), convention: text, transcript: text.nullable(), dictionary: z.array(text).max(12) }).strict();
const scriptChoice = z.object({ text }).strict();
const scriptLabels = z.object({ text, direction: z.literal("ltr"), convention: text, notice: text, transcript: z.string().max(600), samples: z.array(scriptSample.extend({ parts: z.array(z.object({ text, highlighted: z.boolean() }).strict()).min(1).max(3) }).strict()).min(1).max(8), dictionary: z.array(text).max(12), selected: z.string().max(600) }).strict();
const lexicalFamily = z.array(z.object({ word: text, meaning: text }).strict()).max(8);
const lexicalReferences = z.array(z.number().int().nonnegative()).min(1).max(8);
const lexicalChoice = z.object({ referent: text, evidence: lexicalReferences }).strict();
const lexical = z.object({ id: text, word: text, context: text, medium: z.enum(["written", "transcript"]), referents: z.array(z.object({ id: text, meaning: text, glyph: text, description: text, category: text, quantity: z.number().int().nonnegative().max(100).nullable() }).strict()).min(2).max(4), target: text, evidence: z.array(z.object({ kind: z.enum(["picture", "context", "morpheme", "cognate", "category", "quantity", "spelling"]), span: text, language: z.enum(["es", "en"]), explanation: text, referent: text, relation: z.enum(["supports", "lookalike_only"]), cognateStatus: z.enum(["true_cognate", "false_friend", "not_applicable"]) }).strict()).min(1).max(8), requiredEvidence: lexicalReferences, family: lexicalFamily }).strict();
const lexicalLabels = z.object({ word: text, context: text, medium: text, referents: z.array(z.object({ meaning: text, glyph: text, description: text, category: text, quantity: z.string().max(600) }).strict()).min(2).max(4), evidence: z.array(z.object({ span: text, language: z.enum(["es", "en"]), explanation: text }).strict()).min(1).max(8), family: lexicalFamily, selected: z.object({ meaning: text, description: text, evidence: z.array(text).min(1).max(8) }).strict().nullable() }).strict();
const entryMove = z.object({ target: z.enum(["Spanish", "English"]), instruction: z.enum(["Spanish", "English"]), card: z.number().int().nonnegative(), comparison: z.enum(["this_example", "all_languages_identical"]), goal: z.enum(["specific_practice", "global_level", "home_language_level"]) }).strict();
const entryCard = z.object({ text, language: z.enum(["es", "en"]), context: text }).strict();
const entry = z.object({ id: text, target: z.literal("Spanish"), instruction: z.literal("English"), home: z.literal("English (fictional example, not your profile)"), focus: z.enum(["notice", "compare", "goal"]), cards: z.array(entryCard).min(2).max(4), comparison: text, practice: z.object({ action: text, count: z.number().int().positive().max(20), when: text }).strict() }).strict();
const entryLabels = z.object({ target: text, instruction: text, home: text, cards: z.array(entryCard.extend({ label: text }).strict()).min(2).max(4), comparison: text, practice: text }).strict();
const formFeatures = z.object({ number: z.enum(["singular", "plural"]), person: z.enum(["first", "second", "third"]), address: z.enum(["none", "familiar_one", "respectful_one", "familiar_group", "group"]), time: z.enum(["present", "preterite", "imperfect", "near_future", "future"]), meaning: text }).strict();
const formCandidate = z.object({ sentence: text, focus: text, features: formFeatures }).strict();
const form = z.object({ id: text, context: text, cue: text, intention: text, required: formFeatures, reason: text }).strict();
const formLabels = z.object({ context: text, cue: text, intention: text, link: z.string().min(1).max(1200), sentence: z.string().max(600), focus: z.string().max(600), features: text }).strict();
const spans = z.array(z.number().int().nonnegative()).min(1).max(12);
const speechWord = z.object({ text, syllables: z.array(text).min(1).max(12) }).strict();
const repair = z.object({ original: text, repaired: text, reason: text }).strict();
const speech = z.object({ message: text, purpose: text, audience: text, words: z.array(speechWord).min(1).max(150), focus: z.number().int().nonnegative(), groups: z.array(text).min(1).max(12), neededDetails: z.array(text).min(1).max(12), repair, alternative: text, capture: z.literal("none"), modes: z.tuple([z.literal("text"), z.literal("aac"), z.literal("typed")]), contrast: z.object({ other: speechWord, meaning: text, otherMeaning: text }).strict().optional() }).strict();
const speechPlan = z.object({ details: z.array(text).max(12), stress: z.number().int().nonnegative(), intonation: z.enum(["question", "statement"]), accent: z.enum(["meaning_first", "copy_one_model"]), repair: z.enum(["local", "restart_all"]) }).strict();
const speechLabels = z.object({ message: text, purpose: text, audience: text, words: z.array(text).min(1).max(150), focus: text, pauses: z.array(z.object({ text, annotation: text }).strict()).min(1).max(12), repair, alternative: text, contrast: text }).strict();
const claim = z.object({ kind: z.enum(["stated", "inferred", "reader_opinion", "gloss"]), spans }).strict();
const reading = z.object({ title: text, original: z.string().min(1).max(6000), spans: z.array(z.object({ text, source: text }).strict()).min(1).max(12), glosses: z.array(z.object({ word: text, gloss: text }).strict()).max(12), structure: z.array(z.object({ kind: z.enum(["sequence", "main", "detail", "compare", "chart"]), spans }).strict()).min(1).max(12), anchors: z.array(z.object({ detail: text, value: text, kind: z.enum(["stated", "inferred"]), spans }).strict()).min(1).max(12) }).strict();
const readingLabels = z.object({ title: text, spans: z.array(z.object({ text, source: text, number: z.number().int().positive(), label: text }).strict()).min(1).max(12), glosses: z.array(z.object({ word: text, gloss: text }).strict()).max(12), structure: z.array(z.object({ label: text, spans: text }).strict()).min(1).max(12), selectedEvidence: z.array(z.number().int().positive()).max(12), claim: text, support: text }).strict();
const address = z.enum(["tú", "usted", "vosotros", "ustedes"]);
const move = z.object({ address, function: z.enum(["greet", "share", "ask", "repair", "decline", "access", "negotiate", "explain", "close"]), key: text, value: text, repairOf: z.number().int().nonnegative().nullable(), scope: z.enum(["contextual", "universal"]) }).strict();
const knowledge = z.array(z.object({ key: text, value: text }).strict()).min(1).max(8);
const interaction = z.object({ simulation: z.literal(true), context: text, relationship: text, addresses: z.array(address).min(1).max(4), functions: z.array(move.shape.function).min(1).max(4), selfKnowledge: knowledge, partnerKnowledge: knowledge, gap: z.object({ key: text, mode: z.enum(["supply", "ask", "respond"]) }).strict(), misunderstanding: z.object({ line: z.number().int().nonnegative(), heard: text }).strict().nullable(), alternative: z.object({ message: text, move }).strict() }).strict();
export const linguaStateSchema = z.object({
  lines: z.array(z.object({ speaker: text, text, purpose: text, misunderstanding: z.boolean().optional() }).strict()).min(1).max(12),
  options: z.array(z.object({ message: text, detail: text, value: text, evidence: z.number().int().nonnegative().nullable(), move: move.optional(), speechPlan: speechPlan.optional(), claim: claim.optional(), entryMove: entryMove.optional(), formCandidate: formCandidate.optional(), lexicalChoice: lexicalChoice.optional(), scriptChoice: scriptChoice.optional(), mediationChoice: mediationChoice.optional(), composerChoice: composerChoice.optional() }).strict()).min(2).max(4),
  selected: z.number().int().nonnegative().nullable(),
  goal: z.object({ detail: text, value: text }).strict(),
  register: z.enum(["tú", "usted", "vosotros", "ustedes", "not_applicable"]),
  interaction: interaction.optional(),
  reading: reading.optional(),
  speech: speech.optional(),
  entry: entry.optional(),
  form: form.optional(),
  lexical: lexical.optional(),
  script: script.optional(),
  mediation: mediation.optional(),
  composer: composer.optional(),
  composerStage: z.enum(["plan", "meaning", "form"]).optional(),
  display: z.object({ message: text, evidence: text, register: text, reading: readingLabels.optional(), interaction: z.object({ simulation: text, context: text, relationship: text, knowledge: z.array(text).min(1).max(17), repair: text }).strict().optional(), speech: speechLabels.optional(), entry: entryLabels.optional(), form: formLabels.optional(), lexical: lexicalLabels.optional(), script: scriptLabels.optional(), mediation: mediationLabels.optional(), composer: composerLabels.optional() }).strict(),
}).strict().superRefine((state, ctx) => {
  if (state.options.some(o => o.evidence !== null && o.evidence >= state.lines.length) || (state.selected !== null && state.selected >= state.options.length)) ctx.addIssue({ code: "custom", message: "Invalid transcript reference" });
  if (JSON.stringify(linguaDisplay(state)) !== JSON.stringify(state.display)) ctx.addIssue({ code: "custom", message: "Display must match engine" });
  if (state.mediation) {
    const source = state.mediation, example = mediationExample(source.id);
    const fail = (message: string) => ctx.addIssue({ code: "custom", message });
    if (!example || JSON.stringify(source) !== JSON.stringify(example.mediation) || JSON.stringify(state.lines) !== JSON.stringify(example.lines) || JSON.stringify(state.options) !== JSON.stringify(example.options) || JSON.stringify(state.goal) !== JSON.stringify(example.goal)) fail("Mediation sources, attribution/context, audiences, relays, relations and cited spans must be authored and pinned");
    if (state.composer || state.composerStage || state.script || state.lexical || state.form || state.entry || state.reading || state.speech || state.interaction || state.register !== "not_applicable" || state.options.some(o => !o.mediationChoice || o.composerChoice || o.scriptChoice || o.lexicalChoice || o.formCandidate || o.entryMove || o.move || o.speechPlan || o.claim || o.message !== o.mediationChoice.text)) fail("Mediation uses only its own source-grounded written relay semantics");
    if (!mediationReferencesValid(source, source.required) || source.cards.some(card => card.spans.some(span => span.end <= span.start || span.end > card.text.length || card.text.slice(span.start, span.end) !== span.text)) || state.options.some(o => o.mediationChoice && o.mediationChoice.citations.length > 0 && !mediationReferencesValid(source, o.mediationChoice.citations))) fail("Every mediation citation must resolve to an exact nonempty contiguous source span");
    if (state.options.filter(o => o.mediationChoice && mediationSatisfies(source, o.mediationChoice)).length !== 1) fail("Exactly one attributed relay must preserve the source and fit its audience");
    if (JSON.stringify(state) !== JSON.stringify(state).normalize("NFC")) fail("Mediation source cards and relays must remain NFC");
  } else if (state.options.some(o => o.mediationChoice)) ctx.addIssue({ code: "custom", message: "Mediation choices require their authored source cards" });
  if (state.composer) {
    const source = state.composer, example = composerExample(source.id);
    const fail = (message: string) => ctx.addIssue({ code: "custom", message });
    if (!example || JSON.stringify(source) !== JSON.stringify(example.composer) || JSON.stringify(state.lines) !== JSON.stringify(example.lines) || JSON.stringify(state.options) !== JSON.stringify(example.options) || JSON.stringify(state.goal) !== JSON.stringify(example.goal)) fail("Composer plan, model draft, revision effects, goals, changed spans and fictional sources must be authored and pinned");
    if (state.script || state.lexical || state.form || state.entry || state.speech || state.reading || state.interaction || state.register !== "not_applicable" || state.options.some(o => !o.composerChoice || o.scriptChoice || o.lexicalChoice || o.formCandidate || o.entryMove || o.move || o.speechPlan || o.claim || o.message !== composerLabel(o.composerChoice))) fail("Composer requires its own written revision semantics only");
    const meaning = composerRevise(source.draft, source.meaning.span, source.meaning.replacement);
    const formSpan = composerSpan(source.draft, source.form.before);
    if (!meaning || source.meaning.span.text === source.meaning.replacement || source.form.before === source.form.after || source.draft.indexOf(source.form.before) !== source.draft.lastIndexOf(source.form.before) || formSpan.start < 0 || !(formSpan.end <= source.meaning.span.start || formSpan.start >= source.meaning.span.end) || meaning.indexOf(source.form.before) !== meaning.lastIndexOf(source.form.before) || !composerRevise(meaning, composerSpan(meaning, source.form.before), source.form.after)) fail("Meaning revision must change one span; the separate form repair must be unambiguous and outside that meaning span");
    if (state.options.some(o => !o.composerChoice || composerRevise(source.draft, o.composerChoice.span, o.composerChoice.replacement) === null) || state.options.filter(o => o.composerChoice && composerSatisfies(source, o.composerChoice)).length !== 1 || !state.options.some(o => o.composerChoice?.effect === "form_only")) fail("Composer choices need valid changed spans, exactly one planned meaning revision and a distinct form-only correction");
    if (!state.composerStage || (state.composerStage === "plan" ? state.selected !== null : state.selected === null) || (state.composerStage === "form" && !linguaChoiceSatisfies(state))) fail("Composer planning, meaning revision and form correction stages must remain distinct");
    if (JSON.stringify(state) !== JSON.stringify(state).normalize("NFC")) fail("Composer Spanish and all displayed copy must be NFC");
  } else if (state.composerStage || state.options.some(o => o.composerChoice)) ctx.addIssue({ code: "custom", message: "Composer stages and revisions require their authored model source" });
  if (state.script) {
    const source = state.script, example = scriptExample(source.id);
    if (!example || JSON.stringify(source) !== JSON.stringify(example.script) || JSON.stringify(state.lines) !== JSON.stringify(example.lines) || JSON.stringify(state.options) !== JSON.stringify(example.options) || JSON.stringify(state.goal) !== JSON.stringify(example.goal)) ctx.addIssue({ code: "custom", message: "Script model, transcript, highlights, drafts and convention must match the authored source" });
    if (JSON.stringify(state) !== JSON.stringify(state).normalize("NFC") || source.samples.some(sample => !scriptSampleValid(sample) || !source.text.includes(sample.word))) ctx.addIssue({ code: "custom", message: "Script highlights must be NFC contiguous grapheme-cluster substrings without split digraphs; syllables must preserve the word" });
    if (state.lexical || state.form || state.entry || state.speech || state.reading || state.interaction || state.register !== "not_applicable" || state.options.some(o => !o.scriptChoice || o.lexicalChoice || o.formCandidate || o.entryMove || o.move || o.speechPlan || o.claim || o.message !== o.scriptChoice.text)) ctx.addIssue({ code: "custom", message: "Script workspace needs only pinned written drafts, not another workspace's semantics" });
    if (JSON.stringify(source.dictionary) !== JSON.stringify(scriptDictionaryOrder(source.dictionary)) || new Set(source.dictionary).size !== source.dictionary.length || (source.dictionary.length > 0 && source.text !== source.dictionary.join(", "))) ctx.addIssue({ code: "custom", message: "Dictionary list must use modern Spanish alphabetical order" });
  } else if (state.options.some(o => o.scriptChoice)) ctx.addIssue({ code: "custom", message: "Script choices require their written source" });
  if (state.lexical) {
    const source = state.lexical, example = lexicalExample(source.id);
    if (!example || JSON.stringify(source) !== JSON.stringify(example.lexical) || JSON.stringify(state.lines) !== JSON.stringify(example.lines) || JSON.stringify(state.options) !== JSON.stringify(example.options) || JSON.stringify(state.goal) !== JSON.stringify(example.goal)) ctx.addIssue({ code: "custom", message: "Lexical words, referents, evidence and option interpretations must match the authored source" });
    if (state.form || state.entry || state.speech || state.reading || state.interaction || state.options.some(o => !o.lexicalChoice || o.formCandidate || o.entryMove || o.move || o.speechPlan || o.claim || o.message !== lexicalLabel(source, o.lexicalChoice)) || JSON.stringify(source) !== JSON.stringify(source).normalize("NFC")) ctx.addIssue({ code: "custom", message: "Lexical workspace needs intact NFC source words and lexical interpretations only" });
    const references = [source.requiredEvidence, ...state.options.flatMap(o => o.lexicalChoice ? [o.lexicalChoice.evidence] : [])];
    if (references.some(indices => new Set(indices).size !== indices.length || indices.some(i => i >= source.evidence.length)) || new Set(source.referents.map(r => r.id)).size !== source.referents.length || !source.referents.some(r => r.id === source.target) || source.evidence.some(e => !source.referents.some(r => r.id === e.referent)) || state.options.some(o => !source.referents.some(r => r.id === o.lexicalChoice?.referent))) ctx.addIssue({ code: "custom", message: "Lexical evidence and referent references must be unique and in range" });
  } else if (state.options.some(o => o.lexicalChoice)) ctx.addIssue({ code: "custom", message: "Lexical interpretations require their source" });
  if (state.form) {
    const example = formExample(state.form.id);
    if (!example || JSON.stringify(state.form) !== JSON.stringify(example.form) || JSON.stringify(state.lines) !== JSON.stringify(example.lines) || JSON.stringify(state.options) !== JSON.stringify(example.options) || JSON.stringify(state.goal) !== JSON.stringify(example.goal)) ctx.addIssue({ code: "custom", message: "Form cues, sentences, conjugations and features must match the authored source" });
    if (state.speech || state.reading || state.interaction || state.entry || state.options.some(o => !o.formCandidate || o.move || o.claim || o.speechPlan || o.entryMove || o.message !== o.formCandidate.sentence || !o.formCandidate.sentence.includes(o.formCandidate.focus)) || JSON.stringify(state.form) !== JSON.stringify(state.form).normalize("NFC") || state.options.some(o => o.message !== o.message.normalize("NFC"))) ctx.addIssue({ code: "custom", message: "Form workspace needs intact NFC sentences with pinned form features only" });
  } else if (state.options.some(o => o.formCandidate)) ctx.addIssue({ code: "custom", message: "Form candidates require a form source" });
  if (state.entry) {
    const example = entryExample(state.entry.id);
    if (!example || JSON.stringify(state.entry) !== JSON.stringify(example.entry) || JSON.stringify(state.lines) !== JSON.stringify(example.lines) || JSON.stringify(state.options) !== JSON.stringify(example.options) || JSON.stringify(state.goal) !== JSON.stringify(example.goal)) ctx.addIssue({ code: "custom", message: "Entry cards, comparisons and practice plans must match the authored source" });
    if (state.speech || state.reading || state.interaction || state.options.some(o => !o.entryMove || o.move || o.claim || o.speechPlan || o.entryMove.card >= state.entry!.cards.length) || JSON.stringify(state.entry) !== JSON.stringify(state.entry).normalize("NFC")) ctx.addIssue({ code: "custom", message: "Entry workspace needs intact NFC cards and entry moves only" });
  } else if (state.options.some(o => o.entryMove)) ctx.addIssue({ code: "custom", message: "Entry moves require entry source" });
  if (state.speech) {
    const source = state.speech;
    const example = speechExample(source.message);
    if (!example || JSON.stringify(source) !== JSON.stringify(example.speech) || JSON.stringify(state.lines) !== JSON.stringify(example.lines) || JSON.stringify(state.options) !== JSON.stringify(example.options) || JSON.stringify(state.goal) !== JSON.stringify(example.goal)) ctx.addIssue({ code: "custom", message: "Speech rehearsal must match its pinned written source and plans" });
    if (source.groups.join(" ") !== source.message || source.focus >= source.words.length || source.words.some(w => w.syllables.join("") !== w.text) || source.repair.original === source.repair.repaired || source.alternative === source.message || new Set(source.neededDetails).size !== source.neededDetails.length || state.options.some(o => !o.speechPlan || o.move || o.claim) || state.reading || state.interaction) ctx.addIssue({ code: "custom", message: "Written rehearsal structure and alternatives must remain intact" });
  } else if (state.options.some(o => o.speechPlan)) ctx.addIssue({ code: "custom", message: "Speech plans require a written rehearsal source" });
  if (state.reading) {
    const source = state.reading;
    const example = readingExample(source.title);
    if (!example || JSON.stringify(source) !== JSON.stringify(example.reading) || JSON.stringify(state.lines) !== JSON.stringify(example.lines) || JSON.stringify(state.options) !== JSON.stringify(example.options) || JSON.stringify(state.goal) !== JSON.stringify(example.goal)) ctx.addIssue({ code: "custom", message: "Reading text, glosses, claims and evidence must match the pinned reviewed source" });
    if (source.original !== source.spans.map(s => s.text).join("\n") || state.options.some(o => !o.claim || o.move) || source.glosses.some(g => !source.original.toLocaleLowerCase("es").includes(g.word.toLocaleLowerCase("es")))) ctx.addIssue({ code: "custom", message: "Original spans must remain intact beside glosses" });
    const references = [...source.structure, ...source.anchors, ...state.options.flatMap(o => o.claim ? [o.claim] : [])];
    if (references.some(r => new Set(r.spans).size !== r.spans.length || r.spans.some(s => s >= source.spans.length))) ctx.addIssue({ code: "custom", message: "Reading span sets must be unique and in range" });
  } else if (state.options.some(o => o.claim)) ctx.addIssue({ code: "custom", message: "Reading claims require their original text" });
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
export function linguaSceneSchemaForKind<K extends "lingua_mediation_bridge" | "lingua_composer" | "lingua_script_board" | "lingua_lexical_map" | "lingua_form_builder" | "lingua_entry_map" | "lingua_listening_timeline" | "lingua_register_roleplay" | "lingua_text_reader" | "lingua_speech_rehearsal">(kind: K): z.ZodType<Scene<K>> {
  const misconceptions = kind === "lingua_mediation_bridge" ? MEDIATION_MISCONCEPTIONS : kind === "lingua_composer" ? COMPOSER_MISCONCEPTIONS : kind === "lingua_script_board" ? SCRIPT_MISCONCEPTIONS : kind === "lingua_lexical_map" ? LEXICAL_MISCONCEPTIONS : kind === "lingua_form_builder" ? FORM_MISCONCEPTIONS : kind === "lingua_entry_map" ? ENTRY_MISCONCEPTIONS : kind === "lingua_listening_timeline" ? LISTENING_MISCONCEPTIONS : kind === "lingua_text_reader" ? READING_MISCONCEPTIONS : kind === "lingua_speech_rehearsal" ? SPEECH_MISCONCEPTIONS : REGISTER_MISCONCEPTIONS;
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
      if (JSON.stringify({ ...choice.state, selected: null, display: null, ...(choice.state.composer ? { composerStage: "plan" } : {}) }) !== JSON.stringify({ ...task.state, selected: null, display: null, ...(task.state.composer ? { composerStage: "plan" } : {}) })) ctx.addIssue({ code: "custom", message: "Choices must share the task context" });
    }
  });
  const schema = z.object({
    kind: z.literal(kind), family: z.literal(kind === "lingua_mediation_bridge" ? "lingua-10" : kind === "lingua_composer" ? "lingua-08" : kind === "lingua_script_board" ? "lingua-02" : kind === "lingua_lexical_map" ? "lingua-04" : kind === "lingua_form_builder" ? "lingua-05" : kind === "lingua_entry_map" ? "lingua-01" : kind === "lingua_listening_timeline" ? "lingua-03" : kind === "lingua_text_reader" ? "lingua-07" : kind === "lingua_speech_rehearsal" ? "lingua-06" : "lingua-09"), construct: text,
    beats: z.array(beat).min(2).max(8), guided,
    misconception: z.object({ id: z.enum(misconceptions), prompt: text, state: linguaStateSchema, claimHolds: z.boolean(), feedbackYes: text, feedbackNo: text, reteach: z.array(beat).min(1).max(4), fresh: guided }).strict(),
    bridges: z.array(z.object({ interest: z.enum(["trains", "space", "dinosaurs"]), caption: text }).strict()).max(3).optional(),
  }).strict().superRefine((model, ctx) => {
    const fail = (message: string) => ctx.addIssue({ code: "custom", message });
    if (!model.beats.some(b => b.why)) fail("Key beat needs a reason");
    if (model.misconception.claimHolds !== linguaClaimHolds(model.misconception.state)) fail("Claim must match engine");
    const states = [...model.beats, ...model.misconception.reteach].map(b => b.state).concat(model.guided.state, model.misconception.state, model.misconception.fresh.state, model.guided.choices.map(c => c.state), model.misconception.fresh.choices.map(c => c.state));
    if (states.some(s => kind !== "lingua_register_roleplay" ? s.register !== "not_applicable" : s.register === "not_applicable")) fail("Register must fit the workspace");
    if (states.some(s => kind === "lingua_form_builder" ? !s.form : !!s.form)) fail("Form state must fit the workspace");
    if (states.some(s => kind === "lingua_lexical_map" ? !s.lexical : !!s.lexical)) fail("Lexical state must fit the workspace");
    if (states.some(s => kind === "lingua_script_board" ? !s.script : !!s.script)) fail("Script state must fit the workspace");
    if (states.some(s => kind === "lingua_mediation_bridge" ? !s.mediation : !!s.mediation)) fail("Mediation state must fit the workspace");
    if (states.some(s => kind === "lingua_composer" ? !s.composer : !!s.composer)) fail("Composer state must fit the workspace");
    if (kind === "lingua_composer") {
      const [plan, meaning, form] = model.beats;
      const source = plan?.state.composer;
      if (JSON.stringify(model) !== JSON.stringify(model).normalize("NFC")) fail("Composer copy must remain NFC");
      if (model.beats.length !== 3 || !source || plan?.state.composerStage !== "plan" || meaning?.state.composerStage !== "meaning" || form?.state.composerStage !== "form" || plan?.caption !== composerPlanning(source) || !linguaChoiceSatisfies(meaning!.state) || !linguaChoiceSatisfies(form!.state) || new Set(model.beats.map(b => b.state.composer?.id)).size !== 1) fail("Composer model must plan, revise one meaning issue, then correct form separately on the same model draft");
      if ([model.guided, model.misconception.fresh].some(task => task.state.composerStage !== "plan" || task.choices.some(choice => choice.state.composerStage !== "meaning")) || model.misconception.state.composerStage !== "meaning" || model.misconception.reteach.some(beat => beat.state.composerStage !== "meaning")) fail("Composer handover and reteach must distinguish meaning choices from the model's separate form correction");
    }
    if (kind === "lingua_script_board" && JSON.stringify(model) !== JSON.stringify(model).normalize("NFC")) fail("All script-board strings must be NFC");
    if (states.some(s => kind === "lingua_entry_map" ? !s.entry : !!s.entry)) fail("Entry state must fit the workspace");
    if (states.some(s => kind === "lingua_text_reader" ? !s.reading : !!s.reading)) fail("Reading state must fit the workspace");
    if (states.some(s => kind === "lingua_speech_rehearsal" ? !s.speech : !!s.speech)) fail("Speech rehearsal state must fit the workspace");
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
  return schema as unknown as z.ZodType<Scene<K>>;
}
export const formBuilderModelSchema = linguaSceneSchemaForKind("lingua_form_builder");
export const lexicalMapModelSchema = linguaSceneSchemaForKind("lingua_lexical_map");
export const scriptBoardModelSchema = linguaSceneSchemaForKind("lingua_script_board");
export const mediationBridgeModelSchema = linguaSceneSchemaForKind("lingua_mediation_bridge");
export const composerModelSchema = linguaSceneSchemaForKind("lingua_composer");
export const entryMapModelSchema = linguaSceneSchemaForKind("lingua_entry_map");
export const listeningTimelineModelSchema = linguaSceneSchemaForKind("lingua_listening_timeline");
export const registerRoleplayModelSchema = linguaSceneSchemaForKind("lingua_register_roleplay");
export const textReaderModelSchema = linguaSceneSchemaForKind("lingua_text_reader");
export const speechRehearsalModelSchema = linguaSceneSchemaForKind("lingua_speech_rehearsal");
export const LINGUA_MODEL_SCHEMAS = [mediationBridgeModelSchema, composerModelSchema, scriptBoardModelSchema, lexicalMapModelSchema, formBuilderModelSchema, entryMapModelSchema, listeningTimelineModelSchema, registerRoleplayModelSchema, textReaderModelSchema, speechRehearsalModelSchema] as const;
export const linguaModelSchema = z.union(LINGUA_MODEL_SCHEMAS);
export const linguaTeachingSegmentSchema = z.object({ version: z.literal("teaching-segment/v1"), segmentId: z.string().min(1).max(80), domain: z.literal("world_languages"), model: linguaModelSchema }).strict();
export type LinguaModel = z.infer<typeof linguaModelSchema>;
export type LinguaSegment = z.infer<typeof linguaTeachingSegmentSchema>;
