import { readingDisplay, readingLabel, readingSupported, type ReadingSource, type ReadingClaim } from "./lingua-reading-engine.js";
import { speechDisplay, speechPlanSatisfies, type SpeechSource, type SpeechPlan } from "./lingua-speech-engine.js";
import { entryDisplay, entrySatisfies, type EntrySource, type EntryMove } from "./lingua-entry-engine.js";
import { formDisplay, formSatisfies, type FormSource, type FormCandidate } from "./lingua-form-engine.js";
import { lexicalDisplay, lexicalSatisfies, type LexicalSource, type LexicalChoice } from "./lingua-lexical-engine.js";
import { scriptDisplay, scriptSatisfies, type ScriptSource, type ScriptChoice } from "./lingua-script-engine.js";
import { composerDisplay, composerSatisfies, type ComposerSource, type ComposerChoice, type ComposerStage } from "./lingua-composer-engine.js";
import { mediationDisplay, mediationSatisfies, type MediationSource, type MediationChoice } from "./lingua-mediation-engine.js";
export const LINGUA_KINDS = ["lingua_entry_map", "lingua_script_board", "lingua_listening_timeline", "lingua_lexical_map", "lingua_form_builder", "lingua_speech_rehearsal", "lingua_text_reader", "lingua_composer", "lingua_register_roleplay", "lingua_mediation_bridge"] as const;
export type LinguaKind = typeof LINGUA_KINDS[number];
export type LinguaFamily = `lingua-${"01" | "02" | "03" | "04" | "05" | "06" | "07" | "08" | "09" | "10"}`;
export const LISTENING_MISCONCEPTIONS = ["detail_from_wrong_line", "guess_without_evidence", "confuses_speakers", "detail_as_main_idea", "reverses_sequence", "ignores_sentence_meaning"] as const;
export type ListeningMisconception = typeof LISTENING_MISCONCEPTIONS[number];
export const REGISTER_MISCONCEPTIONS = ["partner_detail_mismatch", "repair_without_clarification", "copies_partner_info", "wrong_register", "ignores_misunderstanding", "answers_different_question", "overgeneralizes_practice", "invalidates_boundary"] as const;
export type RegisterMisconception = typeof REGISTER_MISCONCEPTIONS[number];
export type LinguaAddress = "tú" | "usted" | "vosotros" | "ustedes";
export type LinguaFunction = "greet" | "share" | "ask" | "repair" | "decline" | "access" | "negotiate" | "explain" | "close";
export interface LinguaMove { address: LinguaAddress; function: LinguaFunction; key: string; value: string; repairOf: number | null; scope: "contextual" | "universal" }
export interface LinguaReply { message: string; move: LinguaMove }
export interface LinguaInteraction {
  simulation: true;
  context: string;
  relationship: string;
  addresses: LinguaAddress[];
  functions: LinguaFunction[];
  selfKnowledge: { key: string; value: string }[];
  partnerKnowledge: { key: string; value: string }[];
  gap: { key: string; mode: "supply" | "ask" | "respond" };
  misunderstanding: { line: number; heard: string } | null;
  alternative: LinguaReply;
}
export interface LinguaLine { speaker: string; text: string; purpose: string; misunderstanding?: boolean }
export interface LinguaOption { message: string; detail: string; value: string; evidence: number | null; move?: LinguaMove; speechPlan?: SpeechPlan; claim?: ReadingClaim; entryMove?: EntryMove; formCandidate?: FormCandidate; lexicalChoice?: LexicalChoice; scriptChoice?: ScriptChoice; composerChoice?: ComposerChoice; mediationChoice?: MediationChoice }
export interface LinguaState {
  lines: LinguaLine[];
  options: LinguaOption[];
  selected: number | null;
  goal: { detail: string; value: string };
  register: LinguaAddress | "not_applicable";
  interaction?: LinguaInteraction;
  reading?: ReadingSource;
  speech?: SpeechSource;
  entry?: EntrySource;
  form?: FormSource;
  lexical?: LexicalSource;
  script?: ScriptSource;
  mediation?: MediationSource;
  composer?: ComposerSource;
  composerStage?: ComposerStage;
  display: { mediation?: ReturnType<typeof mediationDisplay>; composer?: ReturnType<typeof composerDisplay>; script?: ReturnType<typeof scriptDisplay>; lexical?: ReturnType<typeof lexicalDisplay>; form?: ReturnType<typeof formDisplay>; entry?: ReturnType<typeof entryDisplay>; speech?: ReturnType<typeof speechDisplay>; message: string; evidence: string; register: string; reading?: ReturnType<typeof readingDisplay>; interaction?: { simulation: string; context: string; relationship: string; knowledge: string[]; repair: string } };
}
export function linguaDisplay(state: Omit<LinguaState, "display">): LinguaState["display"] {
  const option = state.selected === null ? undefined : state.options[state.selected];
  return {
    message: option ? state.reading ? readingLabel(option) : option.message : "No message selected yet.",
    evidence: state.mediation ? state.mediation.audience.purpose : state.composer ? state.composer.plan.goal : state.script ? state.script.convention : state.lexical ? state.lexical.evidence.map(e => e.span).join("; ") : state.form ? state.form.cue : state.entry ? option ? state.entry.cards[option.entryMove?.card ?? -1]?.text ?? "No environment card cited." : "Inspect the fictional cards before choosing." : state.reading ? option?.claim ? option.claim.spans.map(s => state.reading!.spans[s]?.text ?? "").join(" ") || "No source spans cited." : "Read the original text before choosing a claim." : option ? option.evidence === null ? "No transcript line supports this detail. Treat it as a guess, not an established fact." : state.lines[option.evidence]?.text ?? "" : "Read the full transcript before choosing.",
    register: state.mediation ? "Source-grounded written mediation only; no live outreach, observed interpreting or proficiency assessment." : state.composer ? "Written model revision only; no learner text is generated, collected, sent or assessed." : state.script ? "Written Spanish Latin-script practice; handwriting and speech are not assessed." : state.lexical ? "Written Spanish word-and-meaning practice; no speech is observed or assessed." : state.form ? "Written form-and-meaning practice; speaking is optional and no speech is observed." : state.entry ? "English instructions support learning Spanish. No language level is assigned." : state.speech ? "Written rehearsal with text, AAC or typing; speaking is optional and no speech is observed." : state.reading ? "Read the original text; glosses are optional support." : state.register === "not_applicable" ? "Read the transcript; audio is not required." : `Address in this scene: ${state.interaction?.addresses.join(" / ") ?? state.register}.`,
    ...(state.interaction ? { interaction: {
      simulation: "Simulation only — nothing is sent or purchased.",
      context: state.interaction.context,
      relationship: state.interaction.relationship,
      knowledge: [...state.interaction.selfKnowledge.map(k => `Your fictional role knows — ${k.key}: ${k.value}`), ...state.interaction.partnerKnowledge.map(k => `Partner knows — ${k.key}: ${k.value}`), state.interaction.gap.mode === "ask" ? `Your role needs to ask about: ${state.interaction.gap.key}.` : state.interaction.gap.mode === "respond" ? `Respond using the shared source about: ${state.interaction.gap.key}.` : `Partner needs your role's information about: ${state.interaction.gap.key}.`],
      repair: state.interaction.misunderstanding ? `Partner's line ${state.interaction.misunderstanding.line + 1} contains a misunderstanding: ${state.interaction.misunderstanding.heard}.` : "No misunderstanding is marked in this exchange.",
    } } : {}),
    ...(state.reading ? { reading: readingDisplay(state.reading, option) } : {}),
    ...(state.form ? { form: formDisplay(state.form, option?.formCandidate) } : {}),
    ...(state.lexical ? { lexical: lexicalDisplay(state.lexical, option?.lexicalChoice) } : {}),
    ...(state.script ? { script: scriptDisplay(state.script, option?.scriptChoice) } : {}),
    ...(state.mediation ? { mediation: mediationDisplay(state.mediation, option?.mediationChoice) } : {}),
    ...(state.composer ? { composer: composerDisplay(state.composer, option?.composerChoice, state.composerStage) } : {}),
    ...(state.entry ? { entry: entryDisplay(state.entry) } : {}),
    ...(state.speech ? { speech: speechDisplay(state.speech) } : {}),
  };
}
export function linguaSelect(state: LinguaState, selected: number | null): LinguaState {
  const next: LinguaState = { ...state, selected, ...(state.composer ? { composerStage: selected === null ? "plan" : "meaning" } : {}) };
  return { ...next, display: linguaDisplay(next) };
}
export function linguaChoiceSatisfies(state: LinguaState): boolean {
  const option = state.selected === null ? undefined : state.options[state.selected];
  if (state.mediation) return !!option?.mediationChoice && mediationSatisfies(state.mediation, option.mediationChoice);
  if (state.composer) return !!option?.composerChoice && composerSatisfies(state.composer, option.composerChoice);
  if (state.script) return !!option?.scriptChoice && scriptSatisfies(state.script, option.scriptChoice);
  if (state.lexical) return !!option?.lexicalChoice && lexicalSatisfies(state.lexical, option.lexicalChoice);
  if (state.form) return !!option?.formCandidate && formSatisfies(state.form, option.formCandidate);
  if (state.entry) return !!option?.entryMove && entrySatisfies(state.entry, option.entryMove);
  if (state.speech) return !!option?.speechPlan && speechPlanSatisfies(state.speech, option.speechPlan);
  if (state.interaction) return !!option && linguaEvidenceSupported(state) && !!option.move && linguaMoveSatisfies(state.interaction, option.move);
  return !!option && linguaEvidenceSupported(state) && option.detail === state.goal.detail && option.value === state.goal.value;
}
export function linguaMoveSatisfies(scene: LinguaInteraction, move: LinguaMove): boolean {
  if (!scene.simulation || !scene.addresses.includes(move.address) || !scene.functions.includes(move.function) || move.scope !== "contextual" || move.key !== scene.gap.key) return false;
  if (scene.misunderstanding && (move.function !== "repair" || move.repairOf !== scene.misunderstanding.line)) return false;
  if (!scene.misunderstanding && move.repairOf !== null) return false;
  const self = scene.selfKnowledge.find(k => k.key === scene.gap.key);
  const partner = scene.partnerKnowledge.find(k => k.key === scene.gap.key);
  return scene.gap.mode === "ask" ? !self && !!partner && move.function === "ask" && move.value === "?" : !!self && (scene.gap.mode === "respond" || !partner) && move.value === self.value;
}
export function linguaEvidenceSupported(state: LinguaState): boolean {
  const option = state.selected === null ? undefined : state.options[state.selected];
  if (state.mediation) return !!option?.mediationChoice && mediationSatisfies(state.mediation, option.mediationChoice);
  if (state.composer) return !!option?.composerChoice && composerSatisfies(state.composer, option.composerChoice);
  if (state.script) return !!option?.scriptChoice && scriptSatisfies(state.script, option.scriptChoice);
  if (state.lexical) return !!option?.lexicalChoice && lexicalSatisfies(state.lexical, option.lexicalChoice);
  if (state.reading) return !!option && readingSupported(state.reading, option);
  return !!option && option.evidence !== null && !!state.lines[option.evidence];
}
export function linguaClaimHolds(state: LinguaState): boolean { return linguaChoiceSatisfies(state); }
