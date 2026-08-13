/**
 * All-Tutors Agentic Program — analyze_writing (tutor: sage, ELA/writing).
 *
 * A fully deterministic, in-process structure analyzer over the learner's
 * OWN drafted text. No network, no model, no clock: the same draft always
 * yields the same analysis, so the tutor's feedback is reproducible.
 *
 * Deliberate simplifications (the tool's schema admits them to the model):
 *   - Sentence segmentation is plain `.`/`!`/`?` splitting. It is NOT
 *     abbreviation-aware ("Dr. Smith" reads as two sentences); learner
 *     drafts at these grade bands rarely contain abbreviations, and a
 *     smarter splitter would trade determinism-audit simplicity for
 *     marginal accuracy.
 *   - Paragraphs are blank-line-separated blocks; a single newline is
 *     treated as a soft wrap, matching plain-text convention.
 *
 * Safety invariant: this is FORMATIVE analysis only. The result carries no
 * numeric score, grade, or level of any kind — findings plus reviewed
 * feedback phrasings, never a score-of-record.
 */
import type { DomainToolContext } from "../tools.js";

export const ANALYZE_WRITING_SCHEMA: {
  description: string;
  parameters: Record<string, unknown>;
} = {
  description:
    "Analyse the structure of the learner's OWN drafted text (defaults to their current response): " +
    "sentence count/length/variety, paragraphs, capitalization and terminal punctuation, transition " +
    "words, evidence markers, and vocabulary signals. Formative only — returns findings and feedback " +
    "phrasings, never a grade or score. Sentence splitting is simple ./!/? segmentation (not abbreviation-aware).",
  parameters: {
    type: "object",
    properties: {
      text: {
        type: "string",
        description:
          "Learner-drafted text to analyse; defaults to the learner's current response. Clipped to 4000 chars.",
      },
      grade_band: {
        type: "string",
        enum: ["pre-k", "k-2", "3-5", "6-8", "9-12"],
        description: "Tunes feedback phrasing only; does not change the measurements.",
      },
    },
    additionalProperties: false,
  },
};

const MAX_TEXT_CHARS = 4_000;
const GRADE_BANDS = new Set(["pre-k", "k-2", "3-5", "6-8", "9-12"]);

// Curated (~25) transition/linking words and phrases, in output order.
// Multi-word phrases must precede their prefixes nowhere — matching is
// per-entry word-boundary search, so order only affects result ordering.
const TRANSITION_WORDS = [
  "first",
  "second",
  "third",
  "next",
  "then",
  "finally",
  "because",
  "however",
  "therefore",
  "although",
  "meanwhile",
  "instead",
  "also",
  "similarly",
  "likewise",
  "furthermore",
  "moreover",
  "consequently",
  "for example",
  "for instance",
  "in addition",
  "in conclusion",
  "in contrast",
  "on the other hand",
  "as a result",
] as const;

// Evidence-of-reasoning markers: overlaps with transitions on purpose —
// "because" is both a connector and a why-signal.
const EVIDENCE_MARKERS = [
  "because",
  "for example",
  "for instance",
  "according to",
  "the text says",
  "this shows",
] as const;

// Small function-word list: only used to keep repeated-word detection off
// words that repeat in any healthy sentence.
const STOPWORDS = new Set([
  "the", "a", "an", "and", "or", "but", "so", "if", "then", "than", "that",
  "this", "these", "those", "is", "are", "was", "were", "be", "been", "being",
  "am", "to", "of", "in", "on", "at", "for", "with", "from", "by", "as", "it",
  "its", "i", "you", "he", "she", "we", "they", "me", "him", "her", "them",
  "us", "my", "your", "his", "our", "their", "not", "no", "do", "does", "did",
  "has", "have", "had", "will", "would", "can", "could", "should", "there",
  "here", "what", "when", "who", "how", "why", "all", "up", "out", "into",
  "about", "very", "just", "got", "get", "went", "said", "one", "two",
]);

const clip = (v: unknown, max = 200): string => String(v ?? "").slice(0, max);

const round = (n: number, places: number): number => {
  const f = 10 ** places;
  return Math.round(n * f) / f;
};

const wordsOf = (s: string): string[] =>
  (s.match(/[A-Za-z0-9'’-]+/g) ?? []).filter((w) => /[A-Za-z0-9]/.test(w));

interface SentenceInfo {
  raw: string;
  wordCount: number;
}

function segmentSentences(text: string): SentenceInfo[] {
  // Segment = run of non-terminal chars + its terminal punctuation (plus
  // trailing closing quotes/brackets), or a final unpunctuated tail.
  const segments = text.match(/[^.!?]+[.!?]+["'”’)\]]*|[^.!?]+$/g) ?? [];
  return segments
    .map((s) => s.trim())
    .filter((s) => /[A-Za-z0-9]/.test(s))
    .map((s) => ({ raw: s, wordCount: wordsOf(s).length }));
}

function varietyBand(wordCounts: number[]): "low" | "moderate" | "high" {
  if (wordCounts.length < 2) return "low";
  const mean = wordCounts.reduce((a, b) => a + b, 0) / wordCounts.length;
  const variance =
    wordCounts.reduce((a, b) => a + (b - mean) ** 2, 0) / wordCounts.length;
  const stddev = Math.sqrt(variance);
  // Bands calibrated for drafts, not essays: <2 words of spread means the
  // sentences all sound alike; >6 means real short/long mixing.
  if (stddev < 2) return "low";
  if (stddev <= 6) return "moderate";
  return "high";
}

function findPhrases(lowerText: string, list: readonly string[]): string[] {
  const found: string[] = [];
  for (const phrase of list) {
    if (new RegExp(`\\b${phrase.replace(/ /g, "\\s+")}\\b`).test(lowerText)) {
      found.push(phrase);
    }
  }
  return found;
}

function topRepeatedWord(text: string): { word: string; count: number } | null {
  const counts = new Map<string, number>();
  for (const raw of wordsOf(text)) {
    const w = raw.toLowerCase().replace(/[’']/g, "'");
    if (w.length < 3 || STOPWORDS.has(w) || !/[a-z]/.test(w)) continue;
    counts.set(w, (counts.get(w) ?? 0) + 1);
  }
  let best: { word: string; count: number } | null = null;
  // Map preserves first-occurrence order, so ties break to the earlier
  // word — deterministic across runs.
  for (const [word, count] of counts) {
    if (count >= 3 && (!best || count > best.count)) best = { word, count };
  }
  return best;
}

type Band = "pre-k" | "k-2" | "3-5" | "6-8" | "9-12" | null;

function buildFeedback(
  band: Band,
  findings: {
    sentenceCount: number;
    capIssues: number;
    capExample: string | null;
    missingTerminal: boolean;
    transitions: string[];
    evidenceMarkers: string[];
    variety: "low" | "moderate" | "high";
    repeated: { word: string; count: number } | null;
  },
): string[] {
  const young = band === "pre-k" || band === "k-2";
  const older = band === "6-8" || band === "9-12";
  const out: string[] = [];

  // Encouragement leads: the learner should hear what worked before what
  // to fix, at every band.
  if (findings.sentenceCount >= 2) {
    out.push(
      young
        ? `You wrote ${findings.sentenceCount} sentences — great job getting your ideas down!`
        : `You wrote ${findings.sentenceCount} complete sentences — a real draft to build on.`,
    );
  } else {
    out.push(
      young
        ? "You got an idea down — let's add another sentence to it!"
        : "You got your idea into a sentence — now let's grow it.",
    );
  }

  if (findings.transitions.length > 0) {
    const first = findings.transitions[0];
    out.push(
      young
        ? `I love how you used "${first}" to join your ideas!`
        : `Linking words like "${first}" connect your ideas well — keep using them.`,
    );
  }

  if (findings.capIssues > 0) {
    const ex = findings.capExample ? ` (like "${findings.capExample}")` : "";
    out.push(
      young
        ? `Let's give ${findings.capIssues} sentence${findings.capIssues === 1 ? "" : "s"} a capital letter at the start${ex}.`
        : `Check sentence starts: ${findings.capIssues} begin${findings.capIssues === 1 ? "s" : ""} with a lowercase letter${ex}.`,
    );
  }

  if (findings.missingTerminal) {
    out.push(
      young
        ? "Your last sentence needs an ending mark — a period, ! or ?"
        : "Give your final sentence an ending mark: . ! or ?",
    );
  }

  if (findings.transitions.length === 0 && findings.sentenceCount >= 3 && !young) {
    out.push('Try a linking word like "because" or "for example" to connect your ideas.');
  }

  if (findings.evidenceMarkers.length > 0 && !young) {
    out.push(`You backed up your thinking with "${findings.evidenceMarkers[0]}" — that is what strong writing does.`);
  }

  if (findings.variety === "low" && findings.sentenceCount >= 3) {
    out.push(
      older
        ? "Your sentences run about the same length — varying short and long adds rhythm."
        : "Try mixing short and long sentences to give your writing rhythm.",
    );
  }

  if (findings.repeated) {
    out.push(
      young
        ? `You used "${findings.repeated.word}" a lot — can you think of another word for it?`
        : `"${findings.repeated.word}" appears ${findings.repeated.count} times — a synonym could keep it fresh.`,
    );
  }

  return out.slice(0, 4).map((f) => clip(f, 200));
}

export function analyzeWriting(
  args: Record<string, unknown>,
  ctx: DomainToolContext,
): Record<string, unknown> {
  if (args.text !== undefined && typeof args.text !== "string") {
    return { error: "text must be a string of the learner's drafted writing" };
  }
  const bandArg = args.grade_band;
  if (bandArg !== undefined && (typeof bandArg !== "string" || !GRADE_BANDS.has(bandArg))) {
    return { error: "grade_band must be one of pre-k, k-2, 3-5, 6-8, 9-12" };
  }
  const band = (typeof bandArg === "string" ? bandArg : null) as Band;

  const source =
    typeof args.text === "string" && args.text.trim()
      ? args.text
      : typeof ctx.observation.learnerResponse === "string"
        ? ctx.observation.learnerResponse
        : "";
  // Silent clip: an over-long paste still gets analysed, on its first 4k.
  const text = source.slice(0, MAX_TEXT_CHARS);
  if (!text.trim()) {
    return {
      error:
        "no learner text to analyse — ask the learner to draft something first, or pass their draft as `text`",
    };
  }

  const sentences = segmentSentences(text);
  if (sentences.length === 0) {
    return { error: "the text contains no readable sentences (no words found)" };
  }

  const allWords = wordsOf(text);
  const wordCounts = sentences.map((s) => s.wordCount);
  const avgLength = round(allWords.length / sentences.length, 1);
  const variety = varietyBand(wordCounts);

  const paragraphs = text
    .replace(/\r\n/g, "\n")
    .split(/\n\s*\n/)
    .filter((p) => /[A-Za-z0-9]/.test(p)).length;

  // Capitalization: the first alphabetic character of each sentence should
  // be uppercase. Sentences opening with a digit or symbol are not flagged.
  const capViolations = sentences.filter((s) => {
    const first = s.raw.match(/[A-Za-z]/)?.[0];
    return first !== undefined && first === first.toLowerCase();
  });
  const capExamples = capViolations.slice(0, 5).map((s) => clip(s.raw, 60));

  // Only the tail of the draft can be missing a terminal mark under this
  // segmentation, so a whole-text end check is exact.
  const missingTerminal = !/[.!?]["'”’)\]]*\s*$/.test(text);

  const lower = text.toLowerCase();
  const transitions = findPhrases(lower, TRANSITION_WORDS).slice(0, 6);
  const evidenceFound = findPhrases(lower, EVIDENCE_MARKERS).slice(0, 4);
  const usesQuotation = /["“”]/.test(text);

  const longWords = allWords.filter((w) => w.replace(/[^A-Za-z]/g, "").length >= 7);
  const longWordRatio = round(longWords.length / allWords.length, 2);
  const repeated = topRepeatedWord(text);

  return {
    sentences: {
      count: sentences.length,
      avg_length_words: avgLength,
      variety,
    },
    paragraphs,
    mechanics: {
      capitalization_issues: {
        count: capViolations.length,
        examples: capExamples,
      },
      missing_terminal_punctuation: missingTerminal,
    },
    transitions_used: transitions,
    evidence: {
      markers_found: evidenceFound,
      uses_quotation: usesQuotation,
    },
    vocabulary: {
      long_word_ratio: longWordRatio,
      top_repeated_word: repeated ? clip(repeated.word, 40) : null,
    },
    feedback: buildFeedback(band, {
      sentenceCount: sentences.length,
      capIssues: capViolations.length,
      capExample: capExamples[0] ? clip(capExamples[0], 40) : null,
      missingTerminal,
      transitions,
      evidenceMarkers: evidenceFound,
      variety,
      repeated,
    }),
  };
}
