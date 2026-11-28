import { ALL_TUTOR_KEYS } from "./types.js";
import { SCRATCH_PAD_MODES } from "./mode-registry.js";
import { SCRATCH_PAD_TEMPLATES } from "./template-registry.js";
import { resolveScratchPadPolicyForWorkMode } from "./recognition.js";
const SUPPORT_LEVELS = new Set(["high", "moderate", "light", "independent"]);
const RECOGNITION_POLICIES = new Set(["none", "assistive", "scored", "human_review"]);
export function validateActivityRequest(request) {
    const issues = [];
    if (!ALL_TUTOR_KEYS.includes(request.tutorKey)) {
        issues.push({ code: "unknown_tutor", detail: String(request.tutorKey) });
    }
    const mode = SCRATCH_PAD_MODES[request.mode];
    if (!mode) {
        issues.push({ code: "unknown_mode", detail: String(request.mode) });
    }
    const template = SCRATCH_PAD_TEMPLATES[request.template];
    if (!template) {
        issues.push({ code: "unknown_template", detail: String(request.template) });
    }
    if (mode && ALL_TUTOR_KEYS.includes(request.tutorKey) && !mode.tutors.includes(request.tutorKey)) {
        issues.push({
            code: "mode_not_available_for_tutor",
            detail: `${request.mode} is not registered for ${request.tutorKey}`,
        });
    }
    if (mode && template && !mode.allowedTemplates.includes(request.template)) {
        issues.push({
            code: "template_not_allowed_for_mode",
            detail: `${request.template} not in ${request.mode}.allowedTemplates`,
        });
    }
    if (mode && !mode.subjects.includes(request.subjectId)) {
        issues.push({
            code: "mode_not_available_for_subject",
            detail: `${request.mode} is not registered for subject ${request.subjectId}`,
        });
    }
    if (!request.learnerId)
        issues.push({ code: "missing_learner", detail: "learnerId required" });
    if (!request.lessonId)
        issues.push({ code: "missing_lesson", detail: "lessonId required" });
    if (!request.prompt || request.prompt.trim().length === 0) {
        issues.push({ code: "missing_prompt", detail: "prompt required" });
    }
    if (/<\s*[a-z!/][^>]*>/i.test(request.prompt ?? "")) {
        issues.push({ code: "prompt_contains_markup", detail: "prompts must be plain text" });
    }
    if (!Array.isArray(request.expectedEvidence) || request.expectedEvidence.length === 0) {
        issues.push({ code: "missing_expected_evidence", detail: "expectedEvidence required" });
    }
    if (!SUPPORT_LEVELS.has(request.supportLevel)) {
        issues.push({ code: "invalid_support_level", detail: String(request.supportLevel) });
    }
    if (!RECOGNITION_POLICIES.has(request.recognitionPolicy)) {
        issues.push({ code: "invalid_recognition_policy", detail: String(request.recognitionPolicy) });
    }
    if (mode &&
        request.recognitionPolicy !== "none" &&
        request.recognitionPolicy !== "human_review" &&
        !mode.recognitionEnabled) {
        issues.push({
            code: "recognition_not_supported_by_mode",
            detail: `${request.mode} has no recognizers; use policy "none" or "human_review"`,
        });
    }
    if (request.maxTimeSeconds != null &&
        (!Number.isFinite(request.maxTimeSeconds) || request.maxTimeSeconds <= 0)) {
        issues.push({ code: "invalid_max_time", detail: String(request.maxTimeSeconds) });
    }
    return { valid: issues.length === 0, issues };
}
/**
 * Builds a validated request, defaulting template + recognition policy from
 * the mode registry (and resolving `"scored"` / `"human_review"` when a step
 * supplies `workMode: "show_work" | "answer_by_ink"`). Throws on invalid
 * combinations so tutor planners fail fast in tests rather than emitting
 * broken surfaces to learners.
 */
export function buildActivityRequest(input) {
    const mode = SCRATCH_PAD_MODES[input.mode];
    const defaultPolicy = input.workMode && mode
        ? resolveScratchPadPolicyForWorkMode(input.workMode, mode.defaultRecognitionPolicy, mode.recognitionEnabled)
        : (mode?.defaultRecognitionPolicy ?? "none");
    const request = {
        tutorKey: input.tutorKey,
        subjectId: input.subjectId,
        learnerId: input.learnerId,
        lessonId: input.lessonId,
        targetStandard: input.targetStandard,
        skillId: input.skillId,
        mode: input.mode,
        template: input.template ?? mode?.canvasTemplate ?? "blank",
        prompt: input.prompt,
        expectedEvidence: input.expectedEvidence,
        recognitionPolicy: input.recognitionPolicy ?? defaultPolicy,
        ...(input.workMode ? { workMode: input.workMode } : {}),
        maxTimeSeconds: input.maxTimeSeconds,
        supportLevel: input.supportLevel ?? "moderate",
    };
    const validation = validateActivityRequest(request);
    if (!validation.valid) {
        throw new Error(`Invalid scratch pad activity request: ${validation.issues
            .map((i) => `${i.code}(${i.detail})`)
            .join(", ")}`);
    }
    return request;
}
//# sourceMappingURL=activity-request.js.map