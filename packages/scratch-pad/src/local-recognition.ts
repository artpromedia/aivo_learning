/**
 * Pure, deterministic local recognition over structured canvas content.
 *
 * Honesty rules (shared by learning-svc and the web BFF fallback):
 *  - Typed text blocks / tap-placed labels / placed objects are structured
 *    data — they recognize deterministically at high confidence.
 *  - Raw ink is NOT pretend-OCRed: it returns low confidence so the
 *    decision layer routes to learner/adult confirmation, never to a wrong
 *    mark. External recognizers (math-recognizer-svc, future OCR) plug in
 *    above this layer and replace the ink path only.
 */
import type {
  ScratchPadCanvasSnapshot,
  ScratchPadRecognitionType,
} from "./types.js";
import { effectiveInkStrokes } from "./stroke-model.js";
import {
  foldNumeralInput,
  isNonEnglishNumeralContext,
  localeNumeralsEqual,
} from "@aivo/i18n-contract/numerals";
import { compareTypedMath } from "@aivo/scoring";

export interface LocalRecognitionInput {
  recognitionType: ScratchPadRecognitionType;
  snapshot: ScratchPadCanvasSnapshot;
  /** Expected value(s) for deterministic checks (labels, answer, glyph). */
  expected?: string | string[];
  /**
   * K-T3: the locale the expected answer is written in, and the learner's
   * response language. With a non-English locale a typed `number` is matched
   * by value in that locale and a typed `math_expression` after folding native
   * digits and full-width forms. Absent or English: the exact match, unchanged.
   */
  answerLocale?: string | null;
  inputLocale?: string | null;
}

export interface LocalRecognitionOutput {
  result: Record<string, unknown>;
  confidence: number;
  modelVersion: string;
  scoringRule: string;
  /** True when this output came from the ink fallback (needs confirmation). */
  inkFallback: boolean;
}

export const LOCAL_RECOGNITION_MODEL_VERSION = "scratch-pad-local-v1";

const norm = (v: string) => v.replace(/\s+/g, " ").trim().toLowerCase();

function typedText(snapshot: ScratchPadCanvasSnapshot): string {
  return snapshot.objects
    .filter((o) => o.kind === "typed_text_block" || o.kind === "text_label")
    .map((o) => String(o.value ?? ""))
    .join(" ")
    .trim();
}

function inkOnly(input: LocalRecognitionInput, hint: string): LocalRecognitionOutput {
  const inkStrokes = effectiveInkStrokes(input.snapshot.strokes).length;
  return {
    result: { kind: "ink_unconfirmed", inkStrokes, hint },
    // Below the "uncertain" threshold: routes to confirmation, never scoring.
    confidence: inkStrokes > 0 ? 0.35 : 0.05,
    modelVersion: LOCAL_RECOGNITION_MODEL_VERSION,
    scoringRule: "ink_requires_confirmation",
    inkFallback: true,
  };
}

export function recognizeSnapshotLocal(input: LocalRecognitionInput): LocalRecognitionOutput {
  const text = typedText(input.snapshot);
  const expectedList = (
    Array.isArray(input.expected) ? input.expected : input.expected ? [input.expected] : []
  ).map(norm);

  switch (input.recognitionType) {
    case "number":
    case "letter":
    case "word":
    case "sentence_ocr":
    case "math_expression": {
      if (text) {
        const raw = Array.isArray(input.expected)
          ? input.expected
          : input.expected
            ? [input.expected]
            : [];
        let match: boolean | null =
          expectedList.length === 0 ? null : expectedList.includes(norm(text));
        if (input.recognitionType === "math_expression" && raw.length > 0) {
          const verdict = compareTypedMath(text, raw);
          if (verdict.status === "equivalent") {
            match = true;
          } else if (verdict.status === "not_equivalent" || verdict.status === "not_simplified") {
            match = false;
          } else {
            // Unreadable by numeric/fraction parser (e.g. equations with `=` or
            // malformed input like `1//2`): keep exact match for equations, else null.
            match = expectedList.includes(norm(text)) ? true : null;
          }
        }
        const locale = { answerLocale: input.answerLocale, inputLocale: input.inputLocale };
        if (
          (match === false || match === null) &&
          raw.length > 0 &&
          isNonEnglishNumeralContext(locale)
        ) {
          if (input.recognitionType === "number") {
            match = raw.some((e) => localeNumeralsEqual(text, e, locale) === true);
          } else if (input.recognitionType === "math_expression") {
            const foldedText = foldNumeralInput(text);
            const foldedExpected = raw.map((e) => foldNumeralInput(e));
            const foldedVerdict = compareTypedMath(foldedText, foldedExpected);
            if (foldedVerdict.status === "equivalent") {
              match = true;
            } else if (foldedExpected.some((e) => norm(e) === norm(foldedText))) {
              match = true;
            } else if (
              foldedVerdict.status === "not_equivalent" ||
              foldedVerdict.status === "not_simplified"
            ) {
              match = false;
            }
          }
        }
        return {
          result: {
            kind: input.recognitionType === "math_expression" ? "typed_expression" : "typed_text",
            text,
            match,
          },
          confidence: 0.98,
          modelVersion: LOCAL_RECOGNITION_MODEL_VERSION,
          scoringRule: expectedList.length > 0 ? "typed_exact_match" : "typed_capture_only",
          inkFallback: false,
        };
      }
      return inkOnly(input, "handwriting needs learner or adult confirmation");
    }
    case "diagram_label": {
      const labels = input.snapshot.objects
        .filter((o) => o.kind === "placed_label")
        .map((o) => ({ targetId: o.targetId, value: String(o.value ?? "") }));
      if (labels.length > 0) {
        const matched = labels.filter(
          (l) => l.targetId && norm(l.value) === norm(l.targetId),
        ).length;
        return {
          result: { kind: "placed_labels", placed: labels.length, matchedTargets: matched },
          confidence: 0.92,
          modelVersion: LOCAL_RECOGNITION_MODEL_VERSION,
          scoringRule: "label_target_match",
          inkFallback: false,
        };
      }
      return inkOnly(input, "handwritten labels need confirmation");
    }
    case "shape":
    case "geometry_object":
    case "graph_point": {
      const shapes = input.snapshot.objects.filter((o) => o.kind === "shape");
      if (shapes.length > 0) {
        return {
          result: { kind: "placed_objects", count: shapes.length },
          confidence: 0.88,
          modelVersion: LOCAL_RECOGNITION_MODEL_VERSION,
          scoringRule: "structured_object_present",
          inkFallback: false,
        };
      }
      return inkOnly(input, "drawn shapes need confirmation");
    }
    case "free_drawing_classification":
    default: {
      const inkStrokes = effectiveInkStrokes(input.snapshot.strokes).length;
      return {
        result: {
          kind: "free_drawing",
          inkStrokes,
          objects: input.snapshot.objects.length,
        },
        confidence: 0.3,
        modelVersion: LOCAL_RECOGNITION_MODEL_VERSION,
        scoringRule: "never_scored",
        inkFallback: true,
      };
    }
  }
}
