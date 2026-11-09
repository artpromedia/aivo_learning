import { SAGE_MEANING_TEXTS, SAGE_READING_TEXTS, type SagePassage } from "./sage-content-reading.js";
import type { SageKind, SageState } from "./sage-engine.js";

export const SAGE_READING_MODES = {
  phrase_reader: ["phrasing", "punctuation_prosody", "expression_dialogue", "rereading"],
  word_meaning: ["context_clue", "multiple_meaning", "figurative", "connotation", "word_relationships", "academic_word", "authored_clue"],
  text_evidence: ["literal", "story_map", "retell", "monitor_fixup", "inference", "theme", "character", "point_of_view", "main_idea", "text_structure", "text_features", "technical", "claim_evidence", "author_purpose", "source_credibility", "compare_texts", "synthesis", "strategy_choice", "authored_locate"],
} as const;
export type SageReadingKind = keyof typeof SAGE_READING_MODES;
export interface SageHighlight { passage: number; sentence: number; words?: number[] }
export interface SageReadingQuestion { prompt: string; answer: string; alternatives: string[]; why: string; misconception: string; evidence: SageHighlight[] }

export function phraseGroups(sentence: string): string[] {
  return (sentence.match(/[^,;.!?]+[,;.!?]?/g) ?? []).map((part) => part.trim()).filter(Boolean);
}
export function readingWords(sentence: string): string[] { return sentence.split(/\s+/).filter(Boolean); }
export function authoredSourceId(passages: SagePassage[], query: NonNullable<SageState["query"]>, sentenceNumbers?: number[]): string {
  const hash = [...JSON.stringify({ passages, query, sentenceNumbers })].reduce((sum, char) => (Math.imul(sum, 31) + char.charCodeAt(0)) >>> 0, 0);
  return `authored:${hash.toString(16)}`;
}
export function clueWordIndices(sentence: string, clue: string): number[] {
  const words = readingWords(sentence);
  const target = readingWords(clue.toLowerCase());
  const start = words.findIndex((_, index) => target.every((part, offset) => words[index + offset]?.toLowerCase().replace(/[.,!?;:]$/g, "") === part));
  if (start < 0) throw new Error("Clue is absent from the immutable sentence");
  return target.map((_, index) => start + index);
}
export function readingPassages(kind: SageKind, state: SageState): SagePassage[] {
  if (state.authored) {
    if (!state.passages?.length || state.passages.length !== 1 || !state.query) throw new Error("Missing authored source");
    if (state.content !== authoredSourceId(state.passages, state.query, state.sentenceNumbers)) throw new Error("Authored source fingerprint changed");
    if (state.sentenceNumbers && (state.sentenceNumbers.length !== state.passages[0]!.sentences.length || new Set(state.sentenceNumbers).size !== state.sentenceNumbers.length)) throw new Error("Invalid original sentence anchors");
    return state.passages;
  }
  if (kind === "word_meaning") {
    const entry = SAGE_MEANING_TEXTS.find((item) => item.id === state.content);
    if (!entry) throw new Error("Unknown sense context");
    return [entry.passage];
  }
  const entry = SAGE_READING_TEXTS.find((item) => item.id === state.content);
  if (!entry) throw new Error("Unknown reading text");
  return [entry.passage, ...(["compare_texts", "synthesis"].includes(state.mode) ? [entry.second] : [])];
}

function readingQuestionForText(kind: SageKind, state: SageState): SageReadingQuestion {
  const passages = readingPassages(kind, state);
  if (state.authored) {
    const q = state.query!;
    const sentence = passages[0]!.sentences[q.sentence];
    if (!sentence || !q.words.length || new Set(q.words).size !== q.words.length) throw new Error("Invalid authored span");
    const words = readingWords(sentence);
    if ([...q.words, ...(q.target ?? [])].some((index) => !Number.isInteger(index) || index < 0 || index >= words.length)) throw new Error("Authored span outside source");
    if (q.words.some((index, offset) => offset > 0 && index !== q.words[offset - 1]! + 1)) throw new Error("Quote must be contiguous");
    const answer = q.words.map((index) => words[index]).join(" ");
    const target = (q.target ?? []).map((index) => words[index]).join(" ");
    const alternatives = [...new Set([...(target ? [target] : []), ...words.filter((word, index) => !q.words.includes(index) && /^[A-Za-z]{3,}/.test(word) && !["the", "was", "and", "she", "his", "her", "had", "for"].includes(word.toLowerCase()))])].filter((word) => word !== answer).slice(0, 2);
    const anchor = words.slice(Math.max(0, q.words[0]! - 2), q.words[0]).join(" ");
    return {
      prompt: state.mode === "authored_clue" ? `Which words in this sentence help explain “${target}”?` : `Find “${anchor}” in sentence 1. Which word comes next?`,
      answer, alternatives, misconception: state.mode === "authored_clue" ? "chooses-target-instead-of-clue" : "chooses-character-instead-of-location",
      why: state.mode === "authored_clue" ? `The writer links “${target}” to “${answer}”. Use that surrounding clue before deciding on a meaning.` : `Reread “${anchor} ${answer}”. “${answer}” follows that exact phrase; another word elsewhere in the sentence does not.`,
      evidence: [{ passage: 0, sentence: q.sentence, words: q.words }],
    };
  }
  if (kind === "word_meaning") {
    const entry = SAGE_MEANING_TEXTS.find((item) => item.id === state.content)!;
    const prompts: Record<string, string> = {
      context_clue: `In sentence 1, what does “${entry.word}” mean? Use the nearby clue.`,
      academic_word: `Which meaning of “${entry.word}” fits the reasoning in sentence 1?`,
      multiple_meaning: `“${entry.word}” has two uses here. Which meaning fits sentence 1 rather than sentence 2?`,
      figurative: `In sentence 1, “${entry.word}” is not a physical description. Which meaning fits?`,
      connotation: `Which phrase expresses the favorable judgment carried by “${entry.word}” in sentence 1?`,
      word_relationships: `Which phrase is closest in meaning to “${entry.word}” as used in sentence 1?`,
    };
    if (!prompts[state.mode]) throw new Error("Unsupported sense operation");
    const reasons: Record<string, string> = {
      context_clue: "The surrounding words give a definition clue.", academic_word: "Check the word against the writer's specific reasoning, not a familiar unrelated sense.",
      multiple_meaning: "The same spelling can carry different senses. The second sentence does not define its first use.",
      figurative: "The writer transfers a description to an idea or person; the physical sense does not fit this use.",
      connotation: "This wording favors the idea or person. The contrasting expression reverses that attitude.",
      word_relationships: "A near-synonym preserves this sentence's meaning; its contrasting expression reverses it.",
    };
    return { prompt: prompts[state.mode]!, answer: entry.meaning, alternatives: state.mode === "connotation" ? [entry.opposite, entry.literal] : [entry.literal, entry.opposite], why: `“${entry.clue}” explains “${entry.word}”. ${reasons[state.mode]}`, misconception: state.mode === "figurative" ? "takes-figurative-use-literally" : state.mode === "multiple_meaning" ? "imports-sense-from-other-context" : state.mode === "connotation" ? "reverses-evaluative-attitude" : "ignores-local-context", evidence: [{ passage: 0, sentence: 0, words: clueWordIndices(entry.passage.sentences[0]!, entry.clue) }] };
  }
  const entry = SAGE_READING_TEXTS.find((item) => item.id === state.content)!;
  const s = entry.passage.sentences;
  if (kind === "phrase_reader") {
    const groups = phraseGroups(s[0]!);
    if (state.phraseIndex !== undefined && !groups[state.phraseIndex]) throw new Error("Phrase spotlight outside sentence");
    const phraseStart = state.phraseIndex === undefined ? 0 : groups.slice(0, state.phraseIndex).reduce((sum, group) => sum + readingWords(group).length, 0);
    const phraseWords = state.phraseIndex === undefined ? undefined : readingWords(groups[state.phraseIndex]!).map((_, index) => phraseStart + index);
    const wrong = readingWords(s[0]!).map((word, index) => index === 0 ? `${word} |` : word).join(" ");
    if (state.mode === "expression_dialogue") return { prompt: "Which sentence is a speaker's own spoken opinion, rather than the narrator's report?", answer: s[4]!, alternatives: [s[2]!, s[3]!], why: `Quotation marks frame a voice: ${s[4]} Read it as that speaker's opinion, not as a proven fact.`, misconception: "reads-narration-as-dialogue", evidence: [{ passage: 0, sentence: 4 }] };
    if (!(SAGE_READING_MODES.phrase_reader as readonly string[]).includes(state.mode)) throw new Error("Unsupported fluency operation");
    return { prompt: state.mode === "rereading" ? "Reread sentence 1 for meaning, not speed. Which grouping keeps the clauses together?" : "Which grouping of sentence 1 pauses at its comma without splitting the opening phrase?", answer: groups.join(" | "), alternatives: [wrong, s[0]!], why: `“${groups[0]}” stays together. Pause at the comma, then read the second clause.`, misconception: "splits-opening-phrase", evidence: [{ passage: 0, sentence: 0, ...(phraseWords ? { words: phraseWords } : {}) }] };
  }
  let answerIndex = 1;
  let passageIndex = 0;
  let prompt: string;
  let why: string;
  let misconception = "true-but-irrelevant-detail";
  let alternatives = [s[3]!, s[4]!];
  switch (state.mode) {
    case "literal": case "story_map":
      answerIndex = 0; prompt = "Which sentence states the problem that starts this account?"; why = "The opening sentence establishes the problem. A later result is not the starting problem."; alternatives = [s[2]!, s[3]!]; misconception = "uses-outcome-as-starting-problem"; break;
    case "retell": prompt = `Which event belongs before this result: “${s[2]}”?`; why = "Keep the action before its result. An incidental detail does not explain the event sequence."; break;
    case "monitor_fixup": case "strategy_choice": prompt = "You want to know why the plan changed. Which sentence should you reread?"; why = "Reread the sentence connecting the action to its reason. Rereading an unrelated detail will not repair this gap."; break;
    case "inference": case "character": prompt = `Which sentence best supports this inference: “${entry.inference}”?`; why = "This is an inference, not a quotation. The action provides a reason for it; appearance or preference does not."; break;
    case "theme": prompt = `Which action supports this broader lesson: “${entry.theme}”?`; why = "A theme extends beyond the topic. Link the broader lesson to an action, not an incidental object."; misconception = "confuses-topic-with-theme"; break;
    case "point_of_view": answerIndex = 4; prompt = "Which sentence gives a person's evaluation rather than a neutral report of an event?"; why = "A speaker's preference is a perspective. It does not turn an observed event into a universally shared judgment."; alternatives = [s[2]!, s[3]!]; misconception = "treats-opinion-as-neutral-narration"; break;
    case "main_idea": answerIndex = 5; prompt = "Which sentence connects the problem, response and result into the main idea?"; why = "The main idea connects the important events. A topic or single detail is narrower than the account as a whole."; alternatives = [entry.passage.title, s[3]!]; misconception = "topic-not-main-idea"; break;
    case "text_structure": case "technical": prompt = "Which sentence links an action to its cause, rather than merely describing an object?"; why = "The word because links the action and its reason. This is a causal relationship, not just a list."; break;
    case "text_features": answerIndex = 2; prompt = `Under the heading “${entry.passage.title}”, which sentence reports the outcome?`; why = "Use the heading to locate the account, then find the reported outcome rather than an opinion."; break;
    case "author_purpose": answerIndex = 5; prompt = "Which sentence summarizes what this account explains, rather than expressing personal praise?"; why = "The account explains a change and its result. A quoted compliment does not establish the purpose of the whole account."; break;
    case "claim_evidence": case "source_credibility": answerIndex = 2; prompt = "Which sentence reports an observation that can support a claim, rather than an opinion about quality?"; why = "The reported result is evidence within this account. Personal praise supplies no measurement or observation; wider claims still need checking."; alternatives = [s[4]!, s[3]!]; misconception = "uses-opinion-as-evidence"; break;
    case "compare_texts": case "synthesis": passageIndex = 1; answerIndex = 1; prompt = "Text 1 reports a useful result. Which sentence in Text 2 limits how far that result can be generalized?"; why = `“${s[2]}” is Text 1's local result. Text 2 adds a limit, not a denial.`; alternatives = [entry.second.sentences[0]!, entry.second.sentences[2]!]; misconception = "overgeneralizes-partial-agreement"; break;
    default: throw new Error("Unsupported evidence operation");
  }
  const answer = passages[passageIndex]!.sentences[answerIndex]!;
  return { prompt, answer, alternatives, why, misconception, evidence: [{ passage: passageIndex, sentence: answerIndex }, ... (passageIndex === 1 ? [{ passage: 0, sentence: 2 }] : [])] };
}

export function readingQuestion(kind: SageKind, state: SageState): SageReadingQuestion {
  const q = readingQuestionForText(kind, state);
  const lexical = kind === "word_meaning" ? SAGE_MEANING_TEXTS.find((item) => item.id === state.content) : undefined;
  const text = SAGE_READING_TEXTS.find((item) => item.id === state.content);
  if ((lexical ?? text)?.band !== "K-2") return q;
  if (lexical) {
    const prompts: Record<string, string> = {
      context_clue: `In sentence 1, what does “${lexical.word}” mean?`,
      multiple_meaning: `What does “${lexical.word}” mean in sentence 1, not sentence 2?`,
      figurative: `What does “${lexical.word}” mean in sentence 1? It is not about the object in sentence 2.`,
      connotation: `Which phrase says something good about the person or idea in sentence 1?`,
      word_relationships: `Which phrase means nearly the same as “${lexical.word}” in sentence 1?`,
      academic_word: `Which meaning fits “${lexical.word}” in sentence 1?`,
    };
    return { ...q, prompt: prompts[state.mode]!, why: `“${lexical.clue}” tells us what “${lexical.word}” means here. Sentence 2 uses the same word for a different thing.` };
  }
  if (kind === "phrase_reader") return { ...q,
    prompt: state.mode === "expression_dialogue" ? "Which sentence shows someone talking?" : state.mode === "rereading" ? "Read sentence 1 again. Which pause keeps the words together?" : "Where can you pause at the comma in sentence 1? Keep words that go together.",
    why: state.mode === "expression_dialogue" ? "The marks around the words show someone speaking. Use that person's voice." : "Read the words before the comma together. Pause briefly, then read the next group.",
  };
  const prompts: Record<string, string> = {
    literal: "Which sentence tells the problem?", story_map: "Which sentence tells the problem?",
    retell: `What happened before this: “${text!.passage.sentences[2]}”?`,
    monitor_fixup: "Why did the plan change? Which sentence helps?", strategy_choice: "Why did the plan change? Which sentence should you read again?",
    inference: `Which sentence helps you think this: “${text!.inference}”?`, character: `Which action helps you think this: “${text!.inference}”?`,
    theme: `Which action fits this lesson: “${text!.theme}”?`,
    point_of_view: "Which sentence tells what someone likes best?", main_idea: "Which sentence tells the big idea, not just one small part?",
    text_structure: "Which sentence tells why someone did something?", technical: "Which sentence tells why someone did something?",
    text_features: "Which sentence tells what happened in the end?", author_purpose: "Which sentence tells what the whole page explains?",
    claim_evidence: "Which sentence tells what happened, not just what someone likes?", source_credibility: "Which sentence tells what happened, not just what someone likes?",
    compare_texts: "Text 1 says the plan helped. Which sentence in Text 2 says what the plan did not fix?",
    synthesis: "Text 1 says the plan helped. Which sentence in Text 2 says what the plan did not fix?",
  };
  const why = ["compare_texts", "synthesis"].includes(state.mode) ? "The plan helped in Text 1. Text 2 says what still needed help. Both can be true."
    : ["main_idea", "author_purpose"].includes(state.mode) ? "The big idea joins the problem and how it was fixed. One small detail is not the whole idea."
    : ["literal", "story_map"].includes(state.mode) ? "Start with the problem, not how it ended."
    : state.mode === "point_of_view" ? "Someone says what they like. That does not mean everyone likes it."
    : "Use the words that answer this question. A cap or a favorite thing does not show why the plan worked.";
  return { ...q, prompt: prompts[state.mode]!, why };
}

export function readingUnits(kind: SageKind, state: SageState): string[] {
  const q = readingQuestion(kind, state);
  if (kind === "phrase_reader" && state.mode !== "expression_dialogue") return phraseGroups(readingPassages(kind, state)[0]!.sentences[0]!);
  return q.evidence.map((span) => {
    const sentence = readingPassages(kind, state)[span.passage]!.sentences[span.sentence]!;
    return span.words ? span.words.map((index) => readingWords(sentence)[index]).join(" ") : sentence;
  });
}
