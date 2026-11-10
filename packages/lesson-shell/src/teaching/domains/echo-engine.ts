import { directionFits, directionMessage, semanticFits, sentenceFits, sentenceMessage, listeningFits, listeningMessage, type DirectionState, type SemanticState, type SentenceState, type ListeningState } from "./echo-language-engine.js";
import { conversationMessage, conversationFits, storyMessage, storyFits, type ConversationState, type StoryState } from "./echo-discourse-engine.js";
import { soundMessage, soundFits, contourMessage, contourFits, composerPreview, composerFits, type SoundState, type ContourState, type ComposerState } from "./echo-awareness-engine.js";

export const ECHO_MODEL_KINDS = ["aac_board", "direction_scene", "semantic_map", "sentence_builder", "listening_timeline", "conversation_map", "story_sequence", "sound_contrast", "phrase_contour", "message_composer"] as const;
export type EchoModelKind = typeof ECHO_MODEL_KINDS[number];
export const ECHO_FAMILIES = ["echo-01", "echo-02", "echo-03", "echo-04", "echo-05", "echo-06", "echo-07", "echo-08", "echo-09", "echo-10"] as const;
export type EchoFamilyId = typeof ECHO_FAMILIES[number];
export const AAC_MISCONCEPTIONS = ["spoken_only_counts", "request_vs_comment", "core_word_order", "message_detail_mismatch"] as const;
export type AacMisconception = typeof AAC_MISCONCEPTIONS[number];
export type CommunicationFunction = "request" | "refuse" | "comment" | "question" | "greeting" | "repair";
export interface AacState {
  cells: { id: string; word: string; category: "core" | "fringe" | "social" | "question" }[];
  selected: string[];
  situation: string;
  goal: { function: CommunicationFunction; words: string[] };
}
export function aacMessage(state: AacState): string {
  return state.selected.map(id => state.cells.find(cell => cell.id === id)?.word ?? "").join(" ").trim();
}
export function aacFunction(state: AacState): CommunicationFunction {
  const message = aacMessage(state).toLowerCase();
  if (/^(no|stop|all done|not now)( |$)/.test(message)) return "refuse";
  if (/^(who|what|where|when|why|how|is|can)( |$)/.test(message)) return "question";
  if (/^(hello|hi|goodbye)( |$)/.test(message)) return "greeting";
  if (/^(i mean|not that|let me show)( |$)/.test(message)) return "repair";
  if (/^(want|more|go|help|please|i want|i need)( |$)/.test(message)) return "request";
  return "comment";
}
export function aacFitsGoal(task: AacState, response: AacState): boolean {
  return aacFunction(response) === task.goal.function &&
    aacMessage(response) === task.goal.words.join(" ");
}
interface EchoEngine {
  message: (state: unknown) => string;
  satisfies: (task: unknown, response: unknown) => boolean;
  claim: (state: unknown) => boolean;
}
const ECHO_ENGINES: Partial<Record<EchoModelKind, EchoEngine>> = {
  sound_contrast: { message:s=>soundMessage(s as SoundState), satisfies:(t,r)=>soundFits(t as SoundState,r as SoundState), claim:s=>soundFits(s as SoundState,s as SoundState) },
  phrase_contour: { message:s=>contourMessage(s as ContourState), satisfies:(t,r)=>contourFits(t as ContourState,r as ContourState), claim:s=>contourFits(s as ContourState,s as ContourState) },
  message_composer: { message:s=>composerPreview(s as ComposerState), satisfies:(t,r)=>composerFits(t as ComposerState,r as ComposerState), claim:s=>composerFits(s as ComposerState,s as ComposerState) },
  conversation_map: {
    message: state => conversationMessage(state as ConversationState),
    satisfies: (task, response) => conversationFits(task as ConversationState, response as ConversationState),
    claim: state => conversationFits(state as ConversationState, state as ConversationState),
  },
  story_sequence: {
    message: state => storyMessage(state as StoryState),
    satisfies: (task, response) => storyFits(task as StoryState, response as StoryState),
    claim: state => storyFits(state as StoryState, state as StoryState),
  },
  direction_scene: {
    message: state => directionMessage(state as DirectionState),
    satisfies: (task, response) => directionFits(task as DirectionState, response as DirectionState),
    claim: state => directionFits(state as DirectionState, state as DirectionState),
  },
  semantic_map: {
    message: state => (state as SemanticState).selectedWord ?? "",
    satisfies: (task, response) => semanticFits(task as SemanticState, response as SemanticState),
    claim: state => semanticFits(state as SemanticState, state as SemanticState),
  },
  sentence_builder: {
    message: state => sentenceMessage(state as SentenceState),
    satisfies: (task, response) => sentenceFits(task as SentenceState, response as SentenceState),
    claim: state => sentenceFits(state as SentenceState, state as SentenceState),
  },
  listening_timeline: {
    message: state => listeningMessage(state as ListeningState),
    satisfies: (task, response) => listeningFits(task as ListeningState, response as ListeningState),
    claim: state => listeningFits(state as ListeningState, state as ListeningState),
  },
  aac_board: {
    message: state => aacMessage(state as AacState),
    satisfies: (task, response) => aacFitsGoal(task as AacState, response as AacState),
    claim: state => aacFitsGoal(state as AacState, state as AacState),
  },
};
export function echoMessage(kind: EchoModelKind, state: unknown): string {
  const engine = ECHO_ENGINES[kind];
  if (!engine) throw new Error(`Unsupported Echo engine: ${kind}`);
  return engine.message(state);
}
export function echoChoiceSatisfies(kind: EchoModelKind, task: unknown, choice: { state?: unknown }): boolean {
  return !!choice.state && (ECHO_ENGINES[kind]?.satisfies(task, choice.state) ?? false);
}
export function echoClaimHolds(kind: EchoModelKind, state: unknown): boolean {
  return ECHO_ENGINES[kind]?.claim(state) ?? false;
}
