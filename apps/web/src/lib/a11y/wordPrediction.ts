/**
 * Deterministic, offline-first word prediction for learner typed answers (AT7 / AG5).
 *
 * Works with zero network calls and zero PII: blends a high-frequency school &
 * everyday core vocabulary with optional context tokens from the current prompt
 * or choices, supporting both prefix completion (mid-word) and next-word
 * suggestions (after a trailing space).
 */

export const CORE_WORD_BANK: readonly string[] = [
  "the", "and", "to", "a", "in", "is", "it", "you", "that", "he",
  "was", "for", "on", "are", "with", "as", "I", "his", "they", "be",
  "at", "one", "have", "this", "from", "or", "had", "by", "word", "but",
  "what", "some", "we", "can", "out", "other", "were", "all", "there", "when",
  "up", "use", "your", "how", "said", "an", "each", "she", "which", "do",
  "their", "time", "if", "will", "way", "about", "many", "then", "them", "write",
  "would", "like", "so", "these", "her", "long", "make", "thing", "see", "him",
  "two", "has", "look", "more", "day", "could", "go", "come", "did", "number",
  "sound", "no", "most", "people", "my", "over", "know", "water", "than", "call",
  "first", "who", "may", "down", "side", "been", "now", "find", "because", "think",
  "answer", "equal", "equals", "plus", "minus", "times", "divide", "half", "third",
  "quarter", "fraction", "percent", "sum", "difference", "product", "greater", "less",
  "bigger", "smaller", "same", "different", "next", "before", "after", "first", "last",
  "yes", "help", "please", "stop", "more", "done", "break", "need", "want", "feel",
  "read", "story", "main", "idea", "character", "setting", "problem", "solution",
  "sentence", "paragraph", "evidence", "detail", "explain", "compare", "contrast",
  "cause", "effect", "plant", "animal", "energy", "force", "motion", "matter",
  "solid", "liquid", "gas", "earth", "weather", "climate", "habitat", "system",
  "triangle", "square", "circle", "rectangle", "angle", "area", "perimeter", "volume",
  "hundred", "thousand", "ten", "zero", "three", "four", "five", "six", "seven",
  "eight", "nine", "twenty", "thirty", "forty", "fifty",
];

const NEXT_WORD_FOLLOWUPS: Readonly<Record<string, readonly string[]>> = {
  i: ["think", "know", "need", "want", "see", "can"],
  the: ["answer", "sum", "number", "main", "first", "same"],
  it: ["is", "was", "has", "can", "equals", "means"],
  because: ["the", "it", "they", "there", "I", "we"],
  is: ["the", "equal", "bigger", "smaller", "more", "less"],
  are: ["the", "equal", "more", "different", "same"],
  we: ["can", "need", "have", "add", "find", "see"],
  they: ["are", "have", "can", "were", "make"],
  my: ["answer", "idea", "plan", "work"],
  to: ["find", "make", "add", "show", "explain"],
  can: ["add", "use", "find", "see", "make"],
  need: ["help", "a", "more", "to"],
};

export interface WordPredictionOptions {
  /** Extra words from the active step prompt / choices to prioritize. */
  contextText?: string | null;
  /** Maximum suggestions to return (default 5). */
  limit?: number;
}

function extractContextWords(contextText: string | null | undefined): string[] {
  if (!contextText) return [];
  const raw = contextText.match(/[\p{L}\p{N}'-]+/gu) ?? [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const token of raw) {
    const clean = token.trim();
    if (clean.length < 2) continue;
    const lower = clean.toLowerCase();
    if (seen.has(lower)) continue;
    seen.add(lower);
    out.push(lower);
  }
  return out;
}

/**
 * Predict up to `limit` completion or next-word suggestions for `input`.
 */
export function predictWords(
  input: string,
  options: WordPredictionOptions = {},
): string[] {
  const limit = Math.max(1, Math.min(8, options.limit ?? 5));
  const contextWords = extractContextWords(options.contextText);
  const trailingSpace = /\s$/.test(input);
  const trimmed = input.trim();

  const candidates: string[] = [];
  const seen = new Set<string>();
  const push = (word: string) => {
    const clean = word.trim();
    if (!clean) return;
    const key = clean.toLowerCase();
    if (seen.has(key)) return;
    seen.add(key);
    candidates.push(clean);
  };

  if (!trimmed) {
    for (const w of contextWords) {
      push(w);
      if (candidates.length >= limit) return candidates;
    }
    for (const w of ["I", "The", "Because", "Yes", "Help"]) {
      push(w);
      if (candidates.length >= limit) return candidates;
    }
    return candidates;
  }

  const tokens = trimmed.split(/\s+/);
  const lastToken = tokens[tokens.length - 1] ?? "";
  const lastLower = lastToken.toLowerCase();

  if (trailingSpace) {
    const followups = NEXT_WORD_FOLLOWUPS[lastLower] ?? [];
    for (const w of followups) {
      push(w);
      if (candidates.length >= limit) return candidates;
    }
    for (const w of contextWords) {
      if (w !== lastLower) push(w);
      if (candidates.length >= limit) return candidates;
    }
    for (const w of ["the", "is", "and", "because", "to"]) {
      if (w !== lastLower) push(w);
      if (candidates.length >= limit) return candidates;
    }
    return candidates;
  }

  // Prefix completion: prioritize context words first, then core vocabulary.
  const matchPrefix = (word: string) => {
    const lower = word.toLowerCase();
    return lower.startsWith(lastLower) && lower !== lastLower;
  };

  for (const w of contextWords) {
    if (matchPrefix(w)) {
      push(w);
      if (candidates.length >= limit) return candidates;
    }
  }
  for (const w of CORE_WORD_BANK) {
    if (matchPrefix(w)) {
      push(w);
      if (candidates.length >= limit) return candidates;
    }
  }

  return candidates;
}

/**
 * Apply a chosen prediction word to `input`, replacing an in-progress prefix
 * or appending after a trailing space, and adding a trailing space so the
 * learner can keep composing smoothly.
 */
export function applyWordPrediction(input: string, suggestion: string): string {
  const clean = suggestion.trim();
  if (!clean) return input;
  if (!input || /\s$/.test(input)) {
    return `${input}${clean} `;
  }
  const idx = input.search(/\S+$/);
  const prefix = idx >= 0 ? input.slice(0, idx) : "";
  const replaced = idx >= 0 ? input.slice(idx) : input;
  const keepCapital = /^[A-Z]/.test(replaced) && clean !== "I";
  const word = keepCapital ? clean[0]!.toUpperCase() + clean.slice(1) : clean;
  return `${prefix}${word} `;
}
