import type { TeachingSegment } from "../../teaching-segment.js";
import { SAGE_DECODABLE_SENTENCES, SAGE_MORPHEMES, SAGE_PRINT_TEXTS, SAGE_WORDS } from "./sage-content.js";
import { plainSoundCopy, printWords, sageAnswer, sageMorphemes, sageUnits, sageWord, type SageKind, type SageState } from "./sage-engine.js";
import { sageSceneSchemaForKind, type SageModel } from "./sage-schema.js";
import { generateSageReadingSegment } from "./sage-reading-generators.js";
import { generateSageWritingSegment } from "./sage-writing-generators.js";
import type { SagePassage } from "./sage-content-reading.js";

export interface SageSpec { kind: string; family: string; mode: string; grade?: string; variant?: number; slotIndex?: number; letterCase?: "upper" | "lower"; genre?: "literary" | "informational"; readingMove?: string; source?: { passages: SagePassage[]; query: NonNullable<SageState["query"]>; sentenceNumbers?: number[] } }

function explanation(kind: SageKind, state: SageState): string {
  const answer = sageAnswer(kind, state);
  if (kind === "print_tracker") {
    if (state.mode === "word_boundaries") return `Read “${state.content}” Space separates each word. There are ${answer} words; the full stop is not a word.`;
    if (state.mode === "directionality") return `In this English sentence, start at “${answer}” on the left. Move right, one word at a time.`;
    if (state.mode === "upper_lower") return `The first letter in “${state.content}” has a capital form and a small form. The small form is ${answer}. Its identity stays the same.`;
    if (state.mode === "letter_names") return `The first letter in “${state.content}” is named ${answer}. A letter name is not the same as its sound.`;
    if (state.mode === "book_parts") return `The cover title is “${answer}”. It names the book. “Sage Studio” names the author, not the title. Inside, the page says “${state.content}”`;
    return `Read “${state.content}” The full stop at the end closes the sentence. It is punctuation, not another word.`;
  }
  if (kind === "morpheme_builder") {
    if (state.mode === "syllable_division") return `Read “${state.content}” in spoken chunks: ${answer}. Each syllable has a vowel sound. Blend the chunks back into the whole word.`;
    const entry = sageMorphemes(state.content);
    return `${entry.parts.map((part, i) => `“${part}” means “${entry.meanings[i]}”`).join("; ")}. Together, “${entry.word}” means ${entry.meaning}. Check the whole meaning, not just the first part.`;
  }
  const entry = sageWord(state.content);
  if (state.mode === "decodable_sentence") return `Read “${state.content}” In “${entry.word}”, blend ${entry.phonemes.map((sound) => `/${sound}/`).join(" ")}. Read the whole sentence again. Read “a” and “the” as familiar words.`;
  if (state.mode === "spelling_rule") return `To write more than one ${entry.word.slice(0, -1)}, keep the base spelling and add s: “${entry.word}”. The ending sounds like /${entry.phonemes.at(-1)}/ here. The letter s can spell /s/ or /z/.`;
  if (state.mode === "syllables") return `Say “${entry.word}”: ${entry.syllables.join(" • ")}. Tap once for each spoken chunk. There are ${answer} syllables, not one tap per letter.`;
  if (state.mode === "rhyme") return `Say “${entry.word}” and “${answer}”. Both end in /${entry.rime}/, starting at the vowel. Their first sounds differ, but their endings sound alike. These words rhyme.`;
  if (state.mode === "onset_rime") return `Say “${entry.word}”. Separate the start /${entry.onset}/ from the ending /${entry.rime}/. Join the two spoken parts again: “${entry.word}”.`;
  if (state.mode === "phoneme_substitute") return `Say “${entry.word}”. Keep the ending /${entry.rime}/ and change only the first sound from /${entry.phonemes[0]}/ to /${sageWord(answer).phonemes[0]}/. The new word is “${answer}”.`;
  const sounds = entry.phonemes.map((sound) => `/${sound}/`).join(" • ");
  if (state.oral) return `Say “${entry.word}” slowly: ${sounds}. Move one counter for each sound, then blend the sounds without pauses: “${entry.word}”. There are ${entry.phonemes.length} sounds.`;
  return `In “${entry.word}”, match ${entry.graphemes.map((tile, i) => `“${tile.replace("_", "…")}” to /${entry.phonemes[i]}/`).join(", ")}. Blend the sounds: “${entry.word}”. Count sounds, not letters.`;
}

function prompt(kind: SageKind, state: SageState): string {
  const word = state.content;
  if (kind === "print_tracker") {
    if (state.mode === "letter_names") return `In “${word}”, what is the name of the first letter?`;
    if (state.mode === "upper_lower") return `In “${word}”, which small letter matches the first capital letter?`;
    if (state.mode === "directionality") return `In “${word}”, which word do we read first in English?`;
    if (state.mode === "book_parts") return `Look at the cover and page for “${word}” Which choice names the book rather than its author or a word from the page?`;
    if (state.mode === "punctuation") return `In “${word}”, which mark closes the sentence?`;
    return `How many written words are in “${word}”?`;
  }
  if (kind === "morpheme_builder") return state.mode === "syllable_division" ? `Which spoken chunks make “${word}”?` : `Use all the meaningful parts of “${word}”. What does the whole word mean?`;
  switch (state.mode) {
    case "rhyme": return `Say “${word}”. Which word has the same ending sound, starting at the vowel?`;
    case "syllables": return `Say “${word}”. How many syllables do you hear?`;
    case "onset_rime": return `Say “${word}”. Which split separates its start from its vowel and ending?`;
    case "phoneme_segment": return `Say “${word}” slowly. How many separate sounds do you hear?`;
    case "phoneme_substitute": return `Say “${word}”. Change only the first sound to /${sageWord(sageAnswer(kind, state)).phonemes[0]}/. What word do you make?`;
    case "spelling_rule": return `How do you spell more than one ${word.slice(0, -1)}? Choose the base spelling with its plural ending.`;
    case "decodable_sentence": return `Read “${word}” Which word in that sentence blends ${sageWord(word).phonemes.map((sound) => `/${sound}/`).join(" ")}?`;
    case "encode_cvc": case "encode_pattern": return `Say “${word}” slowly. Which spelling tiles match all its sounds in order?`;
    default: return `Blend ${sageWord(word).phonemes.map((sound) => `/${sound}/`).join(" ")}. Which word do these sounds make?`;
  }
}

function distractors(kind: SageKind, state: SageState): string[] {
  const answer = sageAnswer(kind, state);
  if (kind === "print_tracker") {
    if (state.mode === "word_boundaries") return [String(Number(answer) + 1), String(Number(answer) - 1)];
    if (state.mode === "directionality") return state.content.match(/[A-Za-z]+/g)!.slice(1, 3);
    if (state.mode === "book_parts") return ["Sage Studio", state.content.match(/[A-Za-z]+/g)![1]!];
    if (state.mode === "punctuation") return ["?", "!"];
    return ["B", "D"].map((letter) => state.mode === "upper_lower" ? letter.toLowerCase() : letter);
  }
  if (kind === "morpheme_builder") {
    if (state.mode === "syllable_division") { const word = sageWord(state.content); return [word.word, word.syllables.slice().reverse().join(" • ")]; }
    const entry = sageMorphemes(state.content);
    return [entry.meanings[0]!, ...SAGE_MORPHEMES.filter((item) => item.mode === state.mode && item.word !== entry.word).map((item) => item.meaning)].filter((label) => label !== answer).slice(0, 2);
  }
  const entry = sageWord(state.content);
  switch (state.mode) {
    case "syllables": case "phoneme_segment": return [String(Number(answer) + 1), String(Math.max(1, Number(answer) - 1))];
    case "rhyme": return [SAGE_WORDS.find((item) => item.phonemes[0] === entry.phonemes[0] && item.rime !== entry.rime)!.word, ...SAGE_WORDS.filter((item) => item.pattern === "cvc" && item.rime !== entry.rime).map((item) => item.word)].slice(0, 2);
    case "phoneme_substitute": return [entry.word, ...SAGE_WORDS.filter((item) => item.pattern === "cvc" && item.rime !== entry.rime).map((item) => item.word)].slice(0, 2);
    case "onset_rime": return [entry.word, `/${entry.rime}/ • /${entry.onset}/`];
    case "encode_cvc": case "encode_pattern": case "spelling_rule": return SAGE_WORDS.filter((item) => item.word !== entry.word && item.pattern === entry.pattern).slice(0, 2).map((item) => item.graphemes.map((tile) => tile.replace("_", "…")).join(" • "));
    default: return [...SAGE_WORDS.filter((item) => item.word !== answer && item.phonemes[0] === entry.phonemes[0]), ...SAGE_WORDS.filter((item) => item.word !== answer && item.pattern === entry.pattern)].map((item) => item.word).slice(0, 2);
  }
}

function keyReason(kind: SageKind, state: SageState): string {
  if (kind === "morpheme_builder") return state.mode === "syllable_division"
    ? "A syllable has a vowel sound. A spoken chunk is not always a meaningful word part."
    : "Use every meaningful part, then check that the whole word makes sense. One part alone cannot explain the whole word.";
  if (kind === "print_tracker") {
    if (state.mode === "word_boundaries") return "A space separates words. The full stop closes the sentence; it does not add a word.";
    if (state.mode === "directionality") return "This English line runs from left to right. The first word is on the left, not the right.";
    if (state.mode === "book_parts") return "A title names the book. The author's name tells who wrote it.";
    if (state.mode === "punctuation") return "A full stop shows the end of a statement. It is not a letter or another word.";
    return "A letter keeps its identity across capital and small forms. Its name and its sound are different things.";
  }
  const entry = sageWord(state.content);
  const pair = entry.graphemes.findIndex((tile) => tile.length > 1);
  if (state.mode === "silent_e") {
    const tile = entry.graphemes[pair]!;
    return `The final e works with ${tile[0]} to spell /${entry.phonemes[pair]}/. The e has no extra sound of its own.`;
  }
  if (["digraph", "vowel_team", "r_controlled"].includes(state.mode)) return `In “${entry.word}”, ${entry.graphemes[pair]} spells /${entry.phonemes[pair]}/ together. Count that spelling as one sound, not one sound per letter.`;
  if (state.mode === "blend_cluster") return `The first two sounds, /${entry.phonemes[0]}/ and /${entry.phonemes[1]}/, both remain in the blend. Do not drop either sound.`;
  if (state.mode === "rhyme") return "Compare the ending from the vowel onward. Matching first sounds does not make words rhyme.";
  if (state.mode === "onset_rime") return "Keep the vowel with the ending. The start and ending join to make one spoken word.";
  if (state.mode === "phoneme_substitute") return "Change only the named sound. Keeping the other sounds in place makes this a sound swap, not a different whole word.";
  if (state.mode === "syllables") return "Tap once for each spoken chunk, not for each letter or each separate sound.";
  if (state.mode === "spelling_rule") return "The plural ending adds meaning. Keep the base spelling even when the ending s sounds like /z/.";
  return "Keep the sounds in order. A counter stands for a sound; a spelling can use more than one letter.";
}

function workedBeats(kind: SageKind, content: string, makeState: (content: string, reveal?: boolean) => SageState): SageModel["beats"] {
  const value = makeState(content, true);
  const why = keyReason(kind, value);
  const first = { id: "notice", caption: kind === "sound_boxes" ? `Say “${content}”. Listen to its parts before trying a new word.` : `Look closely: “${content}” Follow each part before trying a new example.`, state: makeState(content) };
  const steps: SageModel["beats"] = [first];
  let captions: string[];
  if (kind === "print_tracker" && ["word_boundaries", "directionality"].includes(value.mode)) {
    const words = printWords(content);
    captions = words.map((word, index) => `Read “${word}”. ${index + 1} ${index === 0 ? "word so far" : "words so far"}.${index < words.length - 1 ? ` Move right, across the space, to “${words[index + 1]}”.` : " The full stop closes the sentence."}`);
  } else if (kind === "morpheme_builder" && value.mode !== "syllable_division") {
    const entry = sageMorphemes(content);
    captions = entry.parts.map((part, index) => `In “${content}”, “${part}” means “${entry.meanings[index]}”. Keep this meaning as we join the parts.`);
  } else if (kind === "sound_boxes" && !["rhyme", "phoneme_substitute", "decodable_sentence", "spelling_rule"].includes(value.mode)) {
    const entry = sageWord(content);
    if (value.mode === "syllables") captions = entry.syllables.map((part, index) => `Say “${part}”. Tap once for this spoken chunk. ${index + 1} ${index === 0 ? "syllable so far" : "syllables so far"}.`);
    else if (value.mode === "onset_rime") captions = [`Say the start, /${entry.onset}/. Keep the ending ready.`, `Now say the ending, /${entry.rime}/. Join /${entry.onset}/ and /${entry.rime}/: “${content}”.`];
    else {
      const groups = entry.phonemes.length > 6 ? 2 : 1;
      for (let index = 0; index < entry.phonemes.length; index += groups) {
        const end = Math.min(index + groups, entry.phonemes.length);
        const sounds = entry.phonemes.slice(index, end).map((sound) => `/${sound}/`).join(" then ");
        const tiles = entry.graphemes.slice(index, end).map((tile) => `“${tile.replace("_", "…")}”`).join(" then ");
        steps.push({ id: `part-${index}`, caption: value.oral ? `Say ${sounds}. Move ${groups === 1 ? "one counter" : "a counter for each sound"}. We have heard ${end} ${end === 1 ? "sound" : "sounds"} so far.` : `Say ${sounds}. Match ${groups === 1 ? "that sound to" : "those sounds to"} ${tiles}. Keep the sounds in this order.`, ...(index === 0 ? { why } : {}), state: { ...value, focusIndex: end - 1, ...(value.oral ? { visibleUnits: end } : {}) } });
      }
      steps.push({ id: "blend", caption: explanation(kind, value), state: value });
      return steps;
    }
  } else captions = [explanation(kind, value)];
  for (const [index, caption] of captions.entries()) steps.push({ id: `part-${index}`, caption, ...(index === 0 ? { why } : {}), state: { ...value, focusIndex: Math.min(index, value.units!.length - 1), ...(value.oral ? { visibleUnits: Math.min(index + 1, value.units!.length) } : {}) } });
  steps.push({ id: "reread", caption: explanation(kind, value), state: value });
  return steps;
}

export function generateSageSegment(spec: SageSpec, options: { segmentId: string; avoid?: readonly string[] }): TeachingSegment | null {
  if (["letter_formation", "sentence_builder", "writing_planner", "revision_lab"].includes(spec.kind)) return generateSageWritingSegment(spec, options);
  if (["phrase_reader", "word_meaning", "text_evidence"].includes(spec.kind)) {
    try { return generateSageReadingSegment(spec, options); } catch { return null; }
  }
  if (!["sound_boxes", "print_tracker", "morpheme_builder"].includes(spec.kind)) return null;
  const kind = spec.kind as SageKind;
  let pool: string[];
  if (kind === "print_tracker") pool = [...SAGE_PRINT_TEXTS];
  else if (kind === "morpheme_builder") pool = spec.mode === "syllable_division" ? SAGE_WORDS.filter((entry) => entry.pattern === "syllables").map((entry) => entry.word) : SAGE_MORPHEMES.filter((entry) => entry.mode === spec.mode).map((entry) => entry.word);
  else {
    const pattern = ["digraph", "blend_cluster", "silent_e", "vowel_team", "r_controlled"].includes(spec.mode) ? spec.mode : spec.mode === "syllables" ? "syllables" : spec.mode === "spelling_rule" ? "plural" : spec.mode === "encode_pattern" ? Number(spec.grade) >= 6 ? "academic" : "digraph" : "cvc";
    pool = SAGE_WORDS.filter((entry) => entry.pattern === pattern).map((entry) => entry.word);
    if (["rhyme", "phoneme_substitute"].includes(spec.mode)) pool = ["cat", "dog", "hen", "sun"];
    if (spec.mode === "onset_rime") pool = ["cat", "dog", "hen", "sun"];
    if (spec.mode === "decodable_sentence") pool = SAGE_DECODABLE_SENTENCES.map((entry) => entry.text);
  }
  const state = (content: string, reveal = false): SageState => {
    const value: SageState = { content, mode: spec.mode, oral: spec.family === "READ-01", reveal };
    return { ...value, units: sageUnits(kind, value), ...(kind === "sound_boxes" ? { sounds: sageWord(content).phonemes } : {}) };
  };
  const safe = pool.filter((content) => !(options.avoid ?? []).some((token) => token && explanation(kind, state(content)).toLowerCase().includes(token.toLowerCase())));
  if (!safe.length || pool.length < 3) return null;
  const demo = safe[0]!;
  const [guidedContent, freshContent] = pool.filter((content) => content !== demo);
  if (!guidedContent || !freshContent) return null;
  const task = (content: string, id: string) => {
    const value = state(content);
    const answer = sageAnswer(kind, value);
    const alternatives = [...new Set(distractors(kind, value))].filter((label) => label !== answer).slice(0, 2);
    const hash = [...`${options.segmentId}:${id}:${content}`].reduce((sum, char) => (Math.imul(sum, 31) + char.charCodeAt(0)) >>> 0, 0);
    const correct = hash % (alternatives.length + 1);
    const labels = alternatives.slice();
    labels.splice(correct, 0, answer);
    return { id, prompt: prompt(kind, value), state: value, choices: labels.map((label) => ({ label: label.replaceAll("_", "…") })), correct, hints: [explanation(kind, value)], right: explanation(kind, value) };
  };
  const claim = distractors(kind, state(demo))[0]!;
  const namedMisconception = kind === "print_tracker"
    ? ({ word_boundaries: "counts-punctuation-as-word", directionality: "starts-inside-sentence", book_parts: "uses-author-as-title", punctuation: "uses-question-mark-for-statement", letter_names: "confuses-letter-name", upper_lower: "changes-letter-identity" } as Record<string, string>)[spec.mode]!
    : kind === "morpheme_builder" ? spec.mode === "syllable_division" ? "keeps-chunks-unsplit" : "uses-only-one-part"
    : ({ rhyme: "matches-first-sound-not-rime", syllables: "adds-extra-syllable", onset_rime: "keeps-word-unsplit", phoneme_segment: "adds-extra-sound", phoneme_substitute: "keeps-original-sound", encode_cvc: "changes-spelling-sounds", encode_pattern: "changes-spelling-sounds", spelling_rule: "changes-base-spelling" } as Record<string, string>)[spec.mode] ?? "guesses-from-first-sound";
  const feedback = explanation(kind, state(demo));
  const model = {
    kind, family: spec.family, mode: spec.mode, grade: spec.grade, construct: "English word and print study", textLocked: true,
    beats: workedBeats(kind, demo, state),
    guided: task(guidedContent, "guided"),
    misconception: { id: namedMisconception, prompt: `For “${demo}”, someone chose “${claim}” for this question: ${prompt(kind, state(demo))} Does that choice fit?`, state: { ...state(demo), claim }, claimHolds: false, feedbackYes: `Not quite. ${feedback}`, feedbackNo: `You noticed a mismatch. ${feedback}`, reteach: [{ id: "repair", caption: feedback, state: state(demo, true) }], fresh: task(freshContent, "fresh") },
  };
  if (!spec.grade || !Number.isFinite(Number(spec.grade)) || Number(spec.grade) <= 2) {
    for (const beat of [...model.beats, ...model.misconception.reteach]) {
      beat.caption = plainSoundCopy(beat.caption);
      if ("why" in beat && typeof beat.why === "string") beat.why = plainSoundCopy(beat.why);
    }
    for (const item of [model.guided, model.misconception.fresh]) {
      item.prompt = plainSoundCopy(item.prompt);
      item.right = plainSoundCopy(item.right);
      item.hints = item.hints.map(plainSoundCopy);
    }
    model.misconception.prompt = plainSoundCopy(model.misconception.prompt);
    model.misconception.feedbackYes = plainSoundCopy(model.misconception.feedbackYes);
    model.misconception.feedbackNo = plainSoundCopy(model.misconception.feedbackNo);
  }
  const demonstration = JSON.stringify([...model.beats, ...model.misconception.reteach]).toLowerCase();
  if ((options.avoid ?? []).some((token) => token && demonstration.includes(token.toLowerCase()))) return null;
  const parsed = sageSceneSchemaForKind(kind).safeParse(model);
  if (!parsed.success) return null;
  return { version: "teaching-segment/v1", segmentId: options.segmentId, domain: spec.family.startsWith("WRITE") ? "writing" : "reading", model: parsed.data as unknown as TeachingSegment["model"] };
}

export function sageModel(segment: TeachingSegment): SageModel { return segment.model as unknown as SageModel; }
