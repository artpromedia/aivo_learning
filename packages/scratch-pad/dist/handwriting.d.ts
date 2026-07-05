/**
 * Structured handwriting practice (K–5): number, letter, and word formation
 * with trace paths, start dots, direction arrows, and stroke-order hints.
 *
 * Locale-aware: practice glyph sets depend on the learner's instructional
 * language/script — Latin is NOT assumed. Evidence captured here is
 * educational only (attempts, tracing use, guide level) — never clinical.
 */
import type { HandwritingEvidence, ScratchPadGuideLevel, ScratchPadStroke } from "./types.js";
export type HandwritingPracticeKind = "number_formation" | "uppercase_letter_formation" | "lowercase_letter_formation" | "word_copying" | "sentence_copying" | "free_sentence_writing";
export type HandwritingScript = "latin" | "arabic" | "devanagari" | "hanzi" | "kana" | "hangul";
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
export declare const HANDWRITING_GLYPH_SETS: Record<string, HandwritingGlyphSet>;
export declare const NUMBER_GLYPHS: string[];
export declare function glyphSetForLocale(locale: string | undefined): HandwritingGlyphSet;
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
export declare function nextGuideLevel(current: ScratchPadGuideLevel, outcome: "completed_easily" | "completed_with_effort" | "struggled"): ScratchPadGuideLevel;
export declare function buildPracticeStep(glyph: string, guideLevel: ScratchPadGuideLevel, options?: {
    repetitions?: number;
    reducedMotion?: boolean;
}): HandwritingPracticeStep;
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
export declare function buildHandwritingEvidence(input: BuildEvidenceInput): HandwritingEvidence;
/**
 * Educational insight phrases the platform may surface from handwriting
 * evidence. These are the ONLY templates allowed — clinical claims
 * ("has dysgraphia", "motor impairment detected") are structurally
 * impossible because insights come from this fixed set.
 */
export declare const EDUCATIONAL_INSIGHT_KEYS: readonly ["scratchPad.insights.needsMoreLineSpace", "scratchPad.insights.moreConsistentWithTracing", "scratchPad.insights.benefitsFromLargerGuides", "scratchPad.insights.usesDrawingToExplain", "scratchPad.insights.mayNeedAdultSupport", "scratchPad.insights.readyForLighterGuides", "scratchPad.insights.discussWithProfessional"];
export type EducationalInsightKey = (typeof EDUCATIONAL_INSIGHT_KEYS)[number];
export declare function deriveEducationalInsights(history: HandwritingEvidence[]): EducationalInsightKey[];
//# sourceMappingURL=handwriting.d.ts.map