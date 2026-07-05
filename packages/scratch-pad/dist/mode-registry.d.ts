/**
 * Scratch pad mode registry — the single shared definition of every mode.
 *
 * Tutors NEVER hardcode mode behavior; they look modes up here. The registry
 * is validated at test time: every mode must ship a non-canvas accessibility
 * alternative, every one of the 14 tutors must be covered by at least three
 * modes, and each mode's default template must be in its allowed set.
 */
import type { ScratchPadMode, ScratchPadModeDefinition, ScratchPadSubjectId, TutorKey } from "./types.js";
/** Canonical subject → tutor ownership (mirrors the tutor registry). */
export declare const SUBJECT_TUTORS: Record<ScratchPadSubjectId, TutorKey[]>;
export declare const SCRATCH_PAD_MODES: Record<ScratchPadMode, ScratchPadModeDefinition>;
export declare const ALL_SCRATCH_PAD_MODES: ScratchPadMode[];
export declare function getModeDefinition(mode: ScratchPadMode): ScratchPadModeDefinition;
export declare function modesForTutor(tutorKey: TutorKey): ScratchPadModeDefinition[];
export declare function modesForSubject(subjectId: ScratchPadSubjectId): ScratchPadModeDefinition[];
export declare function modeAvailableForAgeTier(def: ScratchPadModeDefinition, ageTier: string): boolean;
export interface RegistryIssue {
    mode: string;
    code: string;
    detail: string;
}
/** Structural validation — run by unit tests and the coverage gate. */
export declare function validateModeRegistry(): RegistryIssue[];
//# sourceMappingURL=mode-registry.d.ts.map