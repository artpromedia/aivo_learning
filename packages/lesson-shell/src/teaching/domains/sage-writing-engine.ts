import { SAGE_LETTERS, SAGE_SMALL_LETTERS, SAGE_PLANS, SAGE_PLAN_ROLES, SAGE_SENTENCE_NOTES, type SageStroke } from "./sage-content-writing.js";
import type { SageKind, SageState } from "./sage-engine.js";

export const SAGE_WRITING_MODES = {
  letter_formation: ["stroke_order", "spacing", "keyboarding", "accessible_transcription", "letter_correction"],
  sentence_builder: ["complete_sentence", "capitalization_punctuation", "combining", "expanding", "agreement", "clauses", "usage"],
  writing_planner: ["plan", "narrative", "informational", "procedural", "opinion", "argument", "poetry", "script", "source_use", "source_quote", "source_paraphrase", "source_citation", "functional", "multimodal"],
  revision_lab: ["add_detail", "reorder", "cut_repetition", "combine", "word_choice", "edit_conventions", "feedback_to_revision"],
} as const;
export type SageWritingKind = keyof typeof SAGE_WRITING_MODES;
export interface SageToken { text: string; role: "subject" | "predicate" | "detail"; number?: "singular" | "plural"; finite?: boolean }
export interface SageWritingBoard {
  heading: string; goal?: string; rows: { label: string; text: string }[]; checklist: string[];
  before?: string; after?: string; strokes?: SageStroke[]; tokens?: SageToken[];
  source?: { title: string; quote: string }; changes?: { from: string; to: string }[];
}
export interface SageWritingQuestion { prompt: string; answer: string; alternatives: string[]; why: string; misconception: string }
const SLOT_PURPOSES: Record<string, string[]> = {
  plan: ["states the purpose of the message", "identifies the intended readers", "orders the information around the reader's needs"],
  narrative: ["sets up the story's starting situation", "shows action that changes that situation", "shows the outcome of the action"],
  informational: ["introduces the topic", "explains the idea introduced in the opening", "brings the explanation's important facts together"],
  procedural: ["names what to have ready", "gives the first action before the next step", "continues the procedure after its first action"],
  opinion: ["states a position readers could support", "explains why readers should support the position", "makes the proposed benefit concrete with an example"],
  argument: ["states a debatable position", "provides a reason for that position", "raises a limitation rather than another supporting reason", "responds to the limitation without simply denying it"],
  poetry: ["offers an image rather than a factual explanation", "adds a sound or sound pattern to the image", "turns attention toward a new response or perspective"],
  script: ["establishes where the scene happens", "directs an actor's movement rather than supplying spoken words", "supplies words the character can say"],
  source_use: ["asks what needs to be found out", "records information supplied by the source", "credits where that information came from"],
  functional: ["addresses the intended reader", "states a specific request", "tells the reader what action to take next"],
  multimodal: ["plans a visual that carries relevant information", "explains the planned visual in words", "gives the reader a way to explore that visual"],
};
export function writingIndex(kind: string, state: SageState): number {
  if (!Object.hasOwn(SAGE_WRITING_MODES, kind) || !(SAGE_WRITING_MODES[kind as SageWritingKind] as readonly string[]).includes(state.mode)) throw new Error("Unknown writing operation");
  const match = /^([a-z_]+):([0-3])$/.exec(state.content);
  if (!match || match[1] !== state.mode || (kind !== "writing_planner" && Number(match[2]) > 2)) throw new Error("Unknown writing example");
  return Number(match[2]);
}
export function sentenceComplete(tokens: SageToken[]): boolean {
  return tokens.some((token) => token.role === "subject") && tokens.some((token) => token.role === "predicate" && token.finite);
}
export function revisionDiff(before: string, after: string): { from: string; to: string }[] {
  if (before === after) return [];
  let start = 0;
  while (start < Math.min(before.length, after.length) && before[start] === after[start]) start++;
  let end = 0;
  while (end < Math.min(before.length, after.length) - start && before[before.length - 1 - end] === after[after.length - 1 - end]) end++;
  return [{ from: before.slice(start, before.length - end), to: after.slice(start, after.length - end) }];
}
export function assemblePlan(mode: string, notes: string[]): string {
  const roles = SAGE_PLAN_ROLES[mode.startsWith("source_") ? "source_use" : mode];
  if (!roles || notes.length !== roles.length || notes.some((note) => !note.trim())) throw new Error("Every organizer slot needs a note");
  if (mode.startsWith("source_") && mode !== "source_paraphrase") return `${notes[0]}\nThe practice card states, “${notes[1]!.replace(/^[“]|[”]$/g, "")}”\n${notes[2]}`;
  return notes.join(["poetry", "script", "functional", "multimodal"].includes(mode) || mode.startsWith("source_") ? "\n" : " ");
}
function planner(state: SageState) {
  const index = writingIndex("writing_planner", state);
  const mode = state.mode.startsWith("source_") ? "source_use" : state.mode;
  const entry = SAGE_PLANS[mode]![index]!;
  const notes = [...entry.notes];
  if (state.mode === "source_quote") notes[1] = `“${entry.source!.quote}”`;
  if (state.mode === "source_paraphrase") notes[1] = ["A plant gets water through its roots.", "The openings let water through but stop sand grains that are too large.", "Words spoken aloud may not identify speakers or convey important sounds.", "Sunlight bouncing off the Moon is the light we see."][index]!;
  const roles = SAGE_PLAN_ROLES[mode]!;
  const slot = state.slotIndex ?? (state.mode === "source_citation" ? 2 : 1);
  if (slot < 0 || slot >= roles.length) throw new Error("Organizer slot is outside the plan");
  return { entry, notes, roles, slot };
}
const cap = (text: string) => text[0]!.toUpperCase() + text.slice(1);
const letterFor = (state: SageState) => (state.letterCase === "lower" ? SAGE_SMALL_LETTERS : SAGE_LETTERS)[writingIndex("letter_formation", state)]!;
const letterStyle = (state: SageState) => state.letterCase === "lower" ? "lowercase" : "block capital";
function sentence(state: SageState) {
  const entry = SAGE_SENTENCE_NOTES[writingIndex("sentence_builder", state)]!;
  const action = `${entry.past} ${entry.place}`;
  const whole = `${entry.subject} ${action}.`;
  return { entry, action, whole };
}
export function applyRevision(state: SageState): { before: string; after: string; purpose: string; operation: string } {
  const e = SAGE_SENTENCE_NOTES[writingIndex("revision_lab", state)]!;
  const first = `${e.subject} ${e.past}.`, second = `${e.subject} ${e.other}.`;
  switch (state.mode) {
    case "reorder": return { before: `Later, ${second[0]!.toLowerCase()}${second.slice(1)} First, ${first[0]!.toLowerCase()}${first.slice(1)}`, after: `First, ${first[0]!.toLowerCase()}${first.slice(1)} Later, ${second[0]!.toLowerCase()}${second.slice(1)}`, purpose: "Put the event marked First before the event marked Later.", operation: "Put events in order" };
    case "cut_repetition": return { before: `${first} ${first} ${second}`, after: `${first} ${second}`, purpose: `Keep both different actions, but keep “${first}” only once.`, operation: "Remove an exact repetition" };
    case "combine": return { before: `${first} ${second}`, after: `${e.subject} ${e.past} and ${e.other}.`, purpose: `Keep both actions, “${e.past}” and “${e.other}”, while naming the subject once.`, operation: "Combine related actions" };
    case "word_choice": return { before: `${first} ${second}`, after: `${e.subject} ${e.stronger}. ${second}`, purpose: `“${e.stronger}” makes the first action more precise without changing who acts.`, operation: "Choose a precise verb" };
    case "edit_conventions": return { before: `${e.subject.toLowerCase()} ${e.past}`, after: first, purpose: `Capitalize “${e.subject.split(" ")[0]}” at the beginning and close the statement with a full stop.`, operation: "Edit the sentence boundaries" };
    case "add_detail": case "feedback_to_revision": return { before: `${first} ${second}`, after: `${e.subject} ${e.past} ${e.detail}. ${second}`, purpose: `Add “${e.detail}” to answer where the first action happened.`, operation: state.mode === "feedback_to_revision" ? "Use feedback about place" : "Add a place detail" };
    default: throw new Error("Unknown revision operation");
  }
}
export function writingQuestion(kind: SageKind, state: SageState): SageWritingQuestion {
  const index = writingIndex(kind, state);
  if (kind === "writing_planner") {
    const { entry, notes, roles, slot } = planner(state);
    if (state.mode === "source_paraphrase") return { prompt: `Which note restates the practice card about ${entry.topic} in new words without changing its meaning?`, answer: notes[1]!, alternatives: [entry.source!.quote, notes[0]!], why: `“${notes[1]}” restates the information. Copying “${entry.source!.quote}” would need quotation marks.`, misconception: "copies-source-as-paraphrase" };
    const prompts: Record<string, string[]> = {
      plan: [`The reader note says “${notes[1]}” Which note explains why you are writing?`, `The purpose is “${notes[0]}” Which note identifies who needs this message?`, `To serve the purpose “${notes[0]}”, which note decides what readers need first?`],
      narrative: [`Which opening sets up the situation for this ending: “${notes[2]}”?`, `After “${notes[0]}”, which note shows the character taking action?`, `After “${notes[1]}”, which note shows the outcome rather than restarting the story?`],
      informational: [`Which sentence introduces the topic explained by “${notes[1]}”?`, `Begin “${notes[0]}” Which note explains the idea rather than just naming the topic?`, `After “${notes[1]}”, which note brings the important facts together?`],
      procedural: [`Before “${notes[1]}”, which note says what to have ready?`, `For ${entry.topic}, which step must come before “${notes[2]}”?`, `After “${notes[1]}”, which note gives the next step?`],
      opinion: [`Which opinion could this reason support: “${notes[1]}”?`, `To support “${notes[0]}”, which note explains why readers should agree?`, `Which concrete example shows how this proposal could help: “${notes[0]}”?`],
      argument: [`Which claim could this reason support: “${notes[1]}”?`, `To support “${notes[0]}”, which note gives a reason rather than an objection?`, `Someone supports “${notes[0]}” Which note raises a limitation that needs a response?`, `Given “${notes[2]}”, which response addresses the difficulty rather than ignoring it?`],
      poetry: [`Which image could open a poem with this sound line: “${notes[1]}”?`, `Starting from “${notes[0]}”, which line brings in sound rather than explaining a fact?`, `After the image “${notes[0]}”, which line turns attention toward a new response or perspective?`],
      script: [`Which setting could frame this spoken line: “${notes[2]}”?`, `Before the actor says “${notes[2]}”, which note tells what the actor does?`, `With the stage direction “${notes[1]}”, which line belongs to the character rather than the stage directions?`],
      source_use: [`Which research question could this information help explore: “${entry.source?.quote}”?`, `You are exploring “${notes[0]}” Which note records information from the card, rather than a question or a credit?`, `Which note names the source of this information: “${entry.source?.quote}”?`],
      functional: [`Which greeting would open a request that says “${notes[1]}”?`, `After “${notes[0]}”, which note states what you are asking the reader for?`, `After asking “${notes[1]}”, which note tells the reader what to do next?`],
      multimodal: [`To support the caption “${notes[1]}”, which image plan provides matching information?`, `Given “${notes[0]}”, which caption explains the image rather than telling readers what to do?`, `With the caption “${notes[1]}”, which instruction helps readers explore the planned image?`],
    };
    const mode = state.mode.startsWith("source_") ? "source_use" : state.mode;
    const purpose = SLOT_PURPOSES[mode]![slot]!;
    const prompt = state.mode === "source_quote" ? `The card says “${entry.source!.quote}” Which note keeps those exact words as a quotation?` : state.mode === "source_citation" ? `Which note credits “${entry.source!.title}” without inventing a publication or author?` : prompts[mode]![slot]!;
    return { prompt, answer: notes[slot]!, alternatives: notes.filter((_, i) => i !== slot).slice(0, 2), why: `“${notes[slot]}” ${purpose} in the plan for ${entry.topic}. Moving a different note here would lose that purpose.`, misconception: `swaps-${roles[slot]!.toLowerCase().replace(/ /g, "-")}-role` };
  }
  if (kind === "letter_formation") {
    const letter = letterFor(state);
    if (state.mode === "letter_correction") {
      const [target, original, wrong] = [["cat", "cap", "cot"], ["dog", "dot", "dig"], ["sun", "sum", "sin"]][index]!;
      return { prompt: `The intended word is “${target}”. Which correction changes just the last letter in “${original}”?`, answer: target!, alternatives: [original!, wrong!], why: `“${target}” keeps “${target!.slice(0, -1)}” and changes the last letter from “${original!.at(-1)}” to “${target!.at(-1)}”. Changing the middle letter would not fix the named error.`, misconception: "changes-the-wrong-letter" };
    }
    if (state.mode === "stroke_order") return { prompt: `For this ${letterStyle(state)} ${letter.letter}, which move comes first?`, answer: letter.strokes[0]!.direction, alternatives: [letter.strokes[1]?.direction ?? "Start at the bottom and move up.", "Start at the bottom right and move left."], why: `Begin at the marked start of ${letter.letter}: “${letter.strokes[0]!.direction}” The other move belongs later or travels in the reverse direction.`, misconception: "begins-at-a-later-stroke" };
    if (state.mode === "spacing") { const words = [["I", "see", "a", "cat."], ["We", "read", "a", "book."], ["A", "dog", "can", "run."]][index]!; return { prompt: `Keep these words separate: ${words.join(" • ")} Which message has a space between each word?`, answer: words.join(" "), alternatives: [[words[0] + words[1]!, ...words.slice(2)].join(" "), [...words.slice(0, 2), words[2] + words[3]!].join(" ")], why: `Spaces keep ${words.length} words separate. Joining “${words[0]}” and “${words[1]}” hides a word boundary.`, misconception: "joins-two-written-words" }; }
    if (state.mode === "keyboarding") return { prompt: `On a standard QWERTY keyboard, which home-row key is the ${["left", "right", "left"][index]} ${index === 2 ? "little" : "index"} finger's resting place?`, answer: ["F", "J", "A"][index]!, alternatives: [["J", "A"], ["F", "A"], ["F", "J"]][index]!, why: `The ${index === 2 ? "left little" : index === 0 ? "left index" : "right index"} finger rests on ${["F", "J", "A"][index]} in this conventional layout. Adapt the method if another input setup works better for you.`, misconception: "uses-another-fingers-home-key" };
    return { prompt: ["Which tool turns a spoken message into text you can review?", "Which tool offers words to select before you type every letter?", "Which tool enters letters when you press their keys?"][index]!, answer: ["Speech-to-text", "Word prediction", "Keyboard"][index]!, alternatives: ["Speech-to-text", "Word prediction", "Keyboard"].filter((_, i) => i !== index), why: ["Speech-to-text makes an editable transcript. Reread it because it may not match what you meant to say.", "Word prediction suggests words; the writer chooses and checks the suggestion.", "A keyboard enters the keys you select. It does not require a spoken message."][index]!, misconception: "confuses-input-tool-functions" };
  }
  if (kind === "sentence_builder") {
    const { entry: e, action, whole } = sentence(state);
    switch (state.mode) {
      case "complete_sentence": return { prompt: `Which complete sentence tells who acts and what happens ${e.place}?`, answer: whole, alternatives: [`${e.subject}.`, `${cap(action)}.`], why: `“${e.subject}” names who; “${action}” tells what happens. Either part alone leaves this statement incomplete.`, misconception: "treats-a-fragment-as-a-statement" };
      case "capitalization_punctuation": return { prompt: `Edit “${whole.toLowerCase().slice(0, -1)}” as a complete statement. Which version marks both boundaries?`, answer: whole, alternatives: [whole.toLowerCase(), whole.slice(0, -1)], why: `“${whole[0]}” begins the statement with a capital; the full stop after “${e.place.split(" ").at(-1)}” closes it.`, misconception: "fixes-only-one-sentence-boundary" };
      case "combining": return { prompt: `Combine “${e.subject} ${e.past}.” and “${e.subject} ${e.other}.” Keep both actions and name the subject once.`, answer: `${e.subject} ${e.past} and ${e.other}.`, alternatives: [`${e.subject} ${e.past} ${e.subject.toLowerCase()} ${e.other}.`, `${e.subject} ${e.other}.`], why: `Both statements share “${e.subject}”. The word “and” links “${e.past}” with “${e.other}” without losing either action.`, misconception: "joins-statements-without-a-connector" };
      case "expanding": return { prompt: `Start with “${whole}” Add how the action happened, using “${e.how}”.`, answer: `${e.subject} ${e.past} ${e.how} ${e.place}.`, alternatives: [`The ${e.adjective} ${e.subject.slice(4)} ${action}.`, whole], why: `“${e.how}” describes “${e.past}”. “${e.adjective}” describes the subject instead, so it does not answer how.`, misconception: "adds-detail-to-the-wrong-part" };
      case "agreement": { const verb = e.number === "singular" ? `${e.verb}s` : e.verb; return { prompt: `Keep the present tense. Which verb agrees with “${e.subject}” in this statement?`, answer: `${e.subject} ${verb} ${e.place}.`, alternatives: [`${e.subject} ${e.number === "singular" ? e.verb : `${e.verb}s`} ${e.place}.`, `${e.subject} ${e.number === "singular" ? "are" : "is"} waiting ${e.place}.`], why: `“${e.subject}” is ${e.number}; it takes “${verb}” here. Match the verb to the subject, not a nearby place word.`, misconception: "mismatches-subject-number" }; }
      case "clauses": return { prompt: `Explain why: ${e.subject} ${e.past}. The reason is “${e.reason}”. Which sentence connects the reason with because?`, answer: `${e.subject} ${e.past} because ${e.reason}.`, alternatives: [`${e.subject} ${e.past} although ${e.reason}.`, `Because ${e.reason}.`], why: `“because ${e.reason}” explains “${e.past}”. “Although” signals a contrast; the because-clause alone leaves the statement unfinished.`, misconception: "uses-a-dependent-clause-alone" };
      case "usage": { const owner = e.number === "plural" ? "Their" : "Its", contraction = e.number === "plural" ? "They're" : "It's", expanded = e.number === "plural" ? "They are" : "It is", ending = `${e.possession} is ${index === 0 ? "wet" : index === 1 ? "red" : "above the path"}.`; return { prompt: `The ${e.possession} belongs to ${e.subject.toLowerCase()}. Which sentence uses a possessive word to show that ownership?`, answer: `${owner} ${ending}`, alternatives: [`${contraction} ${ending}`, `${expanded} ${ending}`], why: `“${owner} ${e.possession}” shows ownership. “${contraction}” means “${expanded.toLowerCase()}”, which does not fit before “${e.possession}”.`, misconception: "confuses-possessive-with-contraction" }; }
    }
  }
  if (kind === "revision_lab") {
    const revision = applyRevision(state);
    const misconceptions: Record<string, string> = { add_detail: "adds-an-unrelated-detail", reorder: "keeps-events-out-of-order", cut_repetition: "keeps-an-exact-repetition", combine: "keeps-repeated-subjects", word_choice: "changes-the-wrong-feature", edit_conventions: "leaves-a-boundary-unedited", feedback_to_revision: "ignores-the-place-feedback" };
    const alternative = state.mode === "edit_conventions" ? cap(revision.before) : `${SAGE_SENTENCE_NOTES[index]!.subject} ${SAGE_SENTENCE_NOTES[index]!.past} beside a red chair.`;
    return { prompt: `${revision.purpose} Which revision does that?`, answer: revision.after, alternatives: [revision.before, alternative], why: revision.purpose, misconception: misconceptions[state.mode]! };
  }
  throw new Error("Unknown writing question");
}
function rawWritingBoard(kind: SageKind, state: SageState): SageWritingBoard {
  const index = writingIndex(kind, state), q = writingQuestion(kind, state);
  if (kind === "writing_planner") {
    const { entry, notes, roles } = planner(state);
    return { heading: entry.topic, rows: notes.map((text, i) => ({ label: roles[i]!, text })), after: assemblePlan(state.mode, notes), checklist: roles.map((role, i) => `Reread “${role}”: does your draft include the idea in “${notes[i]}”?`), ...(entry.source ? { source: entry.source } : {}) };
  }
  if (kind === "revision_lab") { const revision = applyRevision(state); return { heading: revision.operation, rows: [{ label: "Revision request", text: revision.purpose }], before: revision.before, after: revision.after, changes: revisionDiff(revision.before, revision.after), checklist: [revision.purpose, "Reread the whole draft to check that the unchanged information still makes sense."] }; }
  if (kind === "sentence_builder") { const { entry, action, whole } = sentence(state); return { heading: "Build a statement", rows: [{ label: "Who", text: entry.subject }, { label: "Action", text: action }], tokens: [{ text: entry.subject, role: "subject", number: entry.number }, { text: action, role: "predicate", finite: true }], before: state.mode === "capitalization_punctuation" ? whole.toLowerCase().slice(0, -1) : whole, after: q.answer, checklist: [q.why] }; }
  return { heading: state.mode === "stroke_order" ? `${cap(letterStyle(state))} ${letterFor(state).letter}` : state.mode === "keyboarding" ? "Conventional QWERTY home row" : state.mode === "spacing" ? "Separate written words" : state.mode === "letter_correction" ? "Fix one letter" : "Choose an input tool", rows: state.mode === "stroke_order" ? letterFor(state).strokes.map((stroke, i) => ({ label: `Move ${i + 1}`, text: stroke.direction })) : [{ label: "Writing move", text: q.answer }, { label: "Check", text: q.why }], ...(state.mode === "stroke_order" ? { strokes: letterFor(state).strokes } : {}), after: q.answer, checklist: [q.why] };
}
export function writingBoard(kind: SageKind, state: SageState): SageWritingBoard { return { ...rawWritingBoard(kind, state), goal: writingQuestion(kind, state).prompt }; }
export function writingDraftSeed(kind: SageKind, state: SageState): string {
  if (kind === "letter_formation") return state.mode === "stroke_order" ? letterFor(state).letter : state.mode === "accessible_transcription" ? "I see a cat." : writingQuestion(kind, state).answer;
  if (kind === "revision_lab") return applyRevision(state).before;
  return kind === "sentence_builder" ? writingQuestion(kind, state).answer : writingBoard(kind, state).after!;
}
export function writingUnits(kind: SageKind, state: SageState): string[] { return writingBoard(kind, state).rows.map((row) => row.text); }
export function writingReasoning(kind: SageKind, state: SageState): [string, string, string] {
  const q = writingQuestion(kind, state), board = writingBoard(kind, state);
  if (kind === "writing_planner") {
    const { notes, roles } = planner(state);
    const mode = state.mode.startsWith("source_") ? "source_use" : state.mode;
    if (state.mode === "source_paraphrase") return [`My research question is “${notes[0]}” I read the practice card before trying new wording.`, `The card says “${board.source!.quote}” I restate it as “${notes[1]}” The wording changes, but the information stays the same.`, `I keep the source credit: “${notes[2]}” A paraphrase still needs attribution; new wording does not make the source my own.`];
    if (mode === "source_use") return [`“${notes[0]}” sets the research question; it is not yet information from a source.`, `I place “${notes[1]!.replace(/^[“]|[”]$/g, "")}” in quotation marks in the draft because these are the practice card's exact words.`, `“${notes[2]}” names the source. I do not invent an author or publication date that the card does not supply.`];
    return [`“${notes[0]}” ${SLOT_PURPOSES[mode]![0]} for ${board.heading}. I put it first rather than beginning with “${roles[1]}”.`, `I add “${notes[1]}” after “${notes[0]}” This note ${SLOT_PURPOSES[mode]![1]}; it moves the plan into connected writing.`, `I reread “${notes.at(-1)}” It ${SLOT_PURPOSES[mode]!.at(-1)}. Using the opening again would omit “${roles.at(-1)}”.`];
  }
  if (kind === "revision_lab") { const r = applyRevision(state); return [`The request is: ${r.purpose} I first reread “${r.before.split(/(?<=\.)\s/)[0]}”`, `I change the draft to “${r.after}” ${r.purpose}`, `I compare “${q.alternatives[0]}” with the revision. Keeping the old wording would leave the requested change undone.`]; }
  if (kind === "letter_formation" && state.mode === "stroke_order") return [`For ${letterStyle(state)} ${letterFor(state).letter}, I find the marked start: “${q.answer}” I follow its direction rather than starting at the finishing place.`, letterFor(state).strokes[1] ? `The next move is “${letterFor(state).strokes[1]!.direction}” I follow the numbered sequence rather than starting over at a different corner.` : "This lowercase l uses one straight move in this model. I stop at the bottom instead of adding a crossbar or dot.", `“${q.alternatives[0]}” would begin ${letterFor(state).strokes[1] ? "with a later move" : "at the finishing place"}. For ${letterStyle(state)} ${letterFor(state).letter}, I return to the first marked start and follow its direction.` ];
  return [q.prompt + ` I start with “${board.before ?? q.answer}”`, `I use “${q.answer}”${/[.!?]$/.test(q.answer) ? "" : "."} ${q.why}`, `“${q.alternatives[0]}” is tempting, but ${q.why[0]!.toLowerCase()}${q.why.slice(1)}`];
}
