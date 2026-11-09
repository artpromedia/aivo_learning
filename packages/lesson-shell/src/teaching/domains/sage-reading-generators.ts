import type { TeachingSegment } from "../../teaching-segment.js";
import { SAGE_MEANING_TEXTS, SAGE_READING_TEXTS, sageGradeBand } from "./sage-content-reading.js";
import type { SageState } from "./sage-engine.js";
import type { SageSpec } from "./sage-generators.js";
import { authoredSourceId, phraseGroups, readingPassages, readingQuestion, readingUnits, SAGE_READING_MODES, type SageReadingQuestion } from "./sage-reading-engine.js";
import { sageSceneSchemaForKind } from "./sage-schema.js";

const answerSentence = (answer: string) => /[.!?]$/.test(answer) ? answer : `“${answer}”.`;
const feedbackFor = (question: SageReadingQuestion) => question.why.includes(`“${question.answer}”`) ? question.why : `${answerSentence(question.answer)} ${question.why}`;

export function generateSageReadingSegment(spec: SageSpec, options: { segmentId: string; avoid?: readonly string[] }): TeachingSegment | null {
  if (!(spec.kind in SAGE_READING_MODES)) return null;
  const kind = spec.kind as keyof typeof SAGE_READING_MODES;
  if (!(SAGE_READING_MODES[kind] as readonly string[]).includes(spec.mode)) return null;
  const band = sageGradeBand(spec.grade);
  const pool = kind === "word_meaning" ? SAGE_MEANING_TEXTS.filter((item) => item.band === band && (spec.mode !== "figurative" || item.id !== "rigorous")) : SAGE_READING_TEXTS.filter((item) => item.band === band);
  if (pool.length < 3) return null;
  const start = Math.abs(spec.variant ?? 0) % pool.length;
  const ids = [...pool.slice(start), ...pool.slice(0, start)].map((item) => item.id);
  const makeState = (content: string, reveal = false, authored = false): SageState => {
    const base: SageState = { content, mode: spec.mode, oral: false, reveal, ...(authored ? { authored: true, passages: spec.source!.passages, query: spec.source!.query, sentenceNumbers: spec.source!.sentenceNumbers } : {}) };
    const passages = readingPassages(kind, base);
    const q = readingQuestion(kind, base);
    return { ...base, passages, units: readingUnits(kind, base), highlights: reveal ? q.evidence : [] };
  };
  const unsafe = (value: unknown) => (options.avoid ?? []).some((token) => token && JSON.stringify(value).toLowerCase().includes(token.toLowerCase()));
  const authored = Boolean(spec.source);
  const demo = authored ? authoredSourceId(spec.source!.passages, spec.source!.query, spec.source!.sentenceNumbers) : ids.find((id) => !unsafe(makeState(id)));
  if (!demo) return null;
  const originalMode = spec.mode;
  const transferMode = originalMode === "authored_clue" ? "context_clue" : originalMode === "authored_locate" ? "story_map" : originalMode;
  const transferState = (content: string, reveal = false) => {
    if (!authored) return makeState(content, reveal);
    const value: SageState = { content, mode: transferMode, oral: false, reveal };
    return { ...value, passages: readingPassages(kind, value), units: readingUnits(kind, value), highlights: reveal ? readingQuestion(kind, value).evidence : [] };
  };
  const [guided, fresh] = ids.filter((id) => id !== demo);
  if (!guided || !fresh) return null;
  const demoState = makeState(demo, false, authored);
  const shownState = makeState(demo, true, authored);
  if (unsafe(demoState)) return null;
  const q = readingQuestion(kind, demoState);
  const task = (content: string, id: string) => {
    const state = transferState(content);
    const question = readingQuestion(kind, state);
    const labels = [...new Set(question.alternatives)].filter((label) => label !== question.answer).slice(0, 2);
    const hash = [...`${options.segmentId}:${content}:${id}`].reduce((sum, char) => (Math.imul(sum, 31) + char.charCodeAt(0)) >>> 0, 0);
    const correct = hash % (labels.length + 1);
    labels.splice(correct, 0, question.answer);
    return { id, state, prompt: question.prompt, choices: labels.map((label) => ({ label })), correct, hints: [question.why], right: feedbackFor(question) };
  };
  const title = demoState.passages![0]!.title;
  const beats = [
    { id: "preview", caption: band === "K-2" ? `Read “${title}”. Follow the numbered lines.` : `Read “${title}”. Keep the numbered sentences in view while we check the question.`, state: demoState },
    { id: "question", caption: q.prompt, state: demoState },
    { id: "evidence", caption: `I choose: ${answerSentence(q.answer)} ${band === "K-2" ? "Look at the marked words." : "Trace it back to the highlighted words in the text."}`, why: q.why, state: shownState },
    { id: "reread", caption: `${band === "K-2" ? "Read those words again." : "Reread the quoted words in context."} ${q.why}`, state: shownState },
  ];
  if (kind === "phrase_reader" && spec.mode !== "expression_dialogue") {
    const groups = phraseGroups(demoState.passages![0]!.sentences[0]!);
    beats.splice(1, 2, ...groups.map((group, index) => {
      const state = { ...shownState, phraseIndex: index };
      return { id: `phrase-${index}`, caption: `Read this group: “${group}”${index < groups.length - 1 ? " Pause briefly before the next group." : " Let the ending punctuation close the thought."}`, state: { ...state, highlights: readingQuestion(kind, state).evidence }, ...(index === 0 ? { why: q.why } : {}) };
    }));
  }
  const feedback = feedbackFor(q);
  const model = {
    kind, family: spec.family, mode: spec.mode, grade: spec.grade, construct: "English reading for meaning", textLocked: true,
    beats, guided: task(guided, "guided"),
    misconception: { id: q.misconception, prompt: `${q.prompt} A reader chose: ${answerSentence(q.alternatives[0]!)} Does that fit?`, state: { ...demoState, claim: q.alternatives[0] }, claimHolds: false, feedbackYes: `Not quite. ${feedback}`, feedbackNo: feedback, reteach: [{ id: "repair", caption: feedback, state: shownState }], fresh: task(fresh, "fresh") },
  };
  if (unsafe([...model.beats, ...model.misconception.reteach])) return null;
  const parsed = sageSceneSchemaForKind(kind).safeParse(model);
  if (!parsed.success) return null;
  return { version: "teaching-segment/v1", segmentId: options.segmentId, domain: "reading", model: parsed.data as unknown as TeachingSegment["model"] };
}
