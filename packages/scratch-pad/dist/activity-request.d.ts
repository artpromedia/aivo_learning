/**
 * Tutor scratch pad activity requests.
 *
 * Every tutor requests scratch pad work through this builder — it validates
 * the tutor/mode/template combination against the shared registries, so no
 * tutor can hardcode divergent behavior. The validated request is what the
 * lesson runtime uses to open the surface, and what tutor-svc echoes back
 * when feedback is generated.
 */
import type { ScratchPadActivityRequest, ScratchPadMode, ScratchPadTemplate, ScratchPadWorkMode } from "./types.js";
export interface ActivityRequestIssue {
    code: string;
    detail: string;
}
export interface ActivityRequestValidation {
    valid: boolean;
    issues: ActivityRequestIssue[];
}
export declare function validateActivityRequest(request: ScratchPadActivityRequest): ActivityRequestValidation;
export interface BuildActivityRequestInput {
    tutorKey: ScratchPadActivityRequest["tutorKey"];
    subjectId: ScratchPadActivityRequest["subjectId"];
    learnerId: string;
    lessonId: string;
    mode: ScratchPadMode;
    prompt: string;
    expectedEvidence: string[];
    template?: ScratchPadTemplate;
    targetStandard?: string;
    skillId?: string;
    recognitionPolicy?: ScratchPadActivityRequest["recognitionPolicy"];
    workMode?: ScratchPadWorkMode;
    maxTimeSeconds?: number;
    supportLevel?: ScratchPadActivityRequest["supportLevel"];
}
/**
 * Builds a validated request, defaulting template + recognition policy from
 * the mode registry (and resolving `"scored"` / `"human_review"` when a step
 * supplies `workMode: "show_work" | "answer_by_ink"`). Throws on invalid
 * combinations so tutor planners fail fast in tests rather than emitting
 * broken surfaces to learners.
 */
export declare function buildActivityRequest(input: BuildActivityRequestInput): ScratchPadActivityRequest;
//# sourceMappingURL=activity-request.d.ts.map