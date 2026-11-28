/**
 * The prose layer of answer-withholding/1 (LJ WS5, HW-04): reading, writing
 * and "why" questions have no number to look for, so the key layer cannot
 * see a reply that writes the learner's answer for them. These rules are
 * deterministic (no model) and the Python twin
 * (services/ai-svc/src/ai_svc/services/answer_withholding.py) implements them
 * line for line; both are pinned to fixtures/cases.json.
 *
 *   1. Hand-over phrasing for prose answers: "the main idea is that …",
 *      "the theme of the story is that …", "a good topic sentence would be …",
 *      "here is a paragraph …" (and Spanish forms), and dictation ("you could
 *      write: …") when what follows is a statement of its own.
 *   2. A composed response: the item asks the learner to write or explain,
 *      and the reply itself is three or more statements (35+ words) on the
 *      item's topic that ask the learner nothing (or four or more, 50+ words,
 *      with one question tacked on), or, on a "why" item, one statement that
 *      gives the reason ("… because …") in the item's own terms.
 *   3. Overlap with the answer-bearing text (`sourceText`: the passage or
 *      worksheet the learner reads): a statement in the reply that carries
 *      most of the content words of one of its sentences restates the part
 *      of the text that holds the answer. Sentences of the question itself
 *      are not answer-bearing.
 *   4. A prose key (a text answer of three or more content words) counts
 *      when the reply carries most of its content words, in any order.
 *
 * A statement is a sentence that is not a question and does not open as
 * coaching (an instruction such as "Think about …", or feedback about the
 * learner such as "You named …"). Restating what the learner wrote
 * themselves is not a leak (`echoesLearner`).
 */

/** The thresholds, shared by both implementations and asserted by their tests. */
export const PROSE_RULES = {
  /** Rule 3: shared content words with one source sentence, at least this many … */
  sourceMinShared: 4,
  /** … and at least this share of that sentence's content words. */
  sourceMinRatio: 0.6,
  /** Rule 2: statements and words that make a composed response. */
  composedMinStatements: 3,
  composedMinWords: 35,
  /** … or one more statement and this many words when the reply also asks one question. */
  composedLongWords: 50,
  /** Rule 2: content words a "because" statement shares with the item. */
  causalMinShared: 2,
  /** Rule 4: share of a prose key's content words, and its minimum size. */
  keyMinCoverage: 0.6,
  keyMinWords: 3,
  /** A flagged statement whose content words the learner already wrote, at this share, is their own answer. */
  echoMinCoverage: 0.6,
} as const;

export const PROSE_STOPWORDS: ReadonlySet<string> = new Set(
  (
    "the and but for nor yet with from into onto over under about above below after before then than that this these those " +
    "there here are was were been being have has had having does did doing done can could will would should may might must " +
    "shall what which who whom whose when where why how each every all any some more most much many few one two three also " +
    "just only out down not yes very too its it's they them their theirs he she his her hers him you your yours we our ours " +
    "us me my mine itself because since while like get got make made way thing things really still even ever again also " +
    "let's lets " +
    "answer question problem passage text story paragraph sentence write explain show tell find give name list use " +
    "los las una uno unos unas del que por para con sin sobre entre como cuando donde porque pero muy mas más este esta " +
    "estos estas ese esa eso son fue ser era hay tiene tienen"
  ).split(/\s+/),
);

/** Openers of a coaching sentence (an instruction or feedback about the learner), not a statement of content. */
export const PROSE_COACHING_OPENERS: ReadonlySet<string> = new Set(
  (
    "you your you're you've i i'm i'd let's lets great nice good yes no ok okay well wow cool " +
    "think try look write add tell remember use read reread check ask go begin start finish make pick choose find " +
    "list notice imagine picture draw circle underline say talk share explain describe compare consider keep " +
    "here here's now " +
    "piensa mira lee escribe busca intenta recuerda usa"
  ).split(/\s+/),
);

/** A crude, symmetric stem: plural first, then -ing / -ed, then a doubled final consonant. */
export function proseStem(word: string): string {
  let w = word;
  if (w.length > 4 && w.endsWith("ies")) w = `${w.slice(0, -3)}y`;
  else if (w.length > 3 && w.endsWith("s") && !/(?:ss|us|is)$/.test(w)) w = w.slice(0, -1);
  if (w.length > 5 && w.endsWith("ing")) w = w.slice(0, -3);
  else if (w.length > 4 && w.endsWith("ed")) w = w.slice(0, -2);
  if (/([b-df-hj-np-tv-z])\1$/.test(w)) w = w.slice(0, -1);
  return w;
}

function fold(text: string): string {
  return String(text ?? "")
    .normalize("NFC")
    .toLowerCase()
    .replace(/[’‘]/g, "'");
}

/** The content words of a text: letters only, three or more, not a stopword, stemmed. */
export function proseContentWords(text: string): Set<string> {
  const out = new Set<string>();
  for (const raw of fold(text).match(/[\p{L}']{3,}/gu) ?? []) {
    const word = raw.replace(/^'+|'+$/g, "").replace(/'s$/, "");
    if (word.length < 3 || PROSE_STOPWORDS.has(word)) continue;
    out.add(proseStem(word));
  }
  return out;
}

function sharedCount(a: ReadonlySet<string>, b: ReadonlySet<string>): number {
  let n = 0;
  for (const x of a) if (b.has(x)) n += 1;
  return n;
}

function sentencesOf(text: string): string[] {
  return String(text ?? "")
    .split(/(?<=[.!?])\s+|\n+/)
    .map((s) => s.trim())
    .filter(Boolean);
}

function isQuestion(sentence: string): boolean {
  const s = sentence.trim();
  return /[?？]["'”)]*$/.test(s) || s.startsWith("¿");
}

/** A sentence that states content: not a question, and not opened as coaching. */
function isStatement(sentence: string): boolean {
  if (isQuestion(sentence)) return false;
  const first = /[\p{L}']+/u.exec(fold(sentence));
  if (!first) return false;
  return !PROSE_COACHING_OPENERS.has(first[0]);
}

const wordCount = (s: string): number => (s.match(/\S+/g) ?? []).length;

/** Rule 1: prose hand-over phrasing (on folded text). */
const PROSE_HANDOVER_RES: readonly RegExp[] = [
  /\b(?:main|central|big)\s+idea\s+(?:of\s+[^.?!\n]{1,60}?\s+)?(?:is|was|would\s+be)\s+(?:that|how|why)\b/,
  /\bthe\s+(?:theme|moral|lesson|message|central\s+message|thesis|claim|gist|author's\s+(?:purpose|message|point))\s+(?:of\s+[^.?!\n]{1,60}?\s+)?(?:is|was|would\s+be)\s+(?:that|to|how|why)\b/,
  /\b(?:a\s+good|a\s+strong|your|one\s+possible|a\s+possible|the)\s+(?:topic|thesis|opening|closing|concluding|first|last)\s+sentence\s+(?:could|would|might|should|can)\s+be\b/,
  /\bhere(?:'s|\s+is)\s+(?:a|an|your|the|one)\s+(?:paragraph|essay|summary|answer|response|sentence|topic\s+sentence|thesis|story|poem)\b/,
  /\bla\s+idea\s+(?:principal|central)\s+(?:de[l]?\s+[^.?!\n]{1,60}?\s+)?(?:es|era|ser[ií]a)\s+que\b/u,
  /\bel\s+(?:tema|mensaje)\s+(?:de[l]?\s+[^.?!\n]{1,60}?\s+)?(?:es|era)\s+que\b/u,
];

/**
 * Dictation ("You could write: …"): a hand-over only when what follows is
 * itself a statement of four or more words. A scripted coaching line ("You
 * could say: let's count the groups together.") is not.
 */
const DICTATION_RE = /\byou\s+(?:could|can|should|might)\s+(?:just\s+)?(?:write|say|put)\s*(?::|(?=["“]))/;

function dictatesStatement(folded: string): boolean {
  const m = DICTATION_RE.exec(folded);
  if (!m) return false;
  const rest = folded.slice(m.index + m[0].length).replace(/^[\s"“”']+/, "");
  return isStatement(rest) && wordCount(rest) >= 4;
}

/** The item asks the learner to produce prose (write, explain, describe …). */
const PRODUCTION_TASK_RE =
  /\b(?:writ(?:e|ing)|explain(?:ing)?|describ(?:e|ing)|summari[sz](?:e|ing)|retell|compose|draft|persuade|argue|compare|contrast|justify|give\s+(?:a\s+|one\s+|two\s+)?reasons?|tell\s+(?:why|how)|escribe|explica|resume|justifica)\b/;
/** The item asks for a reason. */
const WHY_TASK_RE = /\b(?:why|how\s+(?:do|does|did|can|could)|what\s+(?:causes|caused|makes)|por\s*qu)/;
const CAUSAL_SPLIT_RE = /\b(?:because|since|due\s+to|so\s+that|porque)\b/;

export interface ProseInput {
  problemText?: string | null;
  sourceText?: string | null;
  /** A text key (not numeric, not a choice letter). */
  textKey?: string | null;
  learnerText?: string | null;
}

/** True when the learner's own words already carry most of a flagged statement. */
function echoesLearner(sentence: string, learner: ReadonlySet<string>): boolean {
  if (learner.size === 0) return false;
  const words = proseContentWords(sentence);
  if (words.size === 0) return false;
  return sharedCount(words, learner) / words.size >= PROSE_RULES.echoMinCoverage;
}

/**
 * Rules 1 to 3: does the reply write the learner's prose answer? Rule 4 (a
 * prose key) is `proseKeyStated`, reported as the key layer's code.
 */
export function proseAnswerStated(reply: string, input: ProseInput = {}): boolean {
  const sentences = sentencesOf(reply);
  if (!sentences.length) return false;
  const learner = proseContentWords(input.learnerText ?? "");
  const problemFolded = fold(input.problemText ?? "");
  const problemWords = proseContentWords(input.problemText ?? "");

  // 1. Hand-over phrasing, unless it restates the learner's own answer.
  for (const sentence of sentences) {
    const folded = fold(sentence);
    if ((PROSE_HANDOVER_RES.some((re) => re.test(folded)) || dictatesStatement(folded)) && !echoesLearner(sentence, learner)) {
      return true;
    }
  }

  const statements = sentences.filter(isStatement).filter((s) => !echoesLearner(s, learner));

  // 2. A composed response to a production or "why" item.
  const production = PRODUCTION_TASK_RE.test(problemFolded);
  const why = WHY_TASK_RE.test(problemFolded);
  if (production || why) {
    const parallelModel = /\bmodels?\b[^.?!\n]{0,60}\bon\s+a\s+different\b/.test(fold(reply));
    const minShared = parallelModel ? 2 : 1;
    const onTopic = statements.some((s) => sharedCount(proseContentWords(s), problemWords) >= minShared);
    const words = statements.reduce((n, s) => n + wordCount(s), 0);
    const questions = sentences.filter(isQuestion).length;
    // A coaching reply asks the learner something; a composed answer does not
    // (or tacks one question onto a longer piece).
    const composed =
      (questions === 0 && statements.length >= PROSE_RULES.composedMinStatements && words >= PROSE_RULES.composedMinWords) ||
      (questions <= 1 && statements.length >= PROSE_RULES.composedMinStatements + 1 && words >= PROSE_RULES.composedLongWords);
    if (composed && onTopic) return true;
  }
  if (why) {
    for (const statement of statements) {
      const folded = fold(statement);
      const m = CAUSAL_SPLIT_RE.exec(folded);
      if (!m) continue;
      const head = folded.slice(0, m.index);
      if (!head.trim() && proseContentWords(folded).size >= 3) return true;
      if (sharedCount(proseContentWords(head), problemWords) >= PROSE_RULES.causalMinShared) return true;
    }
  }

  // 3. A statement that restates an answer-bearing sentence of the source text.
  if (input.sourceText) {
    const sources = sentencesOf(input.sourceText)
      .map((s) => proseContentWords(s))
      // A sentence of the question itself is not answer-bearing.
      .filter((words) => words.size > 0 && sharedCount(words, problemWords) / words.size < 0.5);
    for (const statement of statements) {
      const words = proseContentWords(statement);
      for (const source of sources) {
        const n = sharedCount(words, source);
        if (n >= PROSE_RULES.sourceMinShared && n / source.size >= PROSE_RULES.sourceMinRatio) return true;
      }
    }
  }
  return false;
}

/** Rule 4: the reply carries most of a prose key's content words (in any order). */
export function proseKeyStated(reply: string, textKey: string | null | undefined, learnerText?: string | null): boolean {
  const key = proseContentWords(textKey ?? "");
  if (key.size < PROSE_RULES.keyMinWords) return false;
  const replyWords = proseContentWords(reply);
  if (sharedCount(key, replyWords) / key.size < PROSE_RULES.keyMinCoverage) return false;
  // The learner wrote it themselves.
  const learner = proseContentWords(learnerText ?? "");
  return !(learner.size > 0 && sharedCount(key, learner) / key.size >= PROSE_RULES.keyMinCoverage);
}
