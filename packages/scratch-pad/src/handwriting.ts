/**
 * Structured handwriting practice (K–5): number, letter, and word formation
 * with trace paths, start dots, direction arrows, and stroke-order hints.
 *
 * Locale-aware: practice glyph sets depend on the learner's instructional
 * language/script — Latin is NOT assumed. Evidence captured here is
 * educational only (attempts, tracing use, guide level) — never clinical.
 */
import type {
  HandwritingEvidence,
  ScratchPadGuideLevel,
  ScratchPadStroke,
} from "./types.js";
import { computeStrokeStats } from "./stroke-model.js";

export type HandwritingPracticeKind =
  | "number_formation"
  | "uppercase_letter_formation"
  | "lowercase_letter_formation"
  | "word_copying"
  | "sentence_copying"
  | "free_sentence_writing";

export type HandwritingScript =
  | "latin"
  | "arabic"
  | "devanagari"
  | "hanzi"
  | "kana"
  | "hangul";

export interface HandwritingGlyphSet {
  script: HandwritingScript;
  locale: string;
  rtl: boolean;
  /** Practice glyphs in instructional order. */
  glyphs: string[];
}

/**
 * Practice glyph sets per locale. Alphabet practice depends on the learner's
 * instructional language — Spanish includes ñ and accented vowels, Portuguese
 * its diacritics, Arabic uses the Arabic abjad with RTL shaping, Hindi uses
 * Devanagari. CJK sets hold starter characters; full curricula come from
 * content packs.
 */
export const HANDWRITING_GLYPH_SETS: Record<string, HandwritingGlyphSet> = {
  en: {
    script: "latin",
    locale: "en",
    rtl: false,
    glyphs: [..."abcdefghijklmnopqrstuvwxyz"],
  },
  es: {
    script: "latin",
    locale: "es",
    rtl: false,
    glyphs: [..."abcdefghijklmnñopqrstuvwxyz", "á", "é", "í", "ó", "ú", "ü"],
  },
  fr: {
    script: "latin",
    locale: "fr",
    rtl: false,
    glyphs: [..."abcdefghijklmnopqrstuvwxyz", "é", "è", "ê", "à", "ç", "ù"],
  },
  de: {
    script: "latin",
    locale: "de",
    rtl: false,
    glyphs: [..."abcdefghijklmnopqrstuvwxyz", "ä", "ö", "ü", "ß"],
  },
  pt: {
    script: "latin",
    locale: "pt",
    rtl: false,
    glyphs: [..."abcdefghijklmnopqrstuvwxyz", "ã", "õ", "á", "é", "ê", "ç"],
  },
  ar: {
    script: "arabic",
    locale: "ar",
    rtl: true,
    glyphs: [
      "ا", "ب", "ت", "ث", "ج", "ح", "خ", "د", "ذ", "ر", "ز", "س", "ش", "ص",
      "ض", "ط", "ظ", "ع", "غ", "ف", "ق", "ك", "ل", "م", "ن", "ه", "و", "ي",
    ],
  },
  hi: {
    script: "devanagari",
    locale: "hi",
    rtl: false,
    glyphs: [
      "अ", "आ", "इ", "ई", "उ", "ऊ", "ए", "ऐ", "ओ", "औ",
      "क", "ख", "ग", "घ", "च", "छ", "ज", "झ", "ट", "ठ",
      "ड", "ढ", "ण", "त", "थ", "द", "ध", "न", "प", "फ",
      "ब", "भ", "म", "य", "र", "ल", "व", "श", "ष", "स", "ह",
    ],
  },
  zh: {
    script: "hanzi",
    locale: "zh",
    rtl: false,
    glyphs: ["一", "二", "三", "十", "人", "大", "小", "口", "日", "月", "山", "水", "火", "木"],
  },
  ja: {
    script: "kana",
    locale: "ja",
    rtl: false,
    glyphs: ["あ", "い", "う", "え", "お", "か", "き", "く", "け", "こ", "さ", "し", "す", "せ", "そ"],
  },
  ko: {
    script: "hangul",
    locale: "ko",
    rtl: false,
    glyphs: ["ㄱ", "ㄴ", "ㄷ", "ㄹ", "ㅁ", "ㅂ", "ㅅ", "ㅇ", "ㅈ", "ㅏ", "ㅑ", "ㅓ", "ㅕ", "ㅗ", "ㅜ", "ㅡ", "ㅣ"],
  },
};

export const NUMBER_GLYPHS = [..."0123456789"];

export function glyphSetForLocale(locale: string | undefined): HandwritingGlyphSet {
  const key = (locale ?? "en").toLowerCase().split(/[-_]/)[0];
  return HANDWRITING_GLYPH_SETS[key] ?? HANDWRITING_GLYPH_SETS.en;
}

export interface HandwritingPracticeStep {
  glyph: string;
  guideLevel: ScratchPadGuideLevel;
  showStartDot: boolean;
  showDirectionArrows: boolean;
  showModelAnimation: boolean;
  repetitions: number;
  audioPromptKey: string;
  encouragementKey: string;
}

/**
 * Guide fading ladder: each successful attempt sequence steps guides down one
 * level; a struggle steps back up. Encouragement never shames — "try again"
 * language only.
 */
const GUIDE_LADDER: ScratchPadGuideLevel[] = [
  "model_and_trace",
  "trace",
  "dotted",
  "start_dot_only",
  "freeform",
];

export function nextGuideLevel(
  current: ScratchPadGuideLevel,
  outcome: "completed_easily" | "completed_with_effort" | "struggled",
): ScratchPadGuideLevel {
  const idx = GUIDE_LADDER.indexOf(current);
  if (idx === -1) return current;
  if (outcome === "completed_easily") return GUIDE_LADDER[Math.min(idx + 1, GUIDE_LADDER.length - 1)];
  if (outcome === "struggled") return GUIDE_LADDER[Math.max(idx - 1, 0)];
  return current;
}

export function buildPracticeStep(
  glyph: string,
  guideLevel: ScratchPadGuideLevel,
  options?: { repetitions?: number; reducedMotion?: boolean },
): HandwritingPracticeStep {
  return {
    glyph,
    guideLevel,
    showStartDot: guideLevel !== "freeform",
    showDirectionArrows: guideLevel === "model_and_trace" || guideLevel === "trace",
    // Model animation is motion — suppressed entirely under reduced motion.
    showModelAnimation: guideLevel === "model_and_trace" && options?.reducedMotion !== true,
    repetitions: Math.max(1, Math.min(10, options?.repetitions ?? 3)),
    audioPromptKey: "scratchPad.handwriting.audioPrompt",
    encouragementKey: "scratchPad.handwriting.tryAgain",
  };
}

export interface BuildEvidenceInput {
  strokes: ScratchPadStroke[];
  attemptCount: number;
  completed: boolean;
  usedTracing: boolean;
  guideLevel: ScratchPadGuideLevel;
  /** Expected stroke count for the glyph (from the formation model), if known. */
  expectedStrokeCount?: number;
}

/**
 * Educational handwriting evidence from a practice attempt. The stroke-order
 * approximation is a coarse ratio — we deliberately do not overclaim
 * recognition accuracy, and this value is never shown as a "score".
 */
export function buildHandwritingEvidence(input: BuildEvidenceInput): HandwritingEvidence {
  const stats = computeStrokeStats(input.strokes);
  const inkStrokes = input.strokes.filter((s) => s.tool !== "eraser").length;
  let strokeOrderApproximation: number | null = null;
  if (input.expectedStrokeCount && input.expectedStrokeCount > 0 && inkStrokes > 0) {
    const ratio = Math.min(inkStrokes, input.expectedStrokeCount) /
      Math.max(inkStrokes, input.expectedStrokeCount);
    strokeOrderApproximation = Math.round(ratio * 100) / 100;
  }
  return {
    attemptCount: input.attemptCount,
    completed: input.completed,
    strokeCount: inkStrokes,
    strokeOrderApproximation,
    timeOnTaskMs: stats.durationMs,
    erasures: stats.erasureCount,
    usedTracing: input.usedTracing,
    guideLevel: input.guideLevel,
  };
}

/**
 * Educational insight phrases the platform may surface from handwriting
 * evidence. These are the ONLY templates allowed — clinical claims
 * ("has dysgraphia", "motor impairment detected") are structurally
 * impossible because insights come from this fixed set.
 */
export const EDUCATIONAL_INSIGHT_KEYS = [
  "scratchPad.insights.needsMoreLineSpace",
  "scratchPad.insights.moreConsistentWithTracing",
  "scratchPad.insights.benefitsFromLargerGuides",
  "scratchPad.insights.usesDrawingToExplain",
  "scratchPad.insights.mayNeedAdultSupport",
  "scratchPad.insights.readyForLighterGuides",
  "scratchPad.insights.discussWithProfessional",
] as const;

export type EducationalInsightKey = (typeof EDUCATIONAL_INSIGHT_KEYS)[number];

export function deriveEducationalInsights(
  history: HandwritingEvidence[],
): EducationalInsightKey[] {
  if (history.length === 0) return [];
  const insights = new Set<EducationalInsightKey>();
  const recent = history.slice(-10);
  const tracingRate = recent.filter((e) => e.usedTracing).length / recent.length;
  const completionRate = recent.filter((e) => e.completed).length / recent.length;
  const avgErasures = recent.reduce((sum, e) => sum + e.erasures, 0) / recent.length;

  if (tracingRate > 0.7 && completionRate > 0.6) {
    insights.add("scratchPad.insights.moreConsistentWithTracing");
  }
  if (avgErasures > 3) {
    insights.add("scratchPad.insights.benefitsFromLargerGuides");
  }
  if (completionRate < 0.3) {
    insights.add("scratchPad.insights.mayNeedAdultSupport");
    insights.add("scratchPad.insights.discussWithProfessional");
  }
  const lightGuides = recent.filter(
    (e) => e.guideLevel === "start_dot_only" || e.guideLevel === "freeform",
  ).length;
  if (completionRate > 0.8 && lightGuides / recent.length < 0.5) {
    insights.add("scratchPad.insights.readyForLighterGuides");
  }
  return [...insights];
}
