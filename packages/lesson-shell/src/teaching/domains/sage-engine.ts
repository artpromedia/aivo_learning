import { SAGE_DECODABLE_SENTENCES, SAGE_MORPHEMES, SAGE_WORDS } from "./sage-content.js";
import { readingQuestion, readingUnits, type SageHighlight } from "./sage-reading-engine.js";
import type { SagePassage } from "./sage-content-reading.js";
import { writingQuestion, writingUnits, type SageWritingBoard } from "./sage-writing-engine.js";

export const SAGE_KINDS = ["sound_boxes", "print_tracker", "morpheme_builder", "phrase_reader", "word_meaning", "text_evidence", "letter_formation", "sentence_builder", "writing_planner", "revision_lab"] as const;
export type SageKind = typeof SAGE_KINDS[number];
export interface SageState {
  content: string;
  mode: string;
  oral?: boolean;
  reveal?: boolean;
  claim?: string;
  units?: string[];
  sounds?: string[];
  focusIndex?: number;
  visibleUnits?: number;
  passages?: SagePassage[];
  highlights?: SageHighlight[];
  authored?: boolean;
  query?: { sentence: number; words: number[]; target?: number[] };
  sentenceNumbers?: number[];
  phraseIndex?: number;
  readingMove?: string;
  genre?: "literary" | "informational";
  slotIndex?: number;
  board?: SageWritingBoard;
  letterCase?: "upper" | "lower";
}

export function sageWord(content: string) {
  const target = SAGE_DECODABLE_SENTENCES.find((entry) => entry.text === content)?.target ?? content;
  const found = SAGE_WORDS.find((entry) => entry.word === target);
  if (!found) throw new Error(`Unknown English lexicon entry: ${content}`);
  return found;
}
export function sageMorphemes(content: string) {
  const found = SAGE_MORPHEMES.find((entry) => entry.word === content);
  if (!found) throw new Error(`Unknown English morpheme entry: ${content}`);
  return found;
}
export function printWords(text: string): string[] { return text.match(/[A-Za-z]+(?:'[A-Za-z]+)?/g) ?? []; }
export function printLetters(text: string): string[] { return text.match(/[A-Za-z]/g) ?? []; }
export function validConstruction(parts: readonly string[]): boolean {
  return SAGE_MORPHEMES.some((entry) => entry.parts.join("|") === parts.join("|"));
}
export function sageAnswer(kind: SageKind, state: SageState): string {
  if (["letter_formation", "sentence_builder", "writing_planner", "revision_lab"].includes(kind)) return writingQuestion(kind, state).answer;
  if (["phrase_reader", "word_meaning", "text_evidence"].includes(kind)) return readingQuestion(kind, state).answer;
  if (kind === "sound_boxes") {
    const word = sageWord(state.content);
    switch (state.mode) {
      case "rhyme": case "phoneme_substitute": {
        const match = SAGE_WORDS.find((entry) => entry.word !== word.word && entry.rime === word.rime);
        if (!match) throw new Error("No reviewed sound contrast for this word");
        return match.word;
      }
      case "syllables": return String(word.syllables.length);
      case "onset_rime": return `/${word.onset}/ • /${word.rime}/`;
      case "phoneme_segment": return String(word.phonemes.length);
      case "phoneme_blend": return word.word;
      case "encode_cvc": case "encode_pattern": case "spelling_rule": return word.graphemes.map((tile) => tile.replace("_", "…")).join(" • ");
      default: return word.word;
    }
  }
  if (kind === "print_tracker") {
    switch (state.mode) {
      case "letter_names": return printLetters(state.content)[0]!.toUpperCase();
      case "upper_lower": return printLetters(state.content)[0]!.toLowerCase();
      case "directionality": return printWords(state.content)[0]!;
      case "punctuation": return state.content.at(-1)!;
      case "book_parts": return SAGE_DECODABLE_SENTENCES.find((entry) => entry.text === state.content)!.title;
      default: return String(printWords(state.content).length);
    }
  }
  if (state.mode === "syllable_division") return sageWord(state.content).syllables.join(" • ");
  return sageMorphemes(state.content).meaning;
}
export function sageClaimHolds(kind: SageKind, state: SageState): boolean {
  return state.claim === sageAnswer(kind, state);
}
export function sageUnits(kind: SageKind, state: SageState): string[] {
  if (["letter_formation", "sentence_builder", "writing_planner", "revision_lab"].includes(kind)) return writingUnits(kind, state);
  if (["phrase_reader", "word_meaning", "text_evidence"].includes(kind)) return readingUnits(kind, state);
  if (kind === "sound_boxes") {
    const entry = sageWord(state.content);
    if (state.oral) {
      const parts = state.mode === "syllables" ? entry.syllables : ["rhyme", "onset_rime"].includes(state.mode) ? [entry.onset, entry.rime] : entry.phonemes;
      return parts.map(() => "●");
    }
    return entry.graphemes.map((tile) => tile.replace("_", "…"));
  }
  if (kind === "print_tracker") {
    if (["letter_names", "upper_lower"].includes(state.mode)) {
      const letter = printLetters(state.content)[0]!;
      return [letter.toUpperCase(), letter.toLowerCase()];
    }
    return state.mode === "book_parts" ? [SAGE_DECODABLE_SENTENCES.find((entry) => entry.text === state.content)!.title, "Sage Studio"] : printWords(state.content);
  }
  return state.mode === "syllable_division" ? sageWord(state.content).syllables : sageMorphemes(state.content).parts;
}

export function plainSoundCopy(text: string): string {
  const introduced = new Set<string>();
  return text.replace(/\/([^/\n]+)\//g, (match, sound: string) => {
    if (introduced.has(sound)) return match;
    introduced.add(sound);
    for (const entry of SAGE_WORDS) {
      const index = entry.phonemes.indexOf(sound);
      if (index >= 0) return `${match} (“${entry.graphemes[index]!.replace("_", "…")} in ${entry.word}”)`;
      if (entry.rime === sound) return `${match} (“${entry.graphemes.slice(1).join("")} in ${entry.word}”)`;
    }
    throw new Error("Missing plain sound cue");
  });
}
