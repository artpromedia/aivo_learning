/**
 * Measured readability (Flesch-Kincaid) for learner-facing lesson prose.
 *
 * The TypeScript twin of ai-svc's quality-gate readability
 * (services/ai-svc/src/ai_svc/services/quality_gate.py: `_syllables`,
 * `flesch_kincaid_grade`, `_prose_of`) — same word/sentence tokenization,
 * same syllable heuristic, same FK constants, so the serving path and the
 * generation gate can never disagree about what a text measures.
 *
 * Differences are contract-level only: where the Python gate returns None
 * for too-little prose (a guardrail may abstain), this module returns 0 and
 * clamps to [0, 18] — the serving path persists a number or null, never a
 * maybe.
 */

/** FK grades above this are reported as this ceiling (post-secondary text). */
export const FK_GRADE_MAX = 18;

/** Minimum words before a text is scoreable (below → grade 0, not a guess). */
export const FK_MIN_WORDS = 10;

/**
 * Heuristic syllable count: vowel groups, minus silent-e, minimum 1.
 * Mirrors quality_gate.py `_syllables`.
 */
export function countSyllables(word: string): number {
  const w = word.toLowerCase().replace(/[^a-z]/g, "");
  if (!w) return 0;
  const groups = w.match(/[aeiouy]+/g) ?? [];
  let count = groups.length;
  if (w.endsWith("e") && !w.endsWith("le") && count > 1) count -= 1;
  return Math.max(count, 1);
}

/**
 * Standard Flesch-Kincaid grade:
 *   0.39 · (words / sentences) + 11.8 · (syllables / words) − 15.59
 *
 * Robust to empty/short text: fewer than FK_MIN_WORDS words scores 0
 * (a two-word encouragement is not a readability signal). Clamped to
 * [0, FK_GRADE_MAX].
 */
export function fleschKincaidGrade(text: string): number {
  if (typeof text !== "string" || text.trim().length === 0) return 0;
  const words = text.match(/[A-Za-z']+/g) ?? [];
  if (words.length < FK_MIN_WORDS) return 0;
  const sentences = Math.max(
    text.split(/[.!?]+/).filter((s) => s.trim().length > 0).length,
    1,
  );
  const syllables = words.reduce((sum, w) => sum + countSyllables(w), 0);
  const grade = 0.39 * (words.length / sentences) + 11.8 * (syllables / words.length) - 15.59;
  return Math.max(0, Math.min(FK_GRADE_MAX, Math.round(grade * 100) / 100));
}

/** Band labels for a measured FK grade, lowest first. */
export const READABILITY_BANDS = ["K-1", "2-3", "4-5", "6-8", "9-12"] as const;
export type ReadabilityBand = (typeof READABILITY_BANDS)[number];

/**
 * Map a measured FK grade onto the coarse reporting band. Bands align with
 * how adult surfaces talk about reading levels ("Grades 2-3"), not with
 * delivery-level tiers.
 */
export function readabilityBandFor(grade: number): ReadabilityBand {
  const g = Number.isFinite(grade) ? grade : 0;
  if (g < 2) return "K-1";
  if (g < 4) return "2-3";
  if (g < 6) return "4-5";
  if (g < 9) return "6-8";
  return "9-12";
}

/**
 * Lesson/step fields that carry learner-facing prose. Field names come from
 * @aivo/lesson-shell's Lesson/Step shapes (types.ts): prompts, teach chunks,
 * passages, hints, choice/item labels, captions, feedback. Answer keys,
 * ids, codes and render metadata are deliberately absent.
 */
const PROSE_KEYS: ReadonlySet<string> = new Set([
  // Lesson header
  "title",
  "objective",
  "why",
  "already",
  "byEnd",
  "nextUp",
  "homeworkTie",
  // Steps
  "prompt",
  "simplePrompt",
  "chunks",
  "hints",
  "anotherWay",
  "brainWhy",
  "readAloud",
  "feedbackRight",
  "runLine",
  "micSeed",
  "micLabel",
  // Choice / order-item labels and visual text
  "t",
  "caption",
  "words",
]);

/**
 * Keys that are never prose and must not be descended into: answer keys,
 * identity/codes, and numeric/render metadata. `answer` is the order-step
 * answer key; `correct` flags the answer choice; `skillCode` is an
 * adult-facing standard code.
 */
const SKIP_KEYS: ReadonlySet<string> = new Set([
  "id",
  "skillCode",
  "answer",
  "correct",
  "kind",
  "stage",
  "e",
  "tones",
  "moves",
  "reduced",
  "hot",
  "clue",
  "difficultyTier",
  "masteryDelta",
  "presentation",
  "vocab",
]);

/**
 * Walk a lesson template / composed lesson script (or any fragment of one)
 * and collect its learner-facing prose, joined with spaces — the text a
 * learner actually reads, without JSON keys, ids or answer keys counting as
 * words. Defensive by construction: unknown shapes yield "" rather than
 * throwing.
 */
export function extractProseFromLesson(lesson: unknown): string {
  const parts: string[] = [];
  const seen = new Set<object>();

  const collect = (value: unknown): void => {
    if (typeof value === "string") {
      const s = value.trim();
      if (s) parts.push(s);
    } else if (Array.isArray(value)) {
      for (const v of value) collect(v);
    }
  };

  const walk = (node: unknown): void => {
    if (node == null) return;
    if (Array.isArray(node)) {
      for (const item of node) walk(item);
      return;
    }
    if (typeof node !== "object") return;
    if (seen.has(node as object)) return; // cyclic input must not hang
    seen.add(node as object);
    for (const [key, value] of Object.entries(node as Record<string, unknown>)) {
      if (SKIP_KEYS.has(key)) continue;
      if (PROSE_KEYS.has(key)) {
        collect(value);
        // Prose containers (choices carry {t, correct}) still need walking
        // for nested labels, but plain strings/arrays are already taken.
        if (value && typeof value === "object" && !Array.isArray(value)) walk(value);
        if (Array.isArray(value) && value.some((v) => v && typeof v === "object")) walk(value);
        continue;
      }
      if (value && typeof value === "object") walk(value);
    }
  };

  try {
    walk(lesson);
  } catch {
    return parts.join(" ");
  }
  return parts.join(" ");
}
