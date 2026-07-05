/**
 * All-tutor scratch pad coverage matrix.
 *
 * Every one of the 14 tutors defines at least three concrete scratch pad
 * use cases (mode + template + objective + expected evidence + feedback
 * behavior). Coverage tests fail if a tutor drops below three or references
 * a mode/template combination the registries reject. The JSON deliverable
 * docs/scratch-pad/tutor-coverage-matrix.json is generated from this module.
 */
import type { ScratchPadMode, ScratchPadSubjectId, ScratchPadTemplate, TutorKey } from "./types.js";
export interface TutorScratchPadUseCase {
    id: string;
    tutorKey: TutorKey;
    subjectId: ScratchPadSubjectId;
    mode: ScratchPadMode;
    template: ScratchPadTemplate;
    learningObjective: string;
    expectedEvidence: string[];
    feedbackBehavior: string;
    ageTiers: Array<"K_2" | "3_5" | "6_8" | "9_12">;
}
export declare const TUTOR_COVERAGE_MATRIX: TutorScratchPadUseCase[];
export declare function useCasesForTutor(tutorKey: TutorKey): TutorScratchPadUseCase[];
//# sourceMappingURL=coverage-matrix.d.ts.map