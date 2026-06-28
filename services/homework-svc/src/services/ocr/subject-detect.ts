/**
 * Deterministic subject detection from recognized homework text.
 *
 * Pure functions, no I/O. Scores a block of text against keyword and symbol
 * heuristics for each subject and returns the best match with a normalized
 * confidence. Adapted from the donor's curriculum-term / subject vocabulary,
 * generalized into a transparent scoring model so it is unit-testable.
 *
 * Subjects use this repo's lowercase kebab vocabulary (math / science /
 * language-arts / history) rather than the donor's SCREAMING_CASE enum.
 */

export type Subject = "math" | "science" | "language-arts" | "history";

export interface SubjectScore {
  subject: Subject;
  score: number;
}

export interface SubjectDetection {
  /** Best subject, or undefined when nothing scored above zero. */
  subject?: Subject;
  /** 0..1 share of total score won by the top subject. */
  confidence: number;
  /** Per-subject raw scores, highest first. */
  scores: SubjectScore[];
}

interface SubjectRule {
  subject: Subject;
  /** Whole-word keywords (case-insensitive), each worth `keywordWeight`. */
  keywords: string[];
  /** Character/Unicode symbols whose presence each adds `symbolWeight`. */
  symbols: string[];
  keywordWeight: number;
  symbolWeight: number;
}

const RULES: SubjectRule[] = [
  {
    subject: "math",
    keywords: [
      "solve",
      "equation",
      "fraction",
      "numerator",
      "denominator",
      "integer",
      "polynomial",
      "quadratic",
      "coefficient",
      "factor",
      "simplify",
      "derivative",
      "integral",
      "geometry",
      "algebra",
      "angle",
      "triangle",
      "perimeter",
      "area",
      "volume",
      "sum",
      "product",
      "divide",
      "multiply",
    ],
    symbols: ["=", "+", "×", "÷", "√", "π", "∑", "∫", "≤", "≥", "≠", "^"],
    keywordWeight: 2,
    symbolWeight: 1,
  },
  {
    subject: "science",
    keywords: [
      "hypothesis",
      "experiment",
      "photosynthesis",
      "mitochondria",
      "chromosome",
      "molecule",
      "atom",
      "cell",
      "energy",
      "force",
      "velocity",
      "acceleration",
      "gravity",
      "ecosystem",
      "organism",
      "reaction",
      "element",
      "compound",
      "evaporation",
      "respire",
      "respiration",
      "newton",
      "celsius",
    ],
    symbols: ["°", "→"],
    keywordWeight: 2,
    symbolWeight: 1,
  },
  {
    subject: "language-arts",
    keywords: [
      "metaphor",
      "simile",
      "protagonist",
      "antagonist",
      "alliteration",
      "narrative",
      "paragraph",
      "sentence",
      "noun",
      "verb",
      "adjective",
      "adverb",
      "pronoun",
      "grammar",
      "essay",
      "theme",
      "character",
      "plot",
      "stanza",
      "poem",
      "rhyme",
      "synonym",
      "antonym",
      "punctuation",
    ],
    symbols: [],
    keywordWeight: 2,
    symbolWeight: 0,
  },
  {
    subject: "history",
    keywords: [
      "revolution",
      "renaissance",
      "constitution",
      "democracy",
      "civilization",
      "monarch",
      "empire",
      "treaty",
      "war",
      "century",
      "ancient",
      "colony",
      "independence",
      "dynasty",
      "president",
      "government",
      "republic",
      "amendment",
      "civilizations",
      "medieval",
    ],
    symbols: [],
    keywordWeight: 2,
    symbolWeight: 0,
  },
];

function countWholeWord(text: string, word: string): number {
  // Escape any regex-special chars in the keyword.
  const escaped = word.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const re = new RegExp(`\\b${escaped}\\b`, "gi");
  const matches = text.match(re);
  return matches ? matches.length : 0;
}

/**
 * Score `text` against every subject's heuristics and return the winner.
 *
 * Deterministic and order-stable: ties resolve to the rule declared first
 * (math > science > language-arts > history), which matches the donor's
 * preference for treating ambiguous math/science work as math.
 */
export function detectSubject(text: string): SubjectDetection {
  const scores: SubjectScore[] = RULES.map((rule) => {
    let score = 0;
    for (const kw of rule.keywords) {
      score += countWholeWord(text, kw) * rule.keywordWeight;
    }
    for (const sym of rule.symbols) {
      if (text.includes(sym)) score += rule.symbolWeight;
    }
    return { subject: rule.subject, score };
  });

  // Stable sort by score desc; original order preserved on ties.
  const ranked = scores
    .map((s, i) => ({ s, i }))
    .sort((a, b) => b.s.score - a.s.score || a.i - b.i)
    .map((x) => x.s);

  const total = ranked.reduce((acc, s) => acc + s.score, 0);
  const top = ranked[0];

  if (!top || top.score === 0) {
    return { subject: undefined, confidence: 0, scores: ranked };
  }

  return {
    subject: top.subject,
    confidence: total > 0 ? top.score / total : 0,
    scores: ranked,
  };
}
