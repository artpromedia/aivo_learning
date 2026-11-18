import { effectiveInkStrokes } from "./stroke-model.js";
import { foldNumeralInput, isNonEnglishNumeralContext, localeNumeralsEqual, } from "@aivo/i18n-contract/numerals";
export const LOCAL_RECOGNITION_MODEL_VERSION = "scratch-pad-local-v1";
const norm = (v) => v.replace(/\s+/g, " ").trim().toLowerCase();
function typedText(snapshot) {
    return snapshot.objects
        .filter((o) => o.kind === "typed_text_block" || o.kind === "text_label")
        .map((o) => String(o.value ?? ""))
        .join(" ")
        .trim();
}
function inkOnly(input, hint) {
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
export function recognizeSnapshotLocal(input) {
    const text = typedText(input.snapshot);
    const expectedList = (Array.isArray(input.expected) ? input.expected : input.expected ? [input.expected] : []).map(norm);
    switch (input.recognitionType) {
        case "number":
        case "letter":
        case "word":
        case "sentence_ocr":
        case "math_expression": {
            if (text) {
                let match = expectedList.length === 0 ? null : expectedList.includes(norm(text));
                const locale = { answerLocale: input.answerLocale, inputLocale: input.inputLocale };
                if (match === false && isNonEnglishNumeralContext(locale)) {
                    const raw = Array.isArray(input.expected) ? input.expected : [input.expected ?? ""];
                    if (input.recognitionType === "number") {
                        match = raw.some((e) => localeNumeralsEqual(text, e, locale) === true);
                    }
                    else if (input.recognitionType === "math_expression") {
                        const folded = norm(foldNumeralInput(text));
                        match = raw.some((e) => norm(foldNumeralInput(e)) === folded);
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
                const matched = labels.filter((l) => l.targetId && norm(l.value) === norm(l.targetId)).length;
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
//# sourceMappingURL=local-recognition.js.map