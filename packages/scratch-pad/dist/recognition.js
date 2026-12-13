export const CONFIDENCE_THRESHOLDS = {
    recognized: 0.85,
    uncertain: 0.5,
    notRecognized: 0.2,
};
export function classifyConfidence(confidence) {
    if (!Number.isFinite(confidence) || confidence < 0)
        return "human_review_recommended";
    if (confidence >= CONFIDENCE_THRESHOLDS.recognized)
        return "recognized";
    if (confidence >= CONFIDENCE_THRESHOLDS.uncertain)
        return "uncertain";
    if (confidence >= CONFIDENCE_THRESHOLDS.notRecognized)
        return "not_recognized";
    return "human_review_recommended";
}
export function decideRecognitionOutcome(policy, confidence) {
    const band = classifyConfidence(confidence);
    if (policy === "none") {
        return {
            band,
            usableForScoring: false,
            usableAsAssistive: false,
            requiresHumanReview: false,
            mayMarkIncorrect: false,
            nextStep: "accept",
        };
    }
    if (policy === "human_review") {
        return {
            band,
            usableForScoring: false,
            usableAsAssistive: band === "recognized" || band === "uncertain",
            requiresHumanReview: true,
            mayMarkIncorrect: false,
            nextStep: "manual_review",
        };
    }
    switch (band) {
        case "recognized":
            return {
                band,
                usableForScoring: policy === "scored",
                usableAsAssistive: true,
                requiresHumanReview: false,
                // Only a deterministic rule on a confidently-recognized answer may
                // mark incorrect — and only under the "scored" policy.
                mayMarkIncorrect: policy === "scored",
                nextStep: "accept",
            };
        case "uncertain":
            return {
                band,
                usableForScoring: false,
                usableAsAssistive: true,
                requiresHumanReview: policy === "scored",
                mayMarkIncorrect: false,
                nextStep: "ask_learner_confirm",
            };
        case "not_recognized":
            return {
                band,
                usableForScoring: false,
                usableAsAssistive: false,
                requiresHumanReview: policy === "scored",
                mayMarkIncorrect: false,
                nextStep: "tutor_follow_up",
            };
        case "human_review_recommended":
            return {
                band,
                usableForScoring: false,
                usableAsAssistive: false,
                requiresHumanReview: true,
                mayMarkIncorrect: false,
                nextStep: "ask_adult_confirm",
            };
    }
}
export function buildRecognitionResult(input) {
    const decision = decideRecognitionOutcome(input.policy, input.confidence);
    return {
        recognitionType: input.recognitionType,
        result: input.result,
        confidence: Math.max(0, Math.min(1, input.confidence)),
        band: decision.band,
        modelVersion: input.modelVersion,
        requiresHumanReview: decision.requiresHumanReview,
    };
}
/**
 * Final scoring gate. Deterministic rule + confident recognition, learner
 * self-confirmation, or adult confirmation — one of these must hold before
 * an answer derived from handwriting can be recorded as incorrect.
 */
export function canRecordIncorrect(input) {
    if (input.learnerConfirmed || input.adultConfirmed)
        return true;
    const decision = decideRecognitionOutcome(input.policy, input.confidence);
    return decision.mayMarkIncorrect;
}
/**
 * LJ WS7 (INK-05): resolves the runtime recognition policy for a lesson step's
 * `workMode`. Previously every mode defaulted to `"assistive"` or `"none"`, so
 * `"scored"` was unreachable from activity requests.
 *
 *   - `"show_work"` / `"answer_by_ink"`: `"scored"` when recognition is enabled
 *     for the mode, otherwise `"human_review"` (never silently dropped to `"none"`).
 *   - `"scratch"`: keeps the mode's default policy (or `"assistive"` if enabled
 *     and the mode default was `"scored"`).
 *   - `"none"`: `"none"`.
 */
export function resolveScratchPadPolicyForWorkMode(workMode, modeDefault, recognitionEnabled) {
    if (workMode === null)
        return modeDefault;
    if (workMode === "none")
        return "none";
    if (workMode === "show_work" || workMode === "answer_by_ink") {
        return recognitionEnabled ? "scored" : "human_review";
    }
    // workMode === "scratch": ungraded rough work never forces scored grading.
    if (modeDefault === "scored") {
        return recognitionEnabled ? "assistive" : "none";
    }
    return modeDefault;
}
//# sourceMappingURL=recognition.js.map